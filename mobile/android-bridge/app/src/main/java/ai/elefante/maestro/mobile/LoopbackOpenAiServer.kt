package ai.elefante.maestro.mobile

import org.json.JSONObject
import java.io.BufferedInputStream
import java.io.BufferedOutputStream
import java.io.Closeable
import java.net.InetAddress
import java.net.ServerSocket
import java.net.Socket
import java.net.SocketException
import java.nio.charset.StandardCharsets
import java.util.UUID
import java.util.concurrent.Executors
import java.util.concurrent.Semaphore
import java.util.concurrent.atomic.AtomicBoolean

internal class LoopbackOpenAiServer(
    private val engine: ChatEngine,
    private val telemetry: Telemetry,
    private val port: Int = MAESTRO_PORT,
) : Closeable {
    private val running = AtomicBoolean(false)
    private val generationLock = Semaphore(1, true)
    private val acceptor = Executors.newSingleThreadExecutor()
    private val clients = Executors.newFixedThreadPool(2)
    private var serverSocket: ServerSocket? = null
    val boundPort: Int
        get() = serverSocket?.localPort ?: error("server_not_started")

    fun start() {
        check(running.compareAndSet(false, true)) { "server_already_started" }
        serverSocket = ServerSocket(port, 8, InetAddress.getByName("127.0.0.1"))
        acceptor.execute {
            while (running.get()) {
                try {
                    val socket = serverSocket?.accept() ?: break
                    clients.execute { handle(socket) }
                } catch (failure: SocketException) {
                    if (running.get()) throw failure
                }
            }
        }
    }

    private fun handle(socket: Socket) = socket.use { client ->
        client.soTimeout = 180_000
        val input = BufferedInputStream(client.getInputStream())
        val output = BufferedOutputStream(client.getOutputStream())
        try {
            val requestLine = readLine(input, 8192).split(' ')
            require(requestLine.size == 3) { "invalid_request_line" }
            val method = requestLine[0]
            val path = requestLine[1].substringBefore('?')
            val headers = linkedMapOf<String, String>()
            while (true) {
                val line = readLine(input, 8192)
                if (line.isEmpty()) break
                require(headers.size < 64) { "too_many_headers" }
                val separator = line.indexOf(':')
                require(separator > 0) { "invalid_header" }
                headers[line.substring(0, separator).lowercase()] = line.substring(separator + 1).trim()
            }
            val contentLength = headers["content-length"]?.toIntOrNull() ?: 0
            require(contentLength in 0..1_000_000) { "invalid_content_length" }
            require(headers["transfer-encoding"] == null) { "transfer_encoding_not_supported" }
            if (method == "POST") {
                require(headers["content-type"]?.substringBefore(';')?.trim() == "application/json") {
                    "content_type_must_be_application_json"
                }
            }
            val bodyBytes = readExactly(input, contentLength)
            val body = bodyBytes.toString(StandardCharsets.UTF_8)

            when {
                method == "GET" && path == "/health" -> send(output, 200, JSONObject()
                    .put("status", "ready")
                    .put("model", MAESTRO_MODEL)
                    .put("backend", engine.backendName)
                    .put("loopback_only", true))
                method == "POST" && path == "/maestro/metrics/reset" -> {
                    telemetry.reset()
                    send(output, 200, JSONObject().put("status", "reset"))
                }
                method == "GET" && path == "/maestro/metrics" -> send(output, 200, telemetry.snapshot())
                method == "POST" && path == "/v1/chat/completions" -> complete(output, body)
                else -> send(output, 404, OpenAiContract.error("not_found", "Endpoint not found."))
            }
        } catch (failure: IllegalArgumentException) {
            send(output, 400, OpenAiContract.error("invalid_request", failure.message ?: "Invalid request."))
        } catch (failure: Throwable) {
            send(output, 500, OpenAiContract.error("runtime_error", failure.message ?: failure.javaClass.simpleName))
        }
    }

    private fun complete(output: BufferedOutputStream, body: String) {
        if (!generationLock.tryAcquire()) {
            send(output, 429, OpenAiContract.error("busy", "Only one on-device generation may run at a time."))
            return
        }
        try {
            val request = OpenAiContract.parse(body)
            val response = engine.complete(request)
            telemetry.recordCompletion()
            send(output, 200, OpenAiContract.completion("chatcmpl-${UUID.randomUUID()}", response, engine.backendName))
        } finally {
            generationLock.release()
        }
    }

    private fun readLine(input: BufferedInputStream, limit: Int): String {
        val bytes = ArrayList<Byte>()
        while (bytes.size < limit) {
            val value = input.read()
            if (value < 0) break
            if (value == '\n'.code) break
            if (value != '\r'.code) bytes.add(value.toByte())
        }
        require(bytes.size < limit) { "line_too_long" }
        return bytes.toByteArray().toString(StandardCharsets.US_ASCII)
    }

    private fun readExactly(input: BufferedInputStream, length: Int): ByteArray {
        val result = ByteArray(length)
        var offset = 0
        while (offset < length) {
            val read = input.read(result, offset, length - offset)
            require(read >= 0) { "incomplete_body" }
            offset += read
        }
        return result
    }

    private fun send(output: BufferedOutputStream, status: Int, payload: JSONObject) {
        val body = payload.toString().toByteArray(StandardCharsets.UTF_8)
        val reason = when (status) {
            200 -> "OK"
            400 -> "Bad Request"
            404 -> "Not Found"
            429 -> "Too Many Requests"
            else -> "Internal Server Error"
        }
        output.write("HTTP/1.1 $status $reason\r\n".toByteArray(StandardCharsets.US_ASCII))
        output.write("Content-Type: application/json; charset=utf-8\r\n".toByteArray(StandardCharsets.US_ASCII))
        output.write("Content-Length: ${body.size}\r\n".toByteArray(StandardCharsets.US_ASCII))
        output.write("Connection: close\r\n\r\n".toByteArray(StandardCharsets.US_ASCII))
        output.write(body)
        output.flush()
    }

    override fun close() {
        running.set(false)
        runCatching { serverSocket?.close() }
        acceptor.shutdownNow()
        clients.shutdownNow()
        telemetry.close()
    }
}
