function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function numberMatches(value, expected, tolerance) {
  const actual = Number(String(value).replace(',', '.'));
  return Number.isFinite(actual) && Math.abs(actual - Number(expected)) <= Number(tolerance || 0);
}

function claimMatches(text, claim) {
  const aliases = Array.isArray(claim.aliases) ? claim.aliases : [];
  return aliases.some((alias) => {
    const label = escapeRegex(alias);
    const after = new RegExp(`(?:^|[^a-z0-9])${label}\\s*(?:=|:|is|est|vaut|≈|~)?\\s*(-?\\d+(?:[.,]\\d+)?)(?![0-9])`, 'i');
    const before = new RegExp(`(?:^|[^0-9])(-?\\d+(?:[.,]\\d+)?)\\s*(?:=|:|is|est|pour|for)?\\s*${label}(?![a-z0-9])`, 'i');
    const match = text.match(after) || text.match(before);
    return Boolean(match && numberMatches(match[1], claim.expected, claim.tolerance));
  });
}

export function quantityClaimsEvidence(message, spec = {}) {
  if (spec?.type !== 'quantity_claims' || !Array.isArray(spec.claims) || spec.claims.length === 0) return false;
  const text = String(message || '').toLowerCase();
  return spec.claims.every(claim => claimMatches(text, claim));
}
