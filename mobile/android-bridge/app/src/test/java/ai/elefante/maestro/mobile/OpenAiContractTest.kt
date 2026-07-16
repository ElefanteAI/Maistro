package ai.elefante.maestro.mobile

import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Test

class OpenAiContractTest {
    @Test
    fun acceptsMaestroNonStreamingRequest() {
        val request = OpenAiContract.parse("""
            {
              "model": "$MAESTRO_MODEL",
              "messages": [
                {"role":"system","content":"Ask one question."},
                {"role":"user","content":"I am stuck."}
              ],
              "temperature": 0,
              "max_tokens": 120,
              "stream": false
            }
        """.trimIndent())
        assertEquals(2, request.messages.size)
        assertEquals(120, request.maxTokens)
        assertEquals(0.0, request.temperature, 0.0)
    }

    @Test
    fun rejectsWrongModelStreamingAndNonUserTail() {
        assertThrows(IllegalArgumentException::class.java) {
            OpenAiContract.parse("""{"model":"wrong","messages":[{"role":"user","content":"x"}]}""")
        }
        assertThrows(IllegalArgumentException::class.java) {
            OpenAiContract.parse("""{"model":"$MAESTRO_MODEL","stream":true,"messages":[{"role":"user","content":"x"}]}""")
        }
        assertThrows(IllegalArgumentException::class.java) {
            OpenAiContract.parse("""{"model":"$MAESTRO_MODEL","messages":[{"role":"assistant","content":"x"}]}""")
        }
    }

    @Test
    fun emitsOpenAiResponseShape() {
        val response = OpenAiContract.completion("chatcmpl-test", "What do you know?", "CPU")
        assertEquals(MAESTRO_MODEL, response.getString("model"))
        assertEquals("What do you know?", response.getJSONArray("choices").getJSONObject(0)
            .getJSONObject("message").getString("content"))
    }
}
