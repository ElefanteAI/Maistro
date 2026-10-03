import { normalizeUnicode } from './matching.js';

/** Compact text for hygiene comparisons (unicode-normalized, lowercased, whitespace-collapsed). */
export function compactForHygiene(text) {
  return normalizeUnicode(String(text ?? '').toLowerCase())
    .replace(/\s*([=<>+\-*/^()[\]√≈,])\s*/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

/** First concept in concept_order — the opening gate (understands_goal, understands_strategy, etc.). */
export function openingConceptId(cartridge) {
  const order = cartridge?.concept_order;
  if (!Array.isArray(order) || order.length === 0) return null;
  const id = order[0];
  const deps = cartridge?.concepts?.[id]?.depends_on;
  if (!Array.isArray(deps) || deps.length !== 0) return null;
  return id;
}

export function isOpeningConcept(cartridge, conceptId) {
  return openingConceptId(cartridge) === conceptId;
}

/** Bare MC option letter only (A/B/C/D). */
export function isBareOptionLetter(keyword) {
  return /^[abcd]$/i.test(String(keyword ?? '').trim());
}

/**
 * Full expanded MC-style polynomial: x² (or higher) with a middle coefficient bridge
 * like +18x+ or -120x+ (three-or-more-term answer expressions).
 */
export function isFullMcAnswerExpression(keyword) {
  const compact = compactForHygiene(keyword).replace(/\^/g, '');
  if (!/x[2-9]|\bx2\b/i.test(compact)) return false;
  // Require linear term sandwiched between other terms: …±NNx±…
  return /[+-]\d*x[+-]\d/i.test(compact);
}

function looksLikeMathExpression(text) {
  const compact = compactForHygiene(text);
  if (compact.length < 5) return false;
  // Must contain a digit and either a variable, operator, or parentheses math.
  return /\d/.test(compact) && (/[a-z]/.test(compact) || /[()+\-*/^]/.test(compact));
}

function addMathFragment(fragments, raw) {
  const text = String(raw ?? '').trim();
  if (!looksLikeMathExpression(text)) return;
  fragments.add(compactForHygiene(text));
}

/** Extract math expressions from a line of text (solution step, final answer, etc.). */
export function extractMathExpressions(text) {
  const found = [];
  const normalized = normalizeUnicode(String(text ?? ''));

  // Strip leading option label: "B) 10x² + 18x + 4"
  const withoutOption = normalized.replace(/^(?:option|answer|choice|choix|réponse)?\s*[abcd]\)\s*/i, '');

  // RHS of equations
  for (const match of withoutOption.matchAll(/=\s*([^.\n;]+)/g)) {
    const rhs = match[1].trim();
    if (looksLikeMathExpression(rhs)) found.push(rhs);
  }

  // Standalone polynomials / products (≥ 7 chars)
  const polyRe = /\d*[a-z](?:\d+)?(?:\s*[+\-]\s*\d*[a-z](?:\d+)?|\s*[+\-]\s*\d+)+/gi;
  for (const match of withoutOption.matchAll(polyRe)) {
    if (match[0].length >= 7) found.push(match[0]);
  }

  // Parenthesized factor chains: (6x+4)(x+1)
  for (const match of withoutOption.matchAll(/\([^)]+\)(?:\s*\([^)]+\))+/g)) {
    if (match[0].length >= 7 && /[0-9x]/i.test(match[0])) found.push(match[0]);
  }

  // Full line if it is mostly math (final_answer style)
  if (looksLikeMathExpression(withoutOption) && /[+\-*/=()]/.test(withoutOption)) {
    found.push(withoutOption);
  }

  return found;
}

/** Pull math expressions from final_answer and solution_path for leakage checks. */
export function extractCartridgeFragments(cartridge) {
  const fragments = new Set();

  const finalAnswer = cartridge?.final_answer;
  const finalTexts = [];
  if (typeof finalAnswer === 'string') finalTexts.push(finalAnswer);
  else if (finalAnswer && typeof finalAnswer === 'object') {
    finalTexts.push(...Object.values(finalAnswer).filter((v) => typeof v === 'string'));
  }
  for (const text of finalTexts) {
    for (const expr of extractMathExpressions(text)) addMathFragment(fragments, expr);
  }

  const solutionPath = cartridge?.solution_path;
  if (Array.isArray(solutionPath)) {
    for (const step of solutionPath) {
      const texts = [];
      if (typeof step === 'string') texts.push(step);
      else if (step && typeof step === 'object') {
        texts.push(...Object.values(step).filter((v) => typeof v === 'string'));
      }
      for (const text of texts) {
        for (const expr of extractMathExpressions(text)) addMathFragment(fragments, expr);
      }
    }
  }

  return fragments;
}

