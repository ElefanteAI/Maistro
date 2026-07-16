import Foundation
import MaestroMobileBridge

enum VerificationError: Error {
    case failed(String)
}

func require(_ condition: @autoclosure () throws -> Bool, _ message: String) throws {
    guard try condition() else { throw VerificationError.failed(message) }
}

func requireValue<T>(_ value: T?, _ message: String) throws -> T {
    guard let value else { throw VerificationError.failed(message) }
    return value
}

func throwsError(_ operation: () throws -> Void) -> Bool {
    do {
        try operation()
        return false
    } catch {
        return true
    }
}

let request = try OpenAIContract.parse(Data("""
{"model":"\(maestroMobileModel)","messages":[{"role":"system","content":"Ask one question."},{"role":"user","content":"I am stuck."}],"temperature":-2,"top_p":4,"max_tokens":120,"stream":false}
""".utf8))
try require(request.messages.count == 2, "message count")
try require(request.temperature == 0, "temperature clamp")
try require(request.topP == 1, "top-p clamp")
try require(request.maxTokens == 120, "max token parse")

try require(throwsError { _ = try OpenAIContract.parse(Data("""
{"model":"wrong","messages":[{"role":"user","content":"x"}]}
""".utf8)) }, "wrong model rejection")
try require(throwsError { _ = try OpenAIContract.parse(Data("""
{"model":"\(maestroMobileModel)","stream":true,"messages":[{"role":"user","content":"x"}]}
""".utf8)) }, "streaming rejection")
try require(throwsError { _ = try OpenAIContract.parse(Data("""
{"model":"\(maestroMobileModel)","messages":[{"role":"assistant","content":"x"}]}
""".utf8)) }, "assistant-tail rejection")

let responseData = try OpenAIContract.completion(
    id: "chatcmpl-test",
    content: "What do you know?",
    backend: "CPU"
)
let response = try requireValue(JSONSerialization.jsonObject(with: responseData) as? [String: Any], "response JSON")
try require(response["model"] as? String == maestroMobileModel, "response model")
let choices = try requireValue(response["choices"] as? [[String: Any]], "response choices")
let message = try requireValue(choices.first?["message"] as? [String: Any], "response message")
try require(message["content"] as? String == "What do you know?", "response content")

let body = Data("{\"x\":1}".utf8)
let header = Data("POST /v1/chat/completions HTTP/1.1\r\nContent-Type: application/json\r\nContent-Length: \(body.count)\r\n\r\n".utf8)
try require(try HttpRequestParser.parseIfComplete(header + body.dropLast()) == nil, "fragment waits")
let parsedHTTP = try requireValue(HttpRequestParser.parseIfComplete(header + body), "complete HTTP")
try require(parsedHTTP.path == "/v1/chat/completions", "HTTP path")
try require(parsedHTTP.body == body, "HTTP body")
let chunked = Data("POST / HTTP/1.1\r\nContent-Type: application/json\r\nTransfer-Encoding: chunked\r\n\r\n".utf8)
try require(throwsError { _ = try HttpRequestParser.parseIfComplete(chunked) }, "chunked rejection")

struct FakeEngine: MobileCompletionEngine {
    let backendName = "TEST"
    func complete(_ request: ChatCompletionRequest) async throws -> String {
        "What relationship can you write?"
    }
}

actor FakeTelemetry: MobileTelemetry {
    private var completions = 0
    func reset() { completions = 0 }
    func recordCompletion() { completions += 1 }
    func snapshotJSON() throws -> Data {
        try JSONSerialization.data(withJSONObject: ["inference_requests": completions])
    }
}

let integrationPort: UInt16 = 21_435
let server = try LoopbackOpenAIServer(
    engine: FakeEngine(),
    telemetry: FakeTelemetry(),
    port: integrationPort
)
server.start()
defer { server.stop() }
Thread.sleep(forTimeInterval: 0.15)

let completionRequest = Data("""
{"model":"\(maestroMobileModel)","messages":[{"role":"user","content":"I am stuck."}],"stream":false}
""".utf8)
let completionResult = try synchronousRequest(
    url: URL(string: "http://127.0.0.1:\(integrationPort)/v1/chat/completions")!,
    method: "POST",
    body: completionRequest
)
try require(completionResult.status == 200, "loopback completion status")
let completionJSON = try requireValue(
    JSONSerialization.jsonObject(with: completionResult.data) as? [String: Any],
    "loopback completion JSON"
)
try require(completionJSON["model"] as? String == maestroMobileModel, "loopback completion model")
let tagsResult = try synchronousRequest(
    url: URL(string: "http://127.0.0.1:\(integrationPort)/api/tags")!,
    method: "GET"
)
try require(tagsResult.status == 404, "Ollama inventory rejection")

print("IOS LOOPBACK CONTRACT: GREEN (Swift schema, bounded HTTP parser, and loopback socket)")

func synchronousRequest(url: URL, method: String, body: Data? = nil) throws -> (status: Int, data: Data) {
    var request = URLRequest(url: url)
    request.httpMethod = method
    request.httpBody = body
    if body != nil { request.setValue("application/json", forHTTPHeaderField: "Content-Type") }
    let semaphore = DispatchSemaphore(value: 0)
    var resultData = Data()
    var resultStatus = 0
    var resultError: Error?
    URLSession.shared.dataTask(with: request) { data, response, error in
        resultData = data ?? Data()
        resultStatus = (response as? HTTPURLResponse)?.statusCode ?? 0
        resultError = error
        semaphore.signal()
    }.resume()
    guard semaphore.wait(timeout: .now() + 5) == .success else {
        throw VerificationError.failed("loopback request timeout")
    }
    if let resultError { throw resultError }
    return (resultStatus, resultData)
}
