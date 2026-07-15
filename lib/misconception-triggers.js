import { keywordMatch } from './matching.js';
import { pick, DEFAULT_LOCALE } from './i18n.js';
import { isAnswerConceptId, studentMatchesFinalAnswer } from './concept-evidence.js';

const SNAKE_CASE_RE = /^[a-z][a-z0-9_]*$/;

const SEMANTIC_ALIASES = {
  forgot_to_distribute: [
    '2x^2 + 2', '2x² + 2', 'forgot to distribute', 'didnt distribute', "didn't distribute",
    'only multiplied first', '2x times x only',
  ],
  area_vs_perimeter: [
    'add all sides', 'add the sides', 'perimeter instead', 'not area',
    '2(2x) + 2(x+2)', 'adding not multiplying',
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

function correctionSnippetTriggers(correction, locale = DEFAULT_LOCALE) {
  const text = typeof correction === 'string'
    ? correction
    : (pick(correction, locale).value || pick(correction, 'en').value || '');
  if (!text) return [];
  const first = String(text).split(/[.!?]/)[0].trim();
  if (first.length < 12) return [];
  return [first.slice(0, 80)];
}

export function misconceptionWrongClaimTriggers(wrongKey) {
  const triggers = [];
  if (!SNAKE_CASE_RE.test(wrongKey)) {
    triggers.push(wrongKey);
  }
  const aliases = SEMANTIC_ALIASES[wrongKey];
  if (aliases) triggers.push(...aliases);
  return [...new Set(triggers.filter(Boolean))];
}

export function misconceptionTriggersForKey(wrongKey, correction, locale = DEFAULT_LOCALE) {
  const triggers = [...misconceptionWrongClaimTriggers(wrongKey)];
  triggers.push(...correctionSnippetTriggers(correction, locale));
  return [...new Set(triggers.filter(Boolean))];
}

export function misconceptionPhraseMatches(lowerMessage, wrongKey, correction, locale = DEFAULT_LOCALE) {
  const triggers = misconceptionTriggersForKey(wrongKey, correction, locale);
  return triggers.some(trigger => keywordMatch(lowerMessage, trigger));
}

function normalizedClaim(value) {
  return String(value || '').toLowerCase().normalize('NFKC').replace(/\s+/g, ' ').trim();
}

export function isBareMisconceptionClaim(node, message) {
  const normalized = normalizedClaim(message);
  return Object.keys(node?.misconceptions || {}).some(key => (
    misconceptionWrongClaimTriggers(key).some(trigger => normalizedClaim(trigger) === normalized)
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
