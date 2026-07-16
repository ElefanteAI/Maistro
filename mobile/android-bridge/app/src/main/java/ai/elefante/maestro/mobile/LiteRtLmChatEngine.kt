package ai.elefante.maestro.mobile

import android.content.Context
import com.google.ai.edge.litertlm.Backend
import com.google.ai.edge.litertlm.Contents
import com.google.ai.edge.litertlm.ConversationConfig
import com.google.ai.edge.litertlm.Engine
import com.google.ai.edge.litertlm.EngineConfig
import com.google.ai.edge.litertlm.Message
import com.google.ai.edge.litertlm.SamplerConfig
import kotlinx.coroutines.runBlocking
import java.io.Closeable
import java.io.File

internal interface ChatEngine : Closeable {
    val backendName: String
    fun complete(request: ChatCompletionRequest): String
}

internal class LiteRtLmChatEngine private constructor(
    private val engine: Engine,
    override val backendName: String,
) : ChatEngine {
    override fun complete(request: ChatCompletionRequest): String {
        val system = buildList {
            addAll(request.messages.filter { it.role == "system" }.map { it.content })
            add("Hard response limit: no more than ${request.maxTokens} tokens.")
        }.joinToString("\n\n")
        val conversational = request.messages.filter { it.role != "system" }
        val finalUser = conversational.last().content
        val history = conversational.dropLast(1).map {
            if (it.role == "assistant") Message.model(it.content) else Message.user(it.content)
        }
        val config = ConversationConfig(
            systemInstruction = Contents.of(system),
            initialMessages = history,
            samplerConfig = SamplerConfig(
                topK = 40,
                topP = request.topP,
                temperature = request.temperature,
                seed = 0,
            ),
            channels = emptyList(),
        )
        return engine.createConversation(config).use { conversation ->
            conversation.sendMessage(finalUser).toString().trim()
        }.also { require(it.isNotEmpty()) { "model_returned_empty_response" } }
    }

    override fun close() = engine.close()

    companion object {
        fun initialize(context: Context, modelFile: File): LiteRtLmChatEngine {
            require(modelFile.isFile && modelFile.length() > 0) { "model_file_missing" }
            val failures = mutableListOf<String>()
            for ((backend, label) in listOf(Backend.GPU() to "GPU", Backend.CPU() to "CPU")) {
                val engine = Engine(EngineConfig(
                    modelPath = modelFile.absolutePath,
                    backend = backend,
                    maxNumTokens = 4096,
                    cacheDir = context.cacheDir.absolutePath,
                ))
                try {
                    runBlocking { engine.initialize() }
                    return LiteRtLmChatEngine(engine, label)
                } catch (failure: Throwable) {
                    failures += "$label:${failure.javaClass.simpleName}"
                    runCatching { engine.close() }
                }
            }
            error("litert_lm_initialization_failed:${failures.joinToString(",")}")
        }
    }
}
