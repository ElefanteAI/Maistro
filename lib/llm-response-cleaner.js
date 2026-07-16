/** Normalize provider artifacts before any tutor parsing or guard evaluation. */
export function cleanLlmResponse(text) {
  return String(text || '')
    .replace(/<think>[\s\S]*?<\/think>\s*/g, '')
    // Keep the math content while removing provider-emitted LaTeX wrappers.
    .replace(/\\\[([\s\S]*?)\\\]/g, '$1')
    .replace(/\\\(([\s\S]*?)\\\)/g, '$1')
    .replace(/\$\$([\s\S]*?)\$\$/g, '$1')
    .replace(/\$([^$\n]+)\$/g, '$1')
    // Some SentencePiece-backed runtimes surface their word-boundary marker.
    .replace(/\u2581+/g, ' ')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n[ \t]+/g, '\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}
