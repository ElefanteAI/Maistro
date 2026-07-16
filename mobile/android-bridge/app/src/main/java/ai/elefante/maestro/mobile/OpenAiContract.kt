package ai.elefante.maestro.mobile

import org.json.JSONArray
import org.json.JSONObject

internal const val MAESTRO_MODEL = "google/gemma-3n-E2B-it-litert-lm"
internal const val MAESTRO_PORT = 11435
internal const val LITERT_LM_VERSION = "0.14.0"

internal data class ChatMessage(val role: String, val content: String)

internal data class ChatCompletionRequest(
    val model: String,
    val messages: List<ChatMessage>,
    val temperature: Double,
    val topP: Double,
    val maxTokens: Int,
)

internal object OpenAiContract {
    private const val MAX_REQUEST_CHARACTERS = 1_000_000

    fun parse(body: String): ChatCompletionRequest {
        require(body.length <= MAX_REQUEST_CHARACTERS) { "request_too_large" }
        val json = JSONObject(body)
        require(!json.optBoolean("stream", false)) { "streaming_not_supported" }
        val model = json.optString("model").trim()
        require(model == MAESTRO_MODEL) { "unsupported_model" }
        val rawMessages = requireNotNull(json.optJSONArray("messages")) { "messages_required" }
        require(rawMessages.length() in 1..64) { "invalid_message_count" }
        val messages = buildList {
            repeat(rawMessages.length()) { index ->
                val raw = rawMessages.getJSONObject(index)
                val role = raw.optString("role").trim()
                require(role in setOf("system", "user", "assistant")) { "unsupported_message_role" }
                val content = raw.optString("content").trim()
                require(content.isNotEmpty()) { "empty_message" }
                add(ChatMessage(role, content))
            }
        }
        require(messages.last().role == "user") { "last_message_must_be_user" }
        return ChatCompletionRequest(
            model = model,
            messages = messages,
            temperature = json.optDouble("temperature", 0.4).coerceIn(0.0, 2.0),
            topP = json.optDouble("top_p", 0.95).coerceIn(0.0, 1.0),
            maxTokens = json.optInt("max_tokens", 500).coerceIn(1, 900),
        )
    }

    fun completion(id: String, content: String, backend: String): JSONObject = JSONObject()
        .put("id", id)
        .put("object", "chat.completion")
        .put("created", System.currentTimeMillis() / 1000)
        .put("model", MAESTRO_MODEL)
        .put("system_fingerprint", "litert-lm-$LITERT_LM_VERSION-$backend")
        .put("choices", JSONArray().put(JSONObject()
            .put("index", 0)
            .put("message", JSONObject().put("role", "assistant").put("content", content))
            .put("finish_reason", "stop")))

    fun error(code: String, message: String): JSONObject = JSONObject()
        .put("error", JSONObject().put("code", code).put("message", message).put("type", "invalid_request_error"))
}
