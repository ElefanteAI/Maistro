import { pick, pickArray } from './i18n.js';
import { keywordMatch, numericValueMatch } from './matching.js';
import { conceptHasEvidence, hasProportionSetupEvidence } from './concept-evidence.js';
import { expressionEquivalentEvidence } from './algebraic-equivalence.js';
import { evidenceValidationSpecs } from './evidence-validator-registry.js';
import { quantityClaimsEvidence } from './quantity-claim-evidence.js';
import { assertionClauses, independentEvidenceText } from './evidence-provenance.js';
import { classifyStudentMove, isExplanationRequest, shouldBlockGraphDelta } from './student-move-classifier.js';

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
  const prior = [];
  for (const turn of session?.history || []) {
    if (turn?.role === 'user' && turn.content) messages.push({ message: String(turn.content), prior: [...prior] });
    prior.push(turn);
  }
  if (options.message) messages.push({ message: String(options.message), prior });
  return messages.slice(-30);
}

function recordQuantity(ledger, key, value, status = 'numeric') {
  const normalized = normalizeQuantityKey(key);
  if (!normalized) return;
  const entry = { status };
  if (value != null) entry.value = value;
  ledger.quantities[normalized] = entry;
}

function assignedQuantity(message) {
  const match = message.match(/(?:^|\s)(sin\s*\([^)]+\)|[A-Za-z][A-Za-z0-9_]*(?:\s*(?:\^2|²))?)\s*(?:=|≈|~|:|\bis\b|\best\b)\s*(.+)/i);
  if (!match) return null;
  const rhs = match[2].replace(/[.!]+$/, '').trim();
  const numeric = rhs.match(/^([-+]?\d+(?:[.,]\d+)?)\s*(?:[\p{L}°²³%]+)?$/u);
  return { key: match[1].replace(/\s+/g, ''), rhs, value: numeric ? normalizeNumber(numeric[1]) : null };
}

function quantityBelongsToNode(key, node, locale) {
  return [pick(node.description, locale).value, pick(node.formula_explanation, locale).value,
    ...pickArray(node.numeric_validation?.required_keywords, locale).value]
    .some(context => context && keywordMatch(context, key));
}

function validatedAssignment(node, assignment, text, locale) {
  const claims = evidenceValidationSpecs(node).filter(spec => spec.type === 'quantity_claims');
  if (claims.some(spec => spec.claims.some(claim => quantityClaimsEvidence(text, { ...spec, claims: [claim] })))) return true;
  const expected = normalizeNumber(node.numeric_validation?.expected);
  if (expected === null || !quantityBelongsToNode(assignment.key, node, locale)) return false;
  const tolerance = normalizeNumber(node.numeric_validation?.tolerance) ?? 0;
  if (assignment.value !== null) {
    if (/(?:\^2|²)$/.test(assignment.key)) {
      // Authored squared intermediate quantities preserve a legitimate partial
      // step without inferring that the unsquared result was demonstrated.
      const squared = expected ** 2;
      const squaredTolerance = (Math.abs(expected) + tolerance) ** 2 - squared;
      return Math.abs(assignment.value - squared) <= squaredTolerance;
    }
    return numericValueMatch(String(assignment.value), expected, tolerance);
  }
  // Reuse the structural evaluator to validate a numeric operation before
  // treating an unevaluated setup as demonstrated (never from a keyword alone).
  return expressionEquivalentEvidence(assignment.rhs, {
    type: 'expression_equivalence', expected: String(expected),
    tolerance: tolerance / Math.max(1, Math.abs(expected)),
  });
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
    mentioned: [],
  };

  for (const { message, prior } of messages) {
    const move = classifyStudentMove(message, locale);
    if (isExplanationRequest(message) || shouldBlockGraphDelta(move.class, {}, message, locale)) continue;
    for (const [conceptId, node] of Object.entries(cart?.concepts || {})) {
      const independent = independentEvidenceText(node, message, prior, locale);
      if (!independent.trim()) continue;
      const complete = conceptHasEvidence(node, independent, locale, {
        cart, conceptId, allowBareActiveNumeric: session?.conceptStates?.[conceptId] === 'BLOCKED',
      });
      for (const clause of assertionClauses(independent)) {
        const assignment = assignedQuantity(clause);
        const validAssignment = assignment && validatedAssignment(node, assignment, clause, locale);
        const structural = hasProportionSetupEvidence(node, clause);
        const nonMathEvidence = complete && !/[\d=≈]/.test(clause);
        if (!validAssignment && !structural && !nonMathEvidence) {
          if (assignment) pushUnique(ledger.mentioned, clause);
          continue;
        }
        if (validAssignment && assignment.value !== null) {
          recordQuantity(ledger, assignment.key, assignment.value);
          pushUnique(ledger.demonstrated, `${normalizeQuantityKey(assignment.key)} = ${assignment.value}`);
        } else {
          pushUnique(ledger.demonstrated, clause);
        }
        inferRelationAndOperation(clause, ledger);
      }
      // Full solved descriptions belong only to earned, fully validated work.
      // A matching scalar never establishes an authored multi-part conclusion.
      if (complete && session?.conceptStates?.[conceptId] === 'LIT') {
        pushUnique(ledger.demonstrated, pick(node.description, locale).value || conceptId);
      }
    }
  }

  return ledger;
}
