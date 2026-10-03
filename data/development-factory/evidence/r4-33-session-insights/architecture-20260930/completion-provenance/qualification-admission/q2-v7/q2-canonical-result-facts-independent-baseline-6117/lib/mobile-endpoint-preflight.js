export function assertLoopbackEndpoint(baseUrl) {
  const url = new URL(baseUrl);
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (!['127.0.0.1', 'localhost', '::1'].includes(host)) {
    throw new Error('mobile endpoint must be reached through a loopback or USB-forwarded loopback address');
  }
  if (!['http:', 'https:'].includes(url.protocol)) throw new Error('mobile endpoint must use http or https');
  return url.toString().replace(/\/$/, '');
}

export async function probeMobileEndpoint({ baseUrl, model, platform, timeoutMs = 15000 }) {
  if (!['android', 'ios'].includes(platform)) throw new Error('platform must be android or ios');
  if (!model) throw new Error('model is required');
  const base = assertLoopbackEndpoint(baseUrl);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  const started = performance.now();
  try {
    const response = await fetch(`${base}/v1/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        messages: [
          { role: 'system', content: 'Return one short plain-text question only.' },
          { role: 'user', content: 'Write a five-word math question.' },
        ],
        temperature: 0,
        max_tokens: 32,
        stream: false,
      }),
      signal: controller.signal,
    });
    const text = await response.text();
    if (!response.ok) throw new Error(`mobile endpoint returned ${response.status}: ${text.slice(0, 300)}`);
    let payload;
    try {
      payload = JSON.parse(text);
    } catch {
      throw new Error('mobile endpoint returned invalid JSON');
    }
    const content = String(payload.choices?.[0]?.message?.content || '').trim();
    if (!content) throw new Error('mobile endpoint response is missing choices[0].message.content');
    if (payload.model && payload.model !== model) throw new Error(`mobile endpoint model mismatch: ${payload.model}`);
    return {
      ok: true,
      platform,
      endpoint: base,
      requested_model: model,
      response_model: payload.model || model,
      latency_ms: Math.round(performance.now() - started),
      response_characters: content.length,
      openai_chat_completions: true,
      ollama_inventory_required: false,
    };
  } finally {
    clearTimeout(timeout);
  }
}
