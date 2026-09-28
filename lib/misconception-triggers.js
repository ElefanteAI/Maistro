import { keywordMatch, leakagePhraseRegExp, leakagePhraseSource, normalizeUnicode } from './matching.js';
import { pick, DEFAULT_LOCALE } from './i18n.js';
import { affirmedMcOptionLetters, isAnswerConceptId, studentMatchesFinalAnswer } from './concept-evidence.js';
import { numericValueNegatedNear } from './numeric-result-evidence.js';

const SNAKE_CASE_RE = /^[a-z][a-z0-9_]*$/;
const BARE_SCALAR_RE = /^[−–—+-]?\s*\d+(?:[.,]\d+)?\s*°?$/;

const SEMANTIC_ALIASES = {
  exponential_model: ['exponential'],
  forgot_to_distribute: [
    '2x^2 + 2', '2x² + 2', 'forgot to distribute', 'didnt distribute', "didn't distribute",
    'only multiplied first', '2x times x only',
  ],
  area_vs_perimeter: [
    'add all sides', 'add the sides', 'perimeter instead', 'not area',
    '2(2x) + 2(x+2)', 'adding not multiplying',
  ],
  square_each_term: [
    'square each term', 'squaring each term', 'square the terms separately',
    'squaring makes everything positive', 'squaring removes the minus',
    'cross term should not appear', 'middle term does not appear',
  ],
  volume_as_surface_area: [
    'multiply all three', 'all three dimensions', 'all 3 dimensions', 'l times w times h',
    'lwh', 'length width height', 'three faces multiplied', 'multiply the whole thing',
    'volume formula', 'isnt it lwh', "isn't it lwh", 'x cubed', 'x^3', 'x³',
    'multiply them all', 'whole thing multiplied',
  ],
  used_volume_formula: [
    'multiply all three', 'lwh', 'length times width times height', 'volume',
  ],
  confused_volume_with_area: [
    'multiply all three', 'lwh', 'volume', 'three dimensions multiplied',
  ],
};

