import { pick } from './i18n.js';

const NUMBER_PATTERN = /[-+]?\d+(?:[.,]\d+)?/g;

function normalizeNumber(raw) {
  if (raw == null) return null;
  const value = Number(String(raw).replace(',', '.'));
  return Number.isFinite(value) ? value : null;
}

function normalizeQuantityKey(raw) {
  return String(raw || '')
    .trim()
    .replace(/\s+/g, '')
    .replace(/\^2/g, '2')
    .replace(/\u00b2/g, '2')
    .toLowerCase();
}

function pushUnique(list, value) {
  const text = String(value || '').trim();
  if (text && !list.includes(text)) list.push(text);
}

function collectUserMessages(session, options = {}) {
  const messages = [];
  for (const turn of session?.history || []) {
    if (turn?.role === 'user' && turn.content) messages.push(String(turn.content));
  }
  if (options.message) messages.push(String(options.message));
  return messages.slice(-30);
}

function recordQuantity(ledger, key, value, status = 'numeric') {
  const normalized = normalizeQuantityKey(key);
  if (!normalized) return;
  const entry = { status };
  if (value != null) entry.value = value;
  ledger.quantities[normalized] = entry;
}

function extractAssignedQuantities(message, ledger) {
  const assignment = /([A-Za-z][A-Za-z0-9_]*(?:\s*(?:\^2|\u00b2))?|sin\s*\([^)]+\)|area|offset|height)\s*(?:=|\u2248|~|:| is )\s*([-+]?\d+(?:[.,]\d+)?)/gi;
  let match;
  while ((match = assignment.exec(message)) !== null) {
    const value = normalizeNumber(match[2]);
    if (value == null) continue;
    const key = match[1].replace(/\s+/g, '');
    recordQuantity(ledger, key, value);
    pushUnique(ledger.demonstrated, `${key} = ${value}`);
  }
}

function extractExpectedQuantities(cart, messages, ledger, locale) {
  const concepts = cart?.concepts || {};
  for (const conceptId of cart?.concept_order || Object.keys(concepts)) {
    const concept = concepts[conceptId];
    const expected = normalizeNumber(concept?.numeric_validation?.expected);
    if (expected == null) continue;

    const tolerance = normalizeNumber(concept.numeric_validation?.tolerance) ?? 0.01;
    for (const message of messages) {
      const nums = message.match(NUMBER_PATTERN) || [];
      const matched = nums
        .map(normalizeNumber)
        .filter((value) => value != null)
        .some((value) => Math.abs(value - expected) <= tolerance);
      if (!matched) continue;

      recordQuantity(ledger, conceptId, expected);
      const description = pick(concept.description, locale).value || conceptId;
      pushUnique(ledger.demonstrated, description);
      break;
    }
  }
}

function inferRelationAndOperation(message, ledger) {
  const text = message.toLowerCase();
  if (/\bsine law\b|\bloi des sinus\b|sin\s*\(/.test(text)) {
    ledger.last_relation = 'sine_law';
  }
  if (/\bcos\s*\(|\bsin\s*\(|\btan\s*\(/.test(text)) {
    ledger.last_relation = ledger.last_relation || 'trig_ratio';
  }
  if (/pythag|h\s*(?:\^2|\u00b2)|bd\s*(?:\^2|\u00b2)/.test(text)) {
    ledger.last_relation = 'pythagorean';
  }
  if (/\barea\b|\baire\b|\(\s*[^)]*\+\s*[^)]*\)\s*\*/.test(text)) {
    ledger.last_relation = 'area_formula';
  }
  if (/factor|facteur|\(.*\)\(.*\)/.test(text)) {
    ledger.last_relation = 'factoring';
  }

  if (/sqrt|square root|racine|\u221a/.test(text)) {
    ledger.last_operation = 'square_root';
  } else if (/substitut|replace|plug|branche/.test(text)) {
    ledger.last_operation = 'substituted';
  } else if (/=|\u2248|~/.test(text)) {
    ledger.last_operation = 'evaluated';
  }
}

/**
 * Rebuild a lightweight tutoring-plane ledger from the full visible history.
 * The concept graph remains the measurement plane; this ledger only feeds the
 * TutorBrief so the LLM can avoid repeating already-demonstrated work.
 */
export function reconcileEvidenceLedger(cart, session, options = {}) {
  const locale = options.locale || 'en';
  const messages = collectUserMessages(session, options);
  const ledger = {
    quantities: {},
    last_relation: null,
    last_operation: null,
    demonstrated: [],
  };

  for (const message of messages) {
    extractAssignedQuantities(message, ledger);
    inferRelationAndOperation(message, ledger);
  }
  extractExpectedQuantities(cart, messages, ledger, locale);

  return ledger;
}