export function matchesCartridgeFragment(keyword, fragments) {
  if (!looksLikeMathExpression(keyword)) return false;
  const kw = compactForHygiene(keyword);
  if (!kw || kw.length < 5) return false;
  for (const frag of fragments) {
    if (kw === frag) return true;
    // Allow minor spacing variants only when both sides are clearly math.
    if (kw.length >= 8 && frag.length >= 8 && (kw.includes(frag) || frag.includes(kw))) return true;
  }
  return false;
}

export function getRemovalReason(keyword, fragments) {
  if (isBareOptionLetter(keyword)) return 'bare_option_letter';
  if (isFullMcAnswerExpression(keyword)) return 'full_mc_expression';
  if (matchesCartridgeFragment(keyword, fragments)) return 'cartridge_fragment';
  return null;
}

export function shouldRemoveOpeningEvidence(keyword, fragments) {
  return getRemovalReason(keyword, fragments) != null;
}

const OPENER_GOAL_RE = /^understands_/;
const ANSWER_CONCEPT_RE = /identifies_answer|selects_answer|final_answer|choose_answer/i;
const MC_ANSWER_PHRASE_RE = /\b(?:option|choice|letter|answer|réponse|reponse)\s+[abcd]\b/i;

export function isHygieneGatedConcept(conceptId) {
  const id = String(conceptId || '');
  return id === 'understands_goal' || OPENER_GOAL_RE.test(id) || ANSWER_CONCEPT_RE.test(id);
}

/**
 * Pattern-based shortcut block for gatekeeper concepts.
 * Blocks terminal MC answers and full algebraic finals on understands_goal / opener steps.
 * When the cartridge is available, only solution/final fragments are treated as full-answer shortcuts.
 */
export function isShortcutEvidenceKeyword(conceptId, keyword, cartridge = null) {
  const id = String(conceptId || '');
  const kw = String(keyword ?? '').trim();
  if (!kw) return false;

  const isOpenerGoal = id === 'understands_goal' || (OPENER_GOAL_RE.test(id) && !ANSWER_CONCEPT_RE.test(id));
  if (!isOpenerGoal) return false;

  if (isBareOptionLetter(kw)) return true;
  if (isFullMcAnswerExpression(kw)) {
    if (cartridge && !matchesCartridgeFragment(kw, extractCartridgeFragments(cartridge))) return false;
    return true;
  }
  if (MC_ANSWER_PHRASE_RE.test(kw)) return true;

  return false;
}

/**
 * Sanitize opening-concept evidence_keywords for one cartridge.
 * Returns { conceptId, removed: [{ locale, keyword, reason }], keptCounts }.
 */
export function sanitizeOpeningEvidence(cartridge) {
  const conceptId = openingConceptId(cartridge);
  if (!conceptId) return { conceptId: null, removed: [], keptCounts: {} };

  const node = cartridge.concepts?.[conceptId];
  const evidence = node?.evidence_keywords;
  if (!evidence || typeof evidence !== 'object') {
    return { conceptId, removed: [], keptCounts: {} };
  }

  const fragments = extractCartridgeFragments(cartridge);
  const removed = [];
  const keptCounts = {};

  for (const locale of ['en', 'fr']) {
    const list = evidence[locale];
    if (!Array.isArray(list)) continue;
    const kept = [];
    for (const keyword of list) {
      const reason = getRemovalReason(keyword, fragments);
      if (reason) {
        removed.push({ locale, keyword, reason });
      } else {
        kept.push(keyword);
      }
    }
    keptCounts[locale] = kept.length;
    evidence[locale] = kept;
  }

  return { conceptId, removed, keptCounts };
}
