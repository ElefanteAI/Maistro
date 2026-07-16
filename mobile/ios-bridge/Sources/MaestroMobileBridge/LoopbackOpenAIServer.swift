@preconcurrency import Network
import Foundation

public protocol MobileCompletionEngine: Sendable {
    var backendName: String { get }
    func complete(_ request: ChatCompletionRequest) async throws -> String
}

public protocol MobileTelemetry: Sendable {
    func reset() async
    func recordCompletion() async
    func snapshotJSON() async throws -> Data
}

public final class LoopbackOpenAIServer: @unchecked Sendable {
    private let engine: MobileCompletionEngine
    private let telemetry: MobileTelemetry
    private let listener: NWListener
    private let queue = DispatchQueue(label: "ai.elefante.maestro.mobile.loopback")
    private let gate = GenerationGate()

    public init(
        engine: MobileCompletionEngine,
        telemetry: MobileTelemetry,
        port: UInt16 = maestroMobilePort
    ) throws {
        self.engine = engine
        self.telemetry = telemetry
        let parameters = NWParameters.tcp
        parameters.requiredLocalEndpoint = .hostPort(
            host: "127.0.0.1",
            port: NWEndpoint.Port(rawValue: port)!
        )
        listener = try NWListener(using: parameters)
    }

    public func start() {
        listener.newConnectionHandler = { [weak self] connection in self?.receive(connection, buffer: Data()) }
        listener.start(queue: queue)
    }

    public func stop() {
        listener.cancel()
    }

    private func receive(_ connection: NWConnection, buffer: Data) {
        connection.start(queue: queue)
        connection.receive(minimumIncompleteLength: 1, maximumLength: 64 * 1024) { [weak self] data, _, complete, error in
            guard let self else { return }
            var accumulated = buffer
            if let data { accumulated.append(data) }
            do {
                if let request = try HttpRequestParser.parseIfComplete(accumulated) {
                    Task { await self.route(request, connection: connection) }
                } else if complete || error != nil {
                    self.respond(connection, status: 400, body: OpenAIContract.error(code: "invalid_request", message: "Incomplete HTTP request."))
                } else {
                    self.receive(connection, buffer: accumulated)
                }
            } catch {
                self.respond(connection, status: 400, body: OpenAIContract.error(code: "invalid_request", message: String(describing: error)))
            }
        }
    }

    private func route(_ request: HttpRequest, connection: NWConnection) async {
        switch (request.method, request.path) {
        case ("GET", "/health"):
            let body = try? JSONSerialization.data(withJSONObject: [
                "status": "ready",
                "model": maestroMobileModel,
                "backend": engine.backendName,
                "loopback_only": true,
            ])
            respond(connection, status: 200, body: body ?? Data())
        case ("POST", "/maestro/metrics/reset"):
            await telemetry.reset()
            respond(connection, status: 200, body: Data("{\"status\":\"reset\"}".utf8))
        case ("GET", "/maestro/metrics"):
            do { respond(connection, status: 200, body: try await telemetry.snapshotJSON()) }
            catch { respond(connection, status: 500, body: OpenAIContract.error(code: "runtime_error", message: error.localizedDescription)) }
        case ("POST", "/v1/chat/completions"):
            guard await gate.acquire() else {
                respond(connection, status: 429, body: OpenAIContract.error(code: "busy", message: "Only one on-device generation may run at a time."))
                return
            }
            let parsed: ChatCompletionRequest
            do {
                parsed = try OpenAIContract.parse(request.body)
            } catch {
                await gate.release()
                respond(connection, status: 400, body: OpenAIContract.error(code: "invalid_request", message: error.localizedDescription))
                return
            }
            do {
                let content = try await engine.complete(parsed)
                await telemetry.recordCompletion()
                let body = try OpenAIContract.completion(
                    id: "chatcmpl-\(UUID().uuidString.lowercased())",
                    content: content,
                    backend: engine.backendName
                )
                await gate.release()
                respond(connection, status: 200, body: body)
            } catch {
                await gate.release()
                respond(connection, status: 500, body: OpenAIContract.error(code: "runtime_error", message: error.localizedDescription))
            }
        default:
            respond(connection, status: 404, body: OpenAIContract.error(code: "not_found", message: "Endpoint not found."))
        }
    }

    private func respond(_ connection: NWConnection, status: Int, body: Data) {
        let reason: String
        switch status {
        case 200: reason = "OK"
        case 400: reason = "Bad Request"
        case 404: reason = "Not Found"
        case 429: reason = "Too Many Requests"
        default: reason = "Internal Server Error"
        }
        var response = Data("HTTP/1.1 \(status) \(reason)\r\nContent-Type: application/json; charset=utf-8\r\nContent-Length: \(body.count)\r\nConnection: close\r\n\r\n".utf8)
        response.append(body)
        connection.send(content: response, completion: .contentProcessed { _ in connection.cancel() })
    }
}

private actor GenerationGate {
    private var busy = false

    func acquire() -> Bool {
        if busy { return false }
        busy = true
        return true
    }

    func release() {
        busy = false
    }
}
