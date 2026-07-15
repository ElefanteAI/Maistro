export function parseConceptEval(rawReply) {
  const source = String(rawReply || '');
  const evalMatch = source.match(/```concept_eval\n([\s\S]*?)```/);
  if (!evalMatch) return { reply: source, judgments: null };
  const reply = source.replace(/\n*```concept_eval\n[\s\S]*?```\s*$/, '').trim();
  const judgments = {};
  for (const line of evalMatch[1].trim().split('\n')) {
    const current = line.match(/^(\S+):\s*(YES|NO)\s*\|\s*misconception:\s*([^|]+?)\s*\|\s*reason:\s*(.+)$/i);
    const legacy = current ? null : line.match(/^(\S+):\s*(YES|NO)\s*\|\s*reason:\s*(.+)$/i);
    const match = current || legacy;
    if (!match) continue;
    const misconception = current ? current[3].trim() : 'NONE';
    judgments[match[1]] = {
      demonstrated: match[2].toUpperCase() === 'YES',
      contract_valid: Boolean(current),
      misconception_key: /^(?:none|null|-)$/.test(misconception.toLowerCase()) ? null : misconception,
      reason: match[current ? 4 : 3].trim(),
    };
  }
  return { reply, judgments };
}

export function judgmentBlocksMasteryForMisconception(node, judgment) {
  if (judgment?.contract_valid !== true) return true;
  const key = judgment?.misconception_key;
  if (!key) return false;
  return true;
}