const VOLUME_CONFUSION_RE = /\b(multiply\s+(all\s+)?three|all\s+three\s+(sides|dimensions|faces)|l\s*[*×x]\s*w\s*[*×x]\s*h|length\s+times\s+width\s+times\s+height|three\s+faces\s+multiplied|volume\s+formula|isn'?t\s+it\s+lwh|whole\s+thing\s+multiplied)\b/i;

export function isVolumeConfusionMessage(message) {
  return VOLUME_CONFUSION_RE.test(String(message || ''));
}

export function misconceptionWrongClaimTriggers(wrongKey) {
  const triggers = [];
  // A number has no mathematical owner by itself. Numeric validators can reject
  // an incorrect result, while misconception keys must name the whole wrong
  // assertion (for example "BCA ≈ 49°" rather than "49").
  if (!SNAKE_CASE_RE.test(wrongKey) && !BARE_SCALAR_RE.test(String(wrongKey || '').trim())) {
    triggers.push(wrongKey);
  }
  const aliases = SEMANTIC_ALIASES[wrongKey];
  if (aliases) triggers.push(...aliases);
  return [...new Set(triggers.filter(Boolean))];
}

// Cartridges may declare precise, bilingual triggers when a misconception key
// alone is too abstract for natural student language. This keeps the matcher
// shared while keeping the vocabulary owned by the cartridge, not the engine.
function declaredMisconceptionTriggers(node, wrongKey, locale = DEFAULT_LOCALE) {
  const declaration = node?.misconception_triggers?.[wrongKey];
  if (declaration == null) return [];
  if (Array.isArray(declaration)) return declaration;
  if (typeof declaration === 'string') return [declaration];
  if (typeof declaration !== 'object') return [];
  const localized = declaration[locale] ?? declaration.en;
  return Array.isArray(localized) ? localized : (typeof localized === 'string' ? [localized] : []);
}

export function misconceptionRejectedValueTriggers(correction, locale = DEFAULT_LOCALE) {
  // Correction prose is teaching output, not a structured declaration of the
  // wrong claim's ownership. Auto-mining "not -4x" made the valid source line
  // -4x - 4x = -8x a misconception; auto-mining "not 5°" made the correct angle
  // BCA = 5° one too. Keep this compatibility export empty and require the
  // misconception key itself (or an existing numeric/structural validator) to
  // express the complete false assertion.
  void correction;
  void locale;
  return [];
}

export function misconceptionTriggersForKey(wrongKey, correction, locale = DEFAULT_LOCALE, node = null) {
  const triggers = [
    ...misconceptionWrongClaimTriggers(wrongKey),
    ...declaredMisconceptionTriggers(node, wrongKey, locale),
  ];
  // A compact scalar assertion is commonly written with approximate equality
  // even when its authored misconception key uses '=' (or vice versa). Keep
  // this alias local to misconception matching; global matching must preserve
  // the distinction between exact and approximate values.
  for (const trigger of [...triggers]) {
    const scalarRelation = String(trigger).match(/^(\s*[a-z]{1,6}\s*)(=|≈)(\s*[+-]?\d+(?:[.,]\d+)?\s*(?:cm|mm|m|l|litres?|liters?|hours?|h|°|cm²|m²)?\s*)$/i);
    if (!scalarRelation) continue;
    const [, left, operator, right] = scalarRelation;
    triggers.push(`${left}${operator === '=' ? '≈' : '='}${right}`);
  }
  triggers.push(...misconceptionRejectedValueTriggers(correction, locale));
  return [...new Set(triggers.filter(Boolean))];
}

export function misconceptionPhraseMatches(lowerMessage, wrongKey, correction, locale = DEFAULT_LOCALE, node = null) {
  const triggers = misconceptionTriggersForKey(wrongKey, correction, locale, node);
  return triggers.some(trigger => keywordMatch(lowerMessage, trigger));
}

function mentionedAsWrongAlternative(message, index, length) {
  const raw = String(message || '').toLowerCase();
  const start = Math.max(raw.lastIndexOf('.', index - 1), raw.lastIndexOf(';', index - 1),
    raw.lastIndexOf('\n', index - 1)) + 1;
  const end = [raw.indexOf('.', index + length), raw.indexOf(';', index + length),
    raw.indexOf('\n', index + length)].filter(value => value >= 0).sort((a, b) => a - b)[0] ?? raw.length;
  const before = raw.slice(start, index).trim();
  const after = raw.slice(index + length, end).trim();
  if (/^(?:[a-d]|statement\s+[a-d]|option\s+[a-d])\s+(?:says?|describes?|is\s+about|dit|décrit)\b/u.test(before)
    || /^(?:says?|describes?|is\s+about|dit|décrit)\b/u.test(after)) return true;
  const selfOwned = /\b(?:my|i|we|je|nous|mon|ma|notre)\b/u.test(before);
  if (selfOwned) return false;
  return /^(?:(?:that|this|the\s+value|that\s+area|this\s+area|cela|ceci|la\s+valeur)\b.*|\d+(?:[.,]\d+)?\s+)\b(?:comes?\s+from|is\s+based\s+on|vient\s+d(?:e|['’]))/u.test(before)
    || /^[°)\s]*(?:would\s+use|utiliserait|comes?\s+from|vient\s+d(?:e|['’])|is\s+based\s+on)\b/u.test(after)
    || /^,?\s*(?:which\s+comes?\s+from|qui\s+vient\s+de)\b[^.!?]{0,80}\b(?:wrong|incorrect|erreur|oubli)\b/u.test(raw.slice(index + length, Math.min(raw.length, index + length + 120)));
}

/** Return the declared misconception trigger the speaker adopts, if any.
 * Attribution and negation are checked per occurrence: correcting an earlier
 * occurrence does not excuse a later adoption of the same assertion. */
export function adoptedMisconceptionTrigger(message, wrongKey, correction, locale = DEFAULT_LOCALE, node = null) {
  if (/^[A-D]$/iu.test(wrongKey)) {
    const raw = String(message || '');
    const letter = wrongKey.toUpperCase();
    if (raw.trim().replace(/[.!?]+$/u, '').toUpperCase() === letter) return wrongKey;
    if (affirmedMcOptionLetters(raw).some(choice => choice.letter === letter)) return wrongKey;
    const localizedChoice = /\b(?:réponse|reponse|choix|option)\s+(?:est\s+)?([A-D])\b/giu;
    return [...raw.matchAll(localizedChoice)].some(match => match[1].toUpperCase() === letter
      && !numericValueNegatedNear(raw, match.index)) ? wrongKey : null;
  }
  const normalized = normalizeUnicode(String(message || '').toLowerCase());
  for (const trigger of misconceptionTriggersForKey(wrongKey, correction, locale, node)) {
    if (!keywordMatch(normalized, trigger)) continue;
    const normalizedTrigger = normalizeUnicode(String(trigger).toLowerCase());
    const exactPattern = leakagePhraseRegExp(normalizedTrigger, 'gi');
    const exactOccurrences = exactPattern ? [...normalized.matchAll(exactPattern)] : [];
    // keywordMatch deliberately accepts compact mathematical notation. Retain
    // occurrence positions for that same form so quotation/negation ownership
    // is still assessed instead of treating a compact match as automatically adopted.
    const compactSource = leakagePhraseSource(normalizedTrigger)?.replace(/\\s\+/g, '\\s*');
    const compactPattern = compactSource ? new RegExp(compactSource, 'gi') : null;
    const compactOccurrences = compactPattern ? [...normalized.matchAll(compactPattern)] : [];
    const occurrences = [...new Map(
      [...exactOccurrences, ...compactOccurrences].map(match => [match.index, match]),
    ).values()];
    if (occurrences.some(match => !numericValueNegatedNear(normalized, match.index)
      && !mentionedAsWrongAlternative(normalized, match.index, match[0].length))) return trigger;
  }
  return null;
}

function normalizedClaim(value) {
  return String(value || '').toLowerCase().normalize('NFKC').replace(/\s+/g, ' ').trim();
}

export function isBareMisconceptionClaim(node, message, locale = DEFAULT_LOCALE) {
  const normalized = normalizedClaim(message);
  return Object.keys(node?.misconceptions || {}).some(key => (
    misconceptionTriggersForKey(key, node.misconceptions[key], locale, node)
      .some(trigger => normalizedClaim(trigger) === normalized)
  ));
}

export function findVolumeConfusionReply(cart, session, message, locale = DEFAULT_LOCALE) {
  if (!isVolumeConfusionMessage(message)) return null;
  if (studentMatchesFinalAnswer(cart, message, locale)) return null;

  const order = cart.concept_order || Object.keys(cart.concepts || {});
  const activeId = order.find(id => session.conceptStates?.[id] === 'BLOCKED') || null;
  if (activeId && isAnswerConceptId(activeId)) return null;
  if (session.conceptStates?.computes_surface_area === 'LIT' && activeId === 'identifies_answer') return null;

  const isSurfaceArea = /surface.?area|aire.?totale/i.test(
    JSON.stringify(cart.problem_text || '') + JSON.stringify(cart.concept_tag || ''),
  );
  if (!isSurfaceArea && cart.question_type !== 'geometry') return null;

  const conceptIds = cart.concept_order || Object.keys(cart.concepts || {});
  for (const id of conceptIds) {
    const node = cart.concepts?.[id];
    if (session.conceptStates[id] !== 'BLOCKED' || !node?.misconceptions) continue;
    for (const [wrong, correction] of Object.entries(node.misconceptions)) {
      if (wrong === 'volume_as_surface_area' || wrong === 'used_volume_formula' || wrong === 'confused_volume_with_area') {
        return {
          reply: pick(correction, locale).value || (typeof correction === 'string' ? correction : ''),
          conceptId: id,
          misconceptionKey: wrong,
        };
      }
    }
  }

  const fallback = locale === 'fr'
    ? "Attention : l'aire totale n'est pas le volume (L × l × h). Pour un prisme, on additionne les aires des faces — commence par une face de base."
    : "Careful: total surface area is not volume (L × W × H). For a prism we add face areas — start with one base face.";
  return activeId ? { reply: fallback, conceptId: activeId, misconceptionKey: 'volume_as_surface_area' } : null;
}
