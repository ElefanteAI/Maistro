package ai.elefante.maestro.mobile

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Test
import java.net.HttpURLConnection
import java.net.URL

class LoopbackOpenAiServerTest {
    @Test
    fun servesOnlyTheBoundedOpenAiContractAndTelemetry() {
        val engine = object : ChatEngine {
            override val backendName = "TEST"
            override fun complete(request: ChatCompletionRequest) = "What relationship can you write?"
            override fun close() = Unit
        }
        var completions = 0
        val telemetry = object : Telemetry {
            override fun reset() { completions = 0 }
            override fun recordCompletion() { completions += 1 }
            override fun snapshot() = JSONObject().put("inference_requests", completions)
        }
        LoopbackOpenAiServer(engine, telemetry, port = 0).use { server ->
            server.start()
            val base = "http://127.0.0.1:${server.boundPort}"
            assertEquals(200, request("POST", "$base/maestro/metrics/reset", "{}").first)
            val completion = request("POST", "$base/v1/chat/completions", """
                {"model":"$MAESTRO_MODEL","messages":[{"role":"user","content":"I am stuck."}],"stream":false}
            """.trimIndent())
            assertEquals(200, completion.first)
            assertEquals("What relationship can you write?", JSONObject(completion.second)
                .getJSONArray("choices").getJSONObject(0).getJSONObject("message").getString("content"))
            assertEquals(1, JSONObject(request("GET", "$base/maestro/metrics").second).getInt("inference_requests"))
            assertEquals(404, request("GET", "$base/api/tags").first)
            val streaming = request("POST", "$base/v1/chat/completions", """
                {"model":"$MAESTRO_MODEL","messages":[{"role":"user","content":"x"}],"stream":true}
            """.trimIndent())
            assertEquals(400, streaming.first)
            assertFalse(streaming.second.contains("What relationship"))
        }
    }

    private fun request(method: String, url: String, body: String? = null): Pair<Int, String> {
        val connection = URL(url).openConnection() as HttpURLConnection
        connection.requestMethod = method
        connection.connectTimeout = 2000
        connection.readTimeout = 2000
        if (body != null) {
            connection.doOutput = true
            connection.setRequestProperty("Content-Type", "application/json")
            connection.outputStream.use { it.write(body.toByteArray()) }
        }
        val status = connection.responseCode
        val stream = if (status >= 400) connection.errorStream else connection.inputStream
        return status to stream.bufferedReader().use { it.readText() }
    }
}
