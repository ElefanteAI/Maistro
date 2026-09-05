import {
  keywordMatch,
  leakagePhraseRegExp,
  normalizeUnicode,
  numericValueMatch,
  extractNumericValues,
} from './matching.js';
import { pick, pickArray, DEFAULT_LOCALE } from './i18n.js';
import { conceptHasEvidence, findNumericMismatchFeedback, isAnswerConceptId } from './concept-evidence.js';
import { isVolumeConfusionMessage, misconceptionWrongClaimTriggers } from './misconception-triggers.js';
import { POSITIVE_ACKNOWLEDGEMENT_RE } from './session-metrics.js';
import { humanizeConceptId } from './session-progress.js';

const LATEX_DISPLAY_RE = /\\\[|\\\]|\\\(|\\\)|\$\$/;
const PROHIBITED_ANGLE_RE = /\bnot\s+(\d+)\s*°/gi;

export function tutorReplyHasLatex(text) {
  return LATEX_DISPLAY_RE.test(String(text || ''));
}

export function parseDiagramProhibitedAngles(diagramDesc) {
  const text = String(diagramDesc || '');
  const degrees = new Set();
  let match;
  const re = new RegExp(PROHIBITED_ANGLE_RE.source, 'gi');
  while ((match = re.exec(text)) !== null) {
    const deg = Number(match[1]);
    if (Number.isFinite(deg)) degrees.add(deg);
  }
  return [...degrees];
}

function claimMatchText(text) {
  return normalizeUnicode(String(text || '').toLowerCase());
}

function negatesClaim(text, trigger) {
  const raw = claimMatchText(text);
  const needle = claimMatchText(trigger).trim();
  if (!needle || needle.length < 4) return false;
  const slice = needle.slice(0, Math.min(needle.length, 32));
  const escaped = slice.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  if (new RegExp(`\\b(?:not|no|isn'?t|never|nor|don'?t)\\b[^.!?]{0,48}${escaped}`, 'i').test(raw)) {
    return true;
  }
  const idx = raw.indexOf(slice);
  if (idx > 0) {
    const before = raw.slice(Math.max(0, idx - 24), idx);
    if (/\b(?:not|no|isn'?t|never|nor|don'?t)\s*$/.test(before)) return true;
  }
  return false;
}

export function tutorContradictsDiagramAngles(text, diagramDesc) {
  const prohibitions = parseDiagramProhibitedAngles(diagramDesc);
  if (!prohibitions.length) return null;
  const lower = String(text || '').toLowerCase();
  for (const deg of prohibitions) {
    const patterns = [
      new RegExp(`\\b${deg}\\s*°`),
      new RegExp(`\\b(?:cos|sin|tan)\\s*\\(\\s*${deg}\\b`, 'i'),
      new RegExp(`\\bangle\\s+(?:\\w+\\s+){0,3}(?:is|=)\\s*${deg}\\b`, 'i'),
    ];
    if (patterns.some(re => re.test(lower))) {
      return { code: 'diagram_angle_contradiction', degree: deg };
    }
  }
  return null;
}

function escapeRegExp(text) {
  return String(text || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function uniqueStrings(values) {
  return [...new Set(values.map(v => String(v || '').trim()).filter(Boolean))];
}

function sideKey(side) {
  return String(side || '').toUpperCase().replace(/[^A-Z]/g, '').split('').sort().join('');
}

function sideRegexSource(side) {
  const value = String(side || '').toUpperCase().replace(/[^A-Z]/g, '');
  if (value.length !== 2) return null;
  return `(?:${escapeRegExp(value)}|${escapeRegExp([...value].reverse().join(''))})`;
}

function targetAngleNames(cart, locale = DEFAULT_LOCALE) {
  const sources = [
    pick(cart?.problem_text, locale).value,
    pick(cart?.problem_text, DEFAULT_LOCALE).value,
    pick(cart?.strategy_overview, locale).value,
    pick(cart?.strategy_overview, DEFAULT_LOCALE).value,
  ].join('\n');
  const names = [];
  const re = /(?:∠|angle\s+)([A-Z]{3})\b/gi;
  let match;
  while ((match = re.exec(sources)) !== null) {
    names.push(match[1].toUpperCase());
  }
  return uniqueStrings(names);
}

function diagramSideLabels(cart, locale = DEFAULT_LOCALE) {
  const diagramDesc = pick(cart?.diagram?.description, locale).value
    || pick(cart?.diagram?.description, DEFAULT_LOCALE).value
    || '';
  const sides = [];
  const re = /\b([A-Z]{2})\s*=/g;
  let match;
  while ((match = re.exec(diagramDesc)) !== null) {
    sides.push(match[1].toUpperCase());
  }
  return uniqueStrings(sides);
}

function triangleSidesFromAngle(angleName) {
  const letters = uniqueStrings(String(angleName || '').toUpperCase().replace(/[^A-Z]/g, '').split(''));
  if (letters.length !== 3) return [];
  return [
    `${letters[0]}${letters[1]}`,
    `${letters[0]}${letters[2]}`,
    `${letters[1]}${letters[2]}`,
  ];
}

function targetAngleRegexSource(angleName) {
  const angle = String(angleName || '').toUpperCase().replace(/[^A-Z]/g, '');
  if (angle.length !== 3) return null;
  const vertex = angle[1];
  return [
    `∠\\s*${escapeRegExp(angle)}`,
    `angle\\s+${escapeRegExp(angle)}`,
    `angle\\s+${escapeRegExp(vertex)}\\b`,
    `angle\\s+at\\s+${escapeRegExp(vertex)}\\b`,
    `vertex\\s+${escapeRegExp(vertex)}\\b`,
  ].join('|');
}

function wrongOppositeSideClaimIsNegated(text, sideSource) {
  const raw = String(text || '').replace(/\*/g, '');
  return new RegExp(`\\b(?:not|no|isn'?t|never|wrong|incorrect)\\b[^.!?]{0,60}\\b${sideSource}\\b`, 'i').test(raw)
    || new RegExp(`\\b${sideSource}\\b[^.!?]{0,50}\\b(?:not|isn'?t|wrong|incorrect)\\b[^.!?]{0,40}\\b(?:opposite|across\\s+from)\\b`, 'i').test(raw);
}

function tutorContradictsTargetAngleOppositeSide(text, cart, locale = DEFAULT_LOCALE) {
  const raw = String(text || '').replace(/\*\*/g, '');
  if (!/\b(?:opposite|across\s+from|actually)\b/i.test(raw)) return null;

  for (const angleName of targetAngleNames(cart, locale)) {
    const angle = angleName.toUpperCase();
    const correctSide = `${angle[0]}${angle[2]}`;
    const angleSource = targetAngleRegexSource(angle);
    if (!angleSource) continue;

    const candidateSides = uniqueStrings([
      ...diagramSideLabels(cart, locale),
      ...triangleSidesFromAngle(angle),
    ]);
    for (const side of candidateSides) {
      if (sideKey(side) === sideKey(correctSide)) continue;
      const sideSource = sideRegexSource(side);
      if (!sideSource) continue;
      if (wrongOppositeSideClaimIsNegated(raw, sideSource)) continue;

      const sideThenOpposite = new RegExp(
        `\\b${sideSource}\\b(?:\\s*\\([^)]*\\))?[^.!?]{0,80}\\b(?:is|=|as|be|being|actually)?\\s*(?:the\\s+)?(?:side\\s+)?(?:opposite|across\\s+from)\\b[^.!?]{0,80}(?:${angleSource})`,
        'i',
      );
      const oppositeThenSide = new RegExp(
        `\\b(?:opposite|across\\s+from)\\b[^.!?]{0,80}(?:${angleSource})[^.!?]{0,80}\\b(?:(?:it'?s|it\\s+is)\\s+actually|actually|really|instead|should\\s+be|would\\s+be|is|=)\\s+(?:side\\s+)?${sideSource}\\b`,
        'i',
      );

      if (sideThenOpposite.test(raw) || oppositeThenSide.test(raw)) {
        return {
          code: 'target_angle_opposite_side_contradiction',
          angle,
          expected_side: correctSide,
          claimed_side: side,
        };
      }
    }
  }
  return null;
}

function oppositeSideForTriangleVertex(triangle, vertex) {
  const letters = String(triangle || '').toUpperCase().replace(/[^A-Z]/g, '').split('');
  const v = String(vertex || '').toUpperCase();
  if (letters.length !== 3 || !letters.includes(v)) return null;
  return letters.filter((letter) => letter !== v).join('');
}

function triangleAngleOppositeClaim(raw, triangle, vertex, claimedSide) {
  const expectedSide = oppositeSideForTriangleVertex(triangle, vertex);
  if (!expectedSide) return null;
  const sideSource = sideRegexSource(claimedSide);
  if (!sideSource || wrongOppositeSideClaimIsNegated(raw, sideSource)) return null;
  if (sideKey(claimedSide) === sideKey(expectedSide)) return null;
  return {
    code: 'triangle_angle_opposite_side_contradiction',
    triangle: String(triangle || '').toUpperCase(),
    vertex: String(vertex || '').toUpperCase(),
    expected_side: expectedSide,
    claimed_side: String(claimedSide || '').toUpperCase(),
  };
}

function tutorContradictsTriangleAngleOppositeSide(text) {
  const raw = String(text || '').replace(/\*\*/g, '');
  if (!/\b(?:triangle|angle|opposite)\b/i.test(raw)) return null;
  const sideClaim = '\\b(?:opposite|across\\s+from)\\b[^.!?]{0,30}(?:to\\s+)?(?:the\\s+)?(?:side\\s+)?([A-Z]{2})\\b';
  const patterns = [
    {
      re: new RegExp(`\\btriangle\\s+([A-Z]{3})\\b[^.!?]{0,180}\\bangle\\s+at\\s+(?:vertex\\s+)?([A-Z])\\b[^.!?]{0,140}${sideClaim}`, 'i'),
      order: ['triangle', 'vertex', 'claimed'],
    },
    {
      re: new RegExp(`\\bangle\\s+at\\s+(?:vertex\\s+)?([A-Z])\\b[^.!?]{0,180}\\btriangle\\s+([A-Z]{3})\\b[^.!?]{0,140}${sideClaim}`, 'i'),
      order: ['vertex', 'triangle', 'claimed'],
    },
    {
      re: new RegExp(`\\b\\d+(?:\\.\\d+)?\\s*°?\\s*(?:angle\\s+)?(?:is\\s+)?at\\s+(?:vertex\\s+)?([A-Z])\\b[^.!?]{0,180}\\btriangle\\s+([A-Z]{3})\\b[^.!?]{0,140}${sideClaim}`, 'i'),
      order: ['vertex', 'triangle', 'claimed'],
    },
  ];
  for (const pattern of patterns) {
    const match = raw.match(pattern.re);
    if (!match) continue;
    const values = Object.fromEntries(pattern.order.map((name, index) => [name, match[index + 1]]));
    const { triangle, vertex, claimed } = values;
    const conflict = triangleAngleOppositeClaim(raw, triangle, vertex, claimed);
    if (conflict) return conflict;
  }
  return null;
}

export function tutorTeachesListedMisconception(text, cart, activeStepId, locale = DEFAULT_LOCALE) {
  const concept = cart?.concepts?.[activeStepId];
  if (!concept?.misconceptions) return null;
  const lower = claimMatchText(text);
  const neutralMcListing = isNeutralMcOptionListing(text);
  for (const [wrongKey] of Object.entries(concept.misconceptions)) {
    if (neutralMcListing) continue;
    const triggers = misconceptionWrongClaimTriggers(wrongKey);
    const hit = triggers.find(trigger => keywordMatch(lower, trigger));
    if (hit && !negatesClaim(text, hit)) {
      return { code: 'tutor_teaches_misconception', key: wrongKey, concept_id: activeStepId };
    }
  }
  return null;
}

function sideValueMisconceptionSpec(wrongKey) {
  const normalized = normalizeUnicode(String(wrongKey || '').toLowerCase());
  const match = normalized.match(/\b(?:side|segment)?\s*([a-z]{2})\s*(?:=|≈|is|which\s+is)\s*(?:about\s+|approximately\s+|around\s+)?(\d+(?:[.,]\d+)?)(?!\s*[/a-z(])/i);
  if (!match) return null;
  return { side: match[1].toUpperCase(), value: match[2].replace(',', '.') };
}

function numberValueSource(value) {
  const [whole, decimal] = String(value || '').split('.');
  return decimal ? `${escapeRegExp(whole)}[.,]${escapeRegExp(decimal)}` : `${escapeRegExp(whole)}(?:[.,]0+)?`;
}

function sideValueMisconceptionMatch(text, wrongKey) {
  const spec = sideValueMisconceptionSpec(wrongKey);
  if (!spec) return false;
  const sideSource = sideRegexSource(spec.side);
  if (!sideSource) return false;
  const valueSource = numberValueSource(spec.value);
  const direct = new RegExp(
    `\\b(?:side|segment)?\\s*${sideSource}\\b\\s*(?:=|≈|is|equals|measures|has\\s+length(?:\\s+of)?|which\\s+is)\\s*(?:the\\s+)?(?:about\\s+|approximately\\s+|around\\s+|also\\s+)?(?:[A-Z]{2}\\s*(?:=|≈|is|equals)\\s*)?${valueSource}\\b`,
    'i',
  );
  return direct.test(String(text || ''));
}

function tutorTeachesListedSideValueMisconception(text, cart, locale = DEFAULT_LOCALE) {
  const neutralMcListing = isNeutralMcOptionListing(text);
  if (neutralMcListing) return null;
  const conceptIds = cart?.concept_order || Object.keys(cart?.concepts || {});
  for (const conceptId of conceptIds) {
    const concept = cart?.concepts?.[conceptId];
    if (!concept?.misconceptions) continue;
    for (const [wrongKey] of Object.entries(concept.misconceptions)) {
      if (!sideValueMisconceptionSpec(wrongKey)) continue;
      if (sideValueMisconceptionMatch(text, wrongKey) && !negatesClaim(text, wrongKey)) {
        return { code: 'tutor_teaches_side_value_misconception', key: wrongKey, concept_id: conceptId };
      }
    }
  }
  return null;
}

export function tutorTeachesVolumeConfusion(text, cart) {
  const raw = String(text || '').replace(/\*/g, '');
  if (!isVolumeConfusionMessage(raw)) return null;
  if (/\b(?:not|no|isn'?t|never|don'?t)\b[^.!?]{0,30}\b(?:volume|lwh|three|dimensions)\b/i.test(raw)) {
    return null;
  }
  const problem = JSON.stringify(cart?.problem_text || '') + JSON.stringify(cart?.concept_tag || '');
  const isSurfaceArea = /surface.?area|aire.?totale/i.test(problem);
  if (!isSurfaceArea && cart?.question_type !== 'geometry') return null;
  return { code: 'volume_as_surface_area', severity: 'critical' };
}

function conceptSourceTexts(cart, locale = DEFAULT_LOCALE) {
  const texts = [];
  for (const concept of Object.values(cart?.concepts || {})) {
    texts.push(
      pick(concept?.description, locale).value,
      pick(concept?.description, DEFAULT_LOCALE).value,
      pick(concept?.formula_explanation, locale).value,
      pick(concept?.formula_explanation, DEFAULT_LOCALE).value,
      pick(concept?.recovery_scaffold, locale).value,
      pick(concept?.recovery_scaffold, DEFAULT_LOCALE).value,
      concept?.numeric_validation?.feedback_if_wrong,
    );
  }
  return texts.filter(Boolean);
}

function tutorMentionsUnsupportedHypotenuse(text, cart, activeStepId, locale = DEFAULT_LOCALE) {
  const raw = String(text || '');
  if (!/\bhypotenuse\b/i.test(raw)) return null;
  if (/\b(?:not|no|isn'?t|never|don'?t)\b[^.!?]{0,40}\bhypotenuse\b/i.test(raw)) return null;
  const activeConcept = activeStepId ? cart?.concepts?.[activeStepId] : null;
  const source = [
    pick(cart?.problem_text, locale).value,
    pick(cart?.problem_text, DEFAULT_LOCALE).value,
    pick(cart?.diagram?.description, locale).value,
    pick(cart?.diagram?.description, DEFAULT_LOCALE).value,
    pick(cart?.strategy_overview, locale).value,
    pick(cart?.strategy_overview, DEFAULT_LOCALE).value,
    pick(activeConcept?.description, locale).value,
    pick(activeConcept?.description, DEFAULT_LOCALE).value,
    pick(activeConcept?.formula_explanation, locale).value,
    pick(activeConcept?.formula_explanation, DEFAULT_LOCALE).value,
    pick(activeConcept?.recovery_scaffold, locale).value,
    pick(activeConcept?.recovery_scaffold, DEFAULT_LOCALE).value,
    activeConcept?.numeric_validation?.feedback_if_wrong,
    ...conceptSourceTexts(cart, locale),
    cart?.concept_tag,
  ].join('\n');
  if (/\bhypotenuse\b|\bright\s*(?:triangle|angle)|90\s*°|90\s+degrees|pythagorean/i.test(source)) return null;
  return { code: 'unsupported_hypotenuse_claim' };
}

function sourceBackedHypotenuseSides(cart, locale = DEFAULT_LOCALE) {
  const source = conceptSourceTexts(cart, locale).join('\n');
  const sides = [];
  const patterns = [
    /\b([A-Z]{2})\b[^.!?]{0,60}\b(?:is|as|becomes?)\s+(?:the\s+)?hypotenuse\b/gi,
    /\bhypotenuse\b[^.!?]{0,60}\b(?:is|as|becomes?)?\s*\b([A-Z]{2})\b/gi,
  ];
  for (const pattern of patterns) {
    let match;
    while ((match = pattern.exec(source)) !== null) {
      if (/^[A-Z]{2}$/.test(match[1])) sides.push(match[1].toUpperCase());
    }
  }
  const rightTriangleRe = /\btriangle\s+([A-Z]{3})\b[\s\S]{0,240}?\b(?:right\s+angle\s+(?:is\s+)?(?:at|in)\s+([A-Z])|([A-Z])\s+is\s+a\s+right\s+angle|angle\s+droit\s+(?:est\s+)?(?:en|a)\s+([A-Z]))\b/gi;
  let match;
  while ((match = rightTriangleRe.exec(source)) !== null) {
    const side = oppositeSideForTriangleVertex(match[1], match[2] || match[3] || match[4]);
    if (side) sides.push(side);
  }
  return uniqueStrings(sides);
}

function hypotenuseLegClaimIsNegated(text, sideSource) {
  const raw = String(text || '').replace(/\*\*/g, '');
  return new RegExp(`\\b(?:not|no|never|don'?t|do\\s+not|shouldn'?t|cannot|can'?t)\\b[^.!?]{0,100}\\b${sideSource}\\b[^.!?]{0,100}\\b(?:base|height|leg|perpendicular)\\b`, 'i').test(raw)
    || new RegExp(`\\b${sideSource}\\b[^.!?]{0,80}\\b(?:not|isn'?t|wrong|incorrect)\\b[^.!?]{0,80}\\b(?:base|height|leg|perpendicular)\\b`, 'i').test(raw);
}

function tutorTreatsHypotenuseAsAreaLeg(text, cart, locale = DEFAULT_LOCALE) {
  const raw = String(text || '').replace(/\*\*/g, '');
  if (!/\b(?:area|base|height|leg|perpendicular|right\s+triangle)\b/i.test(raw)) return null;
  for (const side of sourceBackedHypotenuseSides(cart, locale)) {
    const sideSource = sideRegexSource(side);
    if (!sideSource || hypotenuseLegClaimIsNegated(raw, sideSource)) continue;
    const sideAsLeg = new RegExp(`\\b${sideSource}\\b[^.!?]{0,80}\\b(?:as|is|be|being|the)\\b[^.!?]{0,40}\\b(?:base|height|leg)\\b`, 'i');
    const legIsSide = new RegExp(`\\b(?:base|height|leg)\\b[^.!?]{0,40}\\b(?:as|is|be|being|the|would\\s+be|should\\s+be|is\\s+indeed)?\\s*(?:\\(\\s*)?${sideSource}\\b`, 'i');
    if (sideAsLeg.test(raw) || legIsSide.test(raw)) {
      return { code: 'hypotenuse_as_area_leg', side };
    }
  }
  return null;
}

function tutorUsesInvalidGeometryObjectType(text) {
  const raw = String(text || '').replace(/\*\*/g, '');
  if (/\b(?:area\s+of\s+(?:the\s+)?(?:hypotenuse|side|segment)|(?:hypotenuse|side|segment)(?:'s|’s)\s+area)\b/i.test(raw)) {
    return { code: 'geometry_segment_as_area' };
  }
  if (/(?:\b(?:point|vertex)\s+[A-Z]{2,3}\b|\b[A-Z]{2,3}\s+(?:point|vertex)\b)/.test(raw)) {
    return { code: 'geometry_segment_as_point' };
  }
  return null;
}

const TUTOR_AFFIRMATION_RE = new RegExp(
  `${POSITIVE_ACKNOWLEDGEMENT_RE.source}|\\b(?:indeed|you(?:'ve| have)?\\s+(?:correctly\\s+)?(?:got|found|computed|calculated|recalculated|verified|confirmed|identified|set\\s+up|written|used)|very\\s+close)\\b`,
  'i',
);

function tutorPraisesWrongActiveNumericAttempt(text, cart, activeStepId, studentMessage, locale) {
  const concept = cart?.concepts?.[activeStepId];
  if (!concept || !findNumericMismatchFeedback(concept, studentMessage, locale, { cart, targetId: activeStepId })) {
    return null;
  }
  const raw = String(text || '');
  const praisesAttempt = TUTOR_AFFIRMATION_RE.test(raw)
    || /\b(?:on the right track|good start|nice start|almost there)\b/i.test(raw);
  if (praisesAttempt) {
    return { code: 'wrong_numeric_attempt_praise', concept_id: activeStepId };
  }
  return null;
}

function tutorInventsContiguousNumericRange(text, cart, locale) {
  const source = pick(cart?.problem_text, locale).value || pick(cart?.problem_text, DEFAULT_LOCALE).value || '';
  const sourceIntegers = new Set(extractNumericValues(source).filter(Number.isInteger));
  const raw = String(text || '');
  const pattern = /\bnumbers?\s+from\s+(\d+)\s+(?:to|through)\s+(\d+)(?:\s*,?\s*inclusive)?\b/gi;
  for (const match of raw.matchAll(pattern)) {
    const first = Number(match[1]);
    const last = Number(match[2]);
    if (!Number.isInteger(first) || !Number.isInteger(last) || last <= first || last - first > 100) continue;
    for (let value = first; value <= last; value += 1) {
      if (!sourceIntegers.has(value)) {
        return { code: 'unsupported_contiguous_numeric_range', missing_value: value };
      }
    }
  }
  return null;
}

const INVERSE_SINE_RATIO_RE = /\b(?:sin\s*[\^⁻−]?\s*[-−]?1|arcsin|arc\s*sin|inverse\s+sine)\s*[\(\[]?\s*([+-]?(?:\d+[.,]\d+|\d+|\.\d+))\s*°?\s*[\)\]]?/gi;

const DEGREE_VALUE_RE = /\b([+-]?(?:\d{1,3}(?:[.,]\d+)?))\s*°|\b([+-]?(?:\d{1,3}(?:[.,]\d+)?))\s+degrees?\b/gi;
const OPTION_AFFIRMATION_PATTERNS = [
  /\b(?:correct|right)\s+(?:answer|option|choice)?\s*(?:is|:)?\s*([A-D])\b/gi,
  /\b(?:answer|option|choice)\s*([A-D])\s*(?:is|:)?\s*(?:correct|right)\b/gi,
  /\b(?:matches|match|fits|corresponds\s+to|equivalent\s+to|same\s+as)\s+(?:the\s+)?(?:answer|option|choice)?\s*([A-D])\b/gi,
  /\b(?:answer|option|choice)\s*([A-D])\b[^.!?]{0,60}\b(?:matches|fits|equivalent|valid)\b/gi,
  /\b(?:indeed|yes|yep)\b[^.!?]{0,40}\b(?:answer|option|choice)\s*([A-D])\b/gi,
  /\b(?:it'?s|it\s+is)\s+(?:answer|option|choice)?\s*([A-D])\b/gi,
];

function parseLocalizedFloat(raw) {
  const normalized = String(raw || '').replace(',', '.');
  const value = Number(normalized);
  return Number.isFinite(value) ? value : null;
}

function conceptIsLit(session, conceptId) {
  return session?.conceptStates?.[conceptId] === 'LIT';
}

function conceptIsBlockedOrUnlit(session, conceptId) {
  const state = session?.conceptStates?.[conceptId];
  return state === 'BLOCKED' || state === 'UNLIT';
}

function sessionHasUnlitConcept(session) {
  const states = Object.values(session?.conceptStates || {});
  if (states.length > 0) return states.some((state) => state !== 'LIT');
  const lit = Number(session?.litCount);
  const total = Number(session?.totalConcepts);
  return Number.isFinite(lit) && Number.isFinite(total) && lit < total;
}

const PREMASTERY_COMPLETION_CLAIM_RE = [
  /\bcompleted the (?:comparison|problem|question|task)\b/i,
  /\bwe(?:'ve| have)\s+(?:compared|finished|completed)\b[^.!?]{0,100}\b(?:move on|another|new|next problem|questions?)\b/i,
  /\b(?:would you like|want)\s+to\s+move\s+on\b/i,
  /\bmove on to (?:another|the next|a new)\b/i,
  /\bstart fresh\b/i,
  /\b(?:new|next) problem\b/i,
  /\bhere'?s your next problem\b/i,
];

function negatesPremasteryCompletion(text) {
  return /\b(?:not|no|don'?t|do not|isn'?t|aren'?t)\b[^.!?]{0,60}\b(?:done|complete|completed|finished|move on|new problem|next problem|start fresh)\b/i
    .test(String(text || ''));
}

function tutorPrematurelyMovesOn(text, session) {
  if (!sessionHasUnlitConcept(session)) return null;
  const raw = String(text || '');
  if (negatesPremasteryCompletion(raw)) return null;
  if (!PREMASTERY_COMPLETION_CLAIM_RE.some((pattern) => pattern.test(raw))) return null;
  return { code: 'premature_completion_boundary' };
}

function answerConceptEntry(cart) {
  for (const [conceptId, node] of Object.entries(cart?.concepts || {})) {
    if (/answer|choice|option/i.test(conceptId) && node?.validation_pattern) {
      return [conceptId, node];
    }
  }
  return null;
}

function correctMcLetters(cart, locale = DEFAULT_LOCALE) {
  const entry = answerConceptEntry(cart);
  if (!entry) return [];
  const [, node] = entry;
  const letters = new Set();
  const pattern = String(node.validation_pattern || '');
  const classMatch = pattern.match(/\[([A-D])([a-d])\]/);
  if (classMatch) letters.add(classMatch[1].toUpperCase());
  for (const kw of [
    ...pickArray(node.evidence_keywords, locale).value,
    ...pickArray(node.evidence_keywords, 'en').value,
  ]) {
    const text = String(kw || '');
    const match = text.match(/\b(?:answer|option|choice)\s+(?:is\s+)?([A-D])\b/i)
      || text.match(/\b([A-D])\s+(?:is|fits|matches)\b/i);
    if (match) letters.add(match[1].toUpperCase());
  }
  return [...letters];
}

function optionNegatedNear(text, index) {
  const raw = String(text || '');
  const before = raw.slice(Math.max(0, index - 50), index).toLowerCase();
  const after = raw.slice(index, Math.min(raw.length, index + 80)).toLowerCase();
  return /\b(?:not|no|isn'?t|doesn'?t|wrong|incorrect|mistake|error|inverts|inverse|changes?)\b/.test(before)
    || /\b(?:not|no|isn'?t|doesn'?t|wrong|incorrect|mistake|error|inverts|inverse|changes?)\b/.test(after);
}

function affirmedMcOptionLetters(text) {
  const raw = String(text || '');
  const letters = [];
  for (const pattern of OPTION_AFFIRMATION_PATTERNS) {
    const re = new RegExp(pattern.source, 'gi');
    let match;
    while ((match = re.exec(raw)) !== null) {
      const letter = String(match[1] || '').toUpperCase();
      if (!/[A-D]/.test(letter)) continue;
      if (optionNegatedNear(raw, match.index)) continue;
      letters.push({ letter, index: match.index });
    }
  }
  return letters;
}

function isNeutralMcOptionListing(text) {
  const raw = String(text || '');
  const listsAllOptions = ['A', 'B', 'C', 'D'].every((letter) => (
    new RegExp(`\\b${letter}\\s*[).:]`, 'i').test(raw)
  ));
  if (!listsAllOptions) return false;
  if (affirmedMcOptionLetters(raw).length > 0) return false;
  return /\b(?:which|compare|match|matches|choose|select)\b/i.test(raw);
}

function tutorPromptsAnswerChoicesPrematurely(text, cart, activeStepId, session) {
  const entry = answerConceptEntry(cart);
  if (!entry) return null;
  const [answerId] = entry;
  if (activeStepId === answerId || conceptIsLit(session, answerId)) return null;
  const raw = String(text || '');
  if (/tests?_?options|checks?_?options|option_?testing/i.test(String(activeStepId || ''))) return null;
  const questionClauses = raw.match(/[^.!?。！？]*[?？]/g) || [];
  const asksChoiceTask = questionClauses.some((clause) => (
    /\b(?:answer choices?|options?|choices?)\b/i.test(clause)
    && /\b(?:which|compare|match|matches|matching|choose|select|look at|equivalent)\b/i.test(clause)
  ));
  const asksWhichOne = /\bwhich\s+(?:answer|option|choice)\b/i.test(raw)
    || (
      /\bwhich\s+one\b/i.test(raw)
      && /\b(?:answer|option|choice|choices?|[A-D]\s*[).:])\b/i.test(raw)
    );
  if (!asksChoiceTask && !asksWhichOne) return null;
  return {
    code: 'premature_answer_choice_prompt',
    concept_id: answerId,
  };
}

function promptBoundaryTermsRegex(terms) {
  const sources = uniqueStrings(terms).map((term) => (
    `(?<![\\p{L}\\p{N}_])${escapeRegExp(term).replace(/\s+/g, '\\s+')}(?![\\p{L}\\p{N}_])`
  ));
  return sources.length > 0 ? new RegExp(`(?:${sources.join('|')})`, 'iu') : null;
}

function negatesPromptBoundary(text, termsRegex) {
  const raw = String(text || '');
  const source = termsRegex.source;
  return new RegExp(`\\b(?:not|don'?t|do\\s+not|before|instead\\s+of|rather\\s+than)\\b[^.!?]{0,90}${source}`, 'iu').test(raw)
    || new RegExp(`${source}[^.!?]{0,90}\\b(?:later|after|not\\s+yet|not\\s+now)\\b`, 'iu').test(raw);
}

function promptBoundaryScanSegments(text, activeStepId, locale) {
  const activeLabel = humanizeConceptId(activeStepId, locale);
  const labelRegex = activeLabel
    ? new RegExp(escapeRegExp(activeLabel).replace(/\s+/g, '\\s+'), 'giu')
    : null;
  return (String(text || '').match(/[^.!?。！？]+[.!?。！？]?/gu) || [])
    .map(segment => (labelRegex ? segment.replace(labelRegex, ' ') : segment))
    .map(segment => segment.trim())
    .filter(Boolean);
}

function tutorViolatesPromptBoundary(text, cart, activeStepId, session, locale = DEFAULT_LOCALE, enforceRequiredTerms = true) {
  if (!activeStepId || conceptIsLit(session, activeStepId)) return null;
  const boundary = cart?.concepts?.[activeStepId]?.prompt_boundary;
  const termsRegex = promptBoundaryTermsRegex(pickArray(boundary?.blocked_terms, locale).value);
  const raw = String(text || '');
  if (termsRegex) {
    const violatingSegment = promptBoundaryScanSegments(raw, activeStepId, locale).find((segment) => {
      if (negatesPromptBoundary(segment, termsRegex)) return false;
      const mentionsBlockedTerm = termsRegex.test(segment);
      const promptsBlockedTerm = /[?？]/.test(segment)
        || /\b(?:find|calculate|compute|work\s+out|determine|identify|area|next|relationship|start|focus|missing)\b/i.test(segment);
      return mentionsBlockedTerm && promptsBlockedTerm;
    });
    if (violatingSegment) {
      return { code: 'premature_downstream_prompt', concept_id: activeStepId };
    }
  }

  const requiredGroups = pickArray(boundary?.required_term_groups, locale).value || [];
  if (enforceRequiredTerms && /[?？]/.test(raw) && requiredGroups.length > 0) {
    const missingGroup = requiredGroups.findIndex(group => {
      const groupRegex = promptBoundaryTermsRegex(group);
      return groupRegex && !groupRegex.test(raw);
    });
    if (missingGroup >= 0) {
      return { code: 'unfocused_active_step_prompt', concept_id: activeStepId, missing_group: missingGroup };
    }
  }
  return null;
}

function tutorRepeatsAfterStudentComplaint(text, cart, activeStepId, session, studentMessage, locale) {
  const complaint = locale === 'fr'
    ? /\b(?:déjà demandé|tu répètes|même question|encore la même|continue de demander)\b/i
    : /\b(?:already asked|you repeated|same question|asked that already|keep asking|repeating yourself)\b/i;
  if (!complaint.test(String(studentMessage || ''))) return null;
  const currentQuestions = String(text || '').match(/[^.!?。！？]*[?？]/gu) || [];
  if (!currentQuestions.length) return null;
  const changesRepresentation = /\b(?:first|second|third|one\s+(?:group|chunk|piece)|pair|table|diagram|list\s+separately|smaller\s+calculation|premier|deuxième|troisième|groupe|tableau|schéma|petit\s+calcul)\b/i.test(text)
    || /\d\s*[+−\-×*÷/]\s*\d/.test(text);
  if (changesRepresentation) return null;

  const requiredGroups = pickArray(cart?.concepts?.[activeStepId]?.prompt_boundary?.required_term_groups, locale).value || [];
  const coversGroups = (question) => requiredGroups.length > 0 && requiredGroups.every(group => {
    const regex = promptBoundaryTermsRegex(group);
    return regex?.test(question);
  });
  const priorQuestions = (session?.history || [])
    .filter(entry => entry?.role === 'assistant')
    .flatMap(entry => String(entry.content || '').match(/[^.!?。！？]*[?？]/gu) || []);
  if (currentQuestions.some(coversGroups) && priorQuestions.some(coversGroups)) {
    return { code: 'repeated_ineffective_tutor_request', concept_id: activeStepId };
  }
  return null;
}

function tutorPromptsCancellationBeforeFactoring(text, activeStepId, session) {
  if (!/^factors?/i.test(String(activeStepId || ''))) return null;
  if (session && !conceptIsBlockedOrUnlit(session, activeStepId)) return null;
  const raw = String(text || '');
  const asksCancellation = /\b(?:cancel(?:s|ed|led|ing|ling)?|common\s+factors?|left\s+after\s+cancel|what(?:'s| is)\s+left)\b/i.test(raw);
  if (!asksCancellation) return null;
  return {
    code: 'premature_cancellation_prompt',
    concept_id: activeStepId,
  };
}

function tutorPromptsPartialCancellationStep(text, activeStepId, session) {
  if (!/^cancels?/i.test(String(activeStepId || ''))) return null;
  if (session && !conceptIsBlockedOrUnlit(session, activeStepId)) return null;
  const raw = String(text || '');
  if (!/\?/.test(raw)) return null;
  const asksCancel = /\b(?:cancel(?:s|ed|led|ing|ling)?|common\s+factors?|matching\s+binomials?)\b/i.test(raw);
  const asksRemaining = /\b(?:remain(?:s|ing)?|what(?:'s| is)\s+left|left\s+after|remaining\s+fraction|simplified\s+expression)\b/i.test(raw);
  const yesNoPrompt = /^\s*(?:do|does|did|is|are|can|could|have|has)\b/i.test(raw);
  const refactorPrompt = /\bfactor(?:ization|ed|ing)?\b/i.test(raw) && !asksCancel;
  if (refactorPrompt || yesNoPrompt || (asksCancel && !asksRemaining) || (asksRemaining && !asksCancel)) {
    return {
      code: 'partial_cancellation_prompt',
      concept_id: activeStepId,
    };
  }
  return null;
}

function tutorPromptsDownstreamRationalStep(text, cart, activeStepId, session) {
  const concept = cart?.concepts?.[activeStepId];
  if (concept?.rational_form_validation?.type !== 'factored_fraction') return null;
  if (session && !conceptIsBlockedOrUnlit(session, activeStepId)) return null;
  const raw = String(text || '');
  const promptsNextOperation = /\?|\b(?:now|next|let'?s|then)\b/i.test(raw);
  if (!promptsNextOperation) return null;
  const downstreamOperation = /\bA\s*(?:×|x|\*)\s*B\b|\bproduct\b|\bmultiply(?:ing)?\b|\bsolve(?:s|d|ing)?\b|\bequation\b|\banswer choices?\b|\boptions?\b/i.test(raw);
  if (!downstreamOperation) return null;
  return {
    code: 'premature_downstream_rational_prompt',
    concept_id: activeStepId,
  };
}

function tutorPromptsPartialRationalSimplification(text, cart, activeStepId, session) {
  const concept = cart?.concepts?.[activeStepId];
  if (concept?.rational_form_validation?.type !== 'factored_fraction') return null;
  if (session && !conceptIsBlockedOrUnlit(session, activeStepId)) return null;
  const raw = String(text || '');
  if (!/\?/.test(raw)) return null;
  const asksCancellationOnly = /\b(?:cancel(?:s|ed|led|ing|ling)?\s+(?:out\s+)?(?:another\s+)?(?:common\s+)?factor|common\s+factors?|simplif(?:y|ies|ied|ication)\b[^.?]{0,80}\bcancell?ation)\b/i.test(raw);
  if (!asksCancellationOnly) return null;
  const asksCompleteFraction = /\b(?:factored\s+fraction|fully\s+factored|complete\s+(?:factored\s+)?fraction|one\s+simplified\s+factored\s+fraction|remaining\s+numerator\s+fully\s+factored)\b/i.test(raw);
  if (asksCompleteFraction) return null;
  return {
    code: 'partial_rational_simplification_prompt',
    concept_id: activeStepId,
  };
}

function tutorPromptsDownstreamSimplificationStep(text, activeStepId, session) {
  const id = String(activeStepId || '').toLowerCase();
  if (!/^simplif/.test(id)) return null;
  if (session && !conceptIsBlockedOrUnlit(session, activeStepId)) return null;
  const raw = String(text || '');
  const promptsNextOperation = /\?|\b(?:now|next|let'?s|then)\b/i.test(raw);
  if (!promptsNextOperation) return null;
  const asksGlobalNext = /\bA\s*(?:×|x|\*)\s*B\b|\bproduct\b|\bmultiply(?:ing)?\b|\bsolve(?:s|d|ing)?\b|\bequation\b|\banswer choices?\b|\boptions?\b/i.test(raw);
  const asksNextPart = /(?:^|[^A-Z])B(?:[^A-Z]|$)|\bB'?s\b|\bdenominator in B\b|\bnumerator in B\b/i.test(raw)
    && /simplifies?_?a\b|simplifies a\b/i.test(id);
  if (!asksGlobalNext && !asksNextPart) return null;
  return {
    code: 'premature_downstream_simplification_prompt',
    concept_id: activeStepId,
  };
}

function tutorPromptsSolveMicroStep(text, activeStepId, session) {
  if (!/^solves?/i.test(String(activeStepId || ''))) return null;
  if (session && !conceptIsBlockedOrUnlit(session, activeStepId)) return null;
  const raw = String(text || '');
  if (!/\?/.test(raw)) return null;
  const asksFinalValue = /\b(?:value\s+of\s+x|x\s*=|solve\s+for\s+x|final\s+value|give\s+(?:the\s+)?value)\b/i.test(raw);
  if (asksFinalValue) return null;
  const asksMicroStep = /\b(?:what\s+(?:operation|equation|result)|resulting\s+equation|multiply\s+both\s+sides|add\s+\**x\**|add\s+\**20\**|divide\s+both\s+sides|clear\s+the\s+fraction|distribute)\b/i.test(raw);
  if (!asksMicroStep) return null;
  return {
    code: 'solve_microstep_prompt',
    concept_id: activeStepId,
  };
}

function tutorPromptsFactorSubpart(text, activeStepId, session) {
  if (!/^factors?/i.test(String(activeStepId || ''))) return null;
  if (session && !conceptIsBlockedOrUnlit(session, activeStepId)) return null;
  const raw = String(text || '');
  const asksSubpart = /\b(?:values?\s+of\s+\**a\**\s+and\s+\**b\**|what\s+are\s+\**a\**\s+and\s+\**b\**|two\s+numbers\s+(?:that\s+)?multiply|numbers?\s+that\s+multiply|what\s+are\s+(?:those|the)\s+two\s+numbers|find\s+two\s+numbers|common\s+term|factor\s+out)\b/i.test(raw);
  if (!asksSubpart) return null;
  return {
    code: 'factor_subpart_prompt',
    concept_id: activeStepId,
  };
}

function tutorPromptsCosineLawSubpart(text, activeStepId, session) {
  if (!/writes?_?cosine_?law|cosine_?law|substitutes?_?values/i.test(String(activeStepId || ''))) return null;
  if (session && !conceptIsBlockedOrUnlit(session, activeStepId)) return null;
  const raw = String(text || '').replace(/\*/g, '');
  if (!/\?/.test(raw)) return null;
  const bcPair = String.raw`b(?:\s*\([^)]*\))?\s*(?:and|\/|,)\s*c`;
  const asksBcOnly = new RegExp(
    String.raw`\b(?:what|which)\b[^?]{0,120}\b(?:values?\s+(?:of\s+|for\s+)?(?:sides?\s+)?${bcPair}|sides?\s+${bcPair}|${bcPair}\s+(?:are|should|would)|which\s+two\s+sides[^?]{0,80}${bcPair}|assigned\s+to\s+b[^?]{0,60}(?:assigned\s+)?(?:to\s+)?c|remaining\s+sides?\s+should\s+be\s+(?:\**)?b|side\s+should\s+be\s+(?:\**)?b)\b`,
    'i',
  ).test(raw) || new RegExp(String.raw`\bwhich\s+two\s+sides\b[^?]{0,120}${bcPair}\b`, 'i').test(raw);
  if (!asksBcOnly) return null;
  const asksFullEquation = /\b(?:full|complete|equation|substitut|plug|write)\b[^?]{0,120}\b(?:cosine|a²|a\^2|2bc|cos)\b/i.test(raw);
  if (asksFullEquation) return null;
  return {
    code: 'cosine_law_subpart_prompt',
    concept_id: activeStepId,
  };
}

function tutorPromptsCosineLawFormulaChoice(text, activeStepId, session) {
  if (!/writes?_?cosine_?law|cosine_?law/i.test(String(activeStepId || ''))) return null;
  if (session && !conceptIsBlockedOrUnlit(session, activeStepId)) return null;
  const raw = String(text || '');
  if (!/\?/.test(raw)) return null;
  const asksChoice = /\b(?:which|what)\s+form\b[^?]{0,160}\b(?:minus|−|-)\b[^?]{0,80}\b(?:plus|\+)\b/i.test(raw)
    || /\b(?:minus|−|-)\s+or\s+(?:plus|\+)\b/i.test(raw)
    || /\b(?:plus|\+)\s+or\s+(?:minus|−|-)\b/i.test(raw)
    || /(?:[-−]\s*2bc[^?]{0,100}\bor\b[^?]{0,100}\+\s*2bc|\+\s*2bc[^?]{0,100}\bor\b[^?]{0,100}[-−]\s*2bc)/i.test(raw);
  if (!asksChoice) return null;
  return {
    code: 'cosine_law_formula_choice_prompt',
    concept_id: activeStepId,
  };
}

function tutorPromptsCompletedCosineSetup(text, activeStepId, session) {
  if (!/^isolates?_?cos/i.test(String(activeStepId || ''))) return null;
  if (session && !conceptIsBlockedOrUnlit(session, activeStepId)) return null;
  const raw = String(text || '');
  if (!/\?/.test(raw)) return null;
  const asksCompletedSetup = /\b(?:which|what)\b[^?]{0,120}\b(?:side\s+length[^?]{0,80}(?:a\s*(?:²|\^2)|a-squared)|value\s+of\s+a\s*(?:²|\^2)|values?\s+of\s+a\s*(?:²|\^2)[^?]{0,80}b\s*(?:²|\^2)[^?]{0,80}c\s*(?:²|\^2)|values?\s+of\s+b[^?]{0,60}\bc|sides?\s+b[^?]{0,60}\bc)/i.test(raw);
  if (!asksCompletedSetup) return null;
  return {
    code: 'completed_cosine_setup_prompt',
    concept_id: activeStepId,
  };
}

function tutorPromptsCosineIsolationMicroStep(text, activeStepId, session) {
  if (!/^isolates?_?cos/i.test(String(activeStepId || ''))) return null;
  if (session && !conceptIsBlockedOrUnlit(session, activeStepId)) return null;
  const raw = String(text || '');
  if (!/\?/.test(raw)) return null;
  const asksMicroStep = /\b(?:what\s+(?:operation|result)|what\s+is\s+\d+\s*(?:-|−)\s*\d+|result\s+of\s+multipl(?:ying|ication)|multiplying\s+\d+\s+(?:and|by)\s+\d+|subtract\s+274|divide\s+by\s+-?210|constant\s+terms?|get\s+all\s+the\s+constant)\b/i.test(raw);
  if (!asksMicroStep) {
    const asksForCosValue = /\b(?:isolate|solve\s+for|value\s+of|find)\b[^?]{0,100}\bcos\s*\(?\s*a\s*\)?\b/i.test(raw);
    if (asksForCosValue) return null;
    return null;
  }
  return {
    code: 'cosine_isolation_microstep_prompt',
    concept_id: activeStepId,
  };
}

function tutorPromptsInverseCosineMicroStep(text, activeStepId, session) {
  if (!/appl(?:y|ies)_?inverse_?cos|inverse_?cos/i.test(String(activeStepId || ''))) return null;
  if (session && !conceptIsBlockedOrUnlit(session, activeStepId)) return null;
  const raw = String(text || '');
  if (!/\?/.test(raw)) return null;
  const asksInverseAngle = /\b(?:inverse\s+cosine|cos\s*(?:\^-?1|⁻¹)|arccos)\b[^?]{0,120}\b(?:angle|a|bac|degrees?)\b/i.test(raw)
    || /\b(?:angle|a|bac)\b[^?]{0,120}\b(?:inverse\s+cosine|cos\s*(?:\^-?1|⁻¹)|arccos)\b/i.test(raw);
  if (asksInverseAngle) return null;
  const asksNumericSubpart = /\b(?:simplif(?:y|ied|ies)\s+(?:the\s+)?fraction|what\s+is\s+193\s*(?:\/|divided\s+by)\s*210|193\s+divided\s+by\s+210|decimal\s+(?:value|form)|round\s+0\.919)\b/i.test(raw);
  if (!asksNumericSubpart) return null;
  return {
    code: 'inverse_cosine_microstep_prompt',
    concept_id: activeStepId,
  };
}

function tutorPromptsUnfocusedFactorStep(text, activeStepId, session) {
  if (!/^factors?/i.test(String(activeStepId || ''))) return null;
  if (session && !conceptIsBlockedOrUnlit(session, activeStepId)) return null;
  const raw = String(text || '');
  if (!/\?/.test(raw)) return null;
  const asksCompleteFactorization = /\b(?:complete(?:ly)?\s+factor|complete\s+factored\s+form|factored\s+form|factorization|factor\s+(?:this|the|it|that)\s+expression|factor\s+.+\s+completely|write\s+.+\s+factors?|product\s+of\s+two\s+binomials|factoris(?:er|e|ée|ation)\s+(?:compl[èe]tement|compl[èe]te?)|forme\s+factoris[ée]e?\s+compl[èe]te?|produit\s+de\s+(?:deux\s+)?bin[oô]mes)\b/i.test(raw);
  if (asksCompleteFactorization) return null;
  return {
    code: 'unfocused_factor_prompt',
    concept_id: activeStepId,
  };
}

function tutorRevealsBlockedConceptEvidence(
  text,
  cart,
  activeStepId,
  session,
  studentMessage,
  locale = DEFAULT_LOCALE,
) {
  if (!activeStepId || isAnswerConceptId(activeStepId)) return null;
  const concept = cart?.concepts?.[activeStepId];
  if (!concept) return null;
  if (session && !conceptIsBlockedOrUnlit(session, activeStepId)) return null;
  if (!conceptHasEvidence(concept, text, locale, { cart, conceptId: activeStepId })) return null;
  const correctsNumericAttempt = Boolean(findNumericMismatchFeedback(
    concept,
    latestStudentMessage(session, studentMessage),
    locale,
    { cart, targetId: activeStepId },
  ));
  const statesNumericResult = tutorStatesActiveNumericResult(text, concept, locale)
    && !correctsNumericAttempt;
  if (
    !/^factors?/i.test(String(activeStepId || ''))
    && !tutorAffirmsPhrase(text)
    && !statesNumericResult
  ) return null;
  return {
    code: 'blocked_active_step_answer_reveal',
    concept_id: activeStepId,
  };
}

function tutorRevealsFutureConceptEvidence(text, cart, activeStepId, session, locale = DEFAULT_LOCALE) {
  const order = Array.isArray(cart?.concept_order) ? cart.concept_order : [];
  const activeIndex = order.indexOf(activeStepId);
  if (activeIndex < 0 || !tutorAffirmsPhrase(text)) return null;
  for (const conceptId of order.slice(activeIndex + 1)) {
    if (session && !conceptIsBlockedOrUnlit(session, conceptId)) continue;
    const concept = cart?.concepts?.[conceptId];
    if (!conceptHasEvidence(concept, text, locale, { cart, conceptId })) continue;
    return {
      code: 'blocked_future_step_answer_reveal',
      concept_id: conceptId,
    };
  }
  return null;
}

function tutorAffirmsWrongOrPrematureMcOption(text, cart, activeStepId, session, locale = DEFAULT_LOCALE) {
  const entry = answerConceptEntry(cart);
  const correct = correctMcLetters(cart, locale);
  if (!entry || correct.length !== 1) return null;
  const [answerId] = entry;
  const affirmed = affirmedMcOptionLetters(text);
  if (!affirmed.length) return null;

  for (const item of affirmed) {
    if (item.letter !== correct[0]) {
      return {
        code: 'wrong_mc_option_affirmation',
        affirmed: item.letter,
        expected: correct[0],
        concept_id: answerId,
      };
    }
  }

  const answerActive = activeStepId === answerId;
  const answerLit = conceptIsLit(session, answerId);
  if (!answerActive && !answerLit) {
    return {
      code: 'premature_mc_option_affirmation',
      affirmed: correct[0],
      concept_id: answerId,
    };
  }
  return null;
}

function numericContextKeywords(node, locale = DEFAULT_LOCALE) {
  const keywords = Array.from(new Set([
    ...pickArray(node?.evidence_keywords, locale).value,
    ...pickArray(node?.evidence_keywords, 'en').value,
    ...pickArray(node?.numeric_validation?.required_keywords, locale).value,
    ...pickArray(node?.numeric_validation?.required_keywords, 'en').value,
  ]));
  return keywords.filter((kw) => /\d|sin|cos|tan|BC|AB|BD|angle/i.test(String(kw)));
}

function tutorAffirmsPhrase(text) {
  return TUTOR_AFFIRMATION_RE.test(String(text || ''));
}

function tutorStatesActiveNumericResult(text, concept, locale = DEFAULT_LOCALE) {
  const spec = concept?.numeric_validation;
  const expected = Number(spec?.expected);
  const tolerance = Number(spec?.tolerance ?? 0.01);
  if (!Number.isFinite(expected) || !Number.isFinite(tolerance)) return false;
  const raw = String(text || '');
  const concludedSegments = raw.match(/\b(?:donc|so|therefore|thus|hence)\b[^.!?\n]{0,180}/gi) || [];
  if (concludedSegments.some((segment) => numericValueMatch(segment, expected, tolerance))) {
    return true;
  }
  const directEvidence = uniqueStrings([
    ...pickArray(concept?.evidence_keywords, locale).value,
    ...pickArray(concept?.evidence_keywords, DEFAULT_LOCALE).value,
  ]).filter((phrase) => numericValueMatch(phrase, expected, tolerance)
    && /(?:=|≈|→)|\b(?:is|est|equals?|vaut|donne)\b/i.test(phrase));
  return directEvidence.some((phrase) => {
    const regex = leakagePhraseRegExp(phrase, 'gi');
    if (!regex) return false;
    for (const match of raw.matchAll(regex)) {
      const before = raw.slice(0, match.index);
      if (/(?:^|[\n.!?])\s*$/.test(before)) return true;
      if (/\b(?:donc|so|therefore|thus|hence|we\s+(?:get|find)|on\s+(?:obtient|trouve))\s*[,;:]?\s*$/i.test(before)) {
        return true;
      }
    }
    return false;
  });
}

function latestStudentMessage(session, studentMessage) {
  if (studentMessage) return String(studentMessage);
  const history = Array.isArray(session?.history) ? session.history : [];
  for (let index = history.length - 1; index >= 0; index -= 1) {
    if (history[index]?.role === 'user') return String(history[index]?.content || '');
  }
  return '';
}

function tutorReplyCorrectsMisconception(text) {
  return /\b(?:careful|not\s+quite|not\s+exactly|actually|instead|recheck|check|wrong|incorrect|mixed\s+up|doesn'?t|isn'?t|rather\s+than)\b/i
    .test(String(text || ''));
}

function tutorAffirmsRecentStudentMisconception(reply, cart, activeStepId, session, studentMessage, locale = DEFAULT_LOCALE) {
  if (!tutorAffirmsPhrase(reply)) return null;
  if (tutorReplyCorrectsMisconception(reply)) return null;
  const recentStudent = latestStudentMessage(session, studentMessage);
  if (!recentStudent) return null;
  const conceptIds = Array.from(new Set([
    activeStepId,
    ...(cart?.concept_order || Object.keys(cart?.concepts || {})),
  ].filter(Boolean)));
  const listed = conceptIds
    .map(conceptId => tutorTeachesListedMisconception(recentStudent, cart, conceptId, locale))
    .find(Boolean);
  if (!listed) return null;
  return {
    code: 'affirmed_student_misconception',
    misconception_code: listed.code,
    key: listed.key,
    concept_id: listed.concept_id,
  };
}

function tutorAffirmsUnlitNumericResult(text, cart, session, locale = DEFAULT_LOCALE) {
  if (!cart?.concepts || !session?.conceptStates) return null;
  const raw = String(text || '');
  if (!tutorAffirmsPhrase(raw)) return null;

  for (const [conceptId, node] of Object.entries(cart.concepts)) {
    if (conceptIsLit(session, conceptId)) continue;
    const spec = node?.numeric_validation;
    const expected = Number(spec?.expected);
    const tolerance = Number(spec?.tolerance ?? 0.01);
    if (!Number.isFinite(expected) || !Number.isFinite(tolerance)) continue;

    if (!numericValueMatch(raw, expected, tolerance)) continue;

    const contextKeywords = numericContextKeywords(node, locale);
    if (contextKeywords.length > 0 && !contextKeywords.some((kw) => keywordMatch(raw, kw))) {
      continue;
    }

    return {
      code: 'premature_numeric_affirmation',
      concept_id: conceptId,
      expected,
    };
  }
  return null;
}

function extractAffirmedResultValues(text) {
  const raw = String(text || '');
  const values = [];
  const affirmedCalculation = /\b(?:sum|total)\b[^.!?]{0,30}\bcorrect(?:ly)?\b[^.!?]{0,160}/gi;
  for (const match of raw.matchAll(affirmedCalculation)) {
    const numericValues = extractNumericValues(match[0]);
    if (numericValues.length > 0) {
      values.push({ value: numericValues[numericValues.length - 1], index: match.index });
    }
  }
  const patterns = [
    /\b(?:area|answer|result|value|total|sum)\b[^.!?]{0,60}\b(?:is|=|≈|about|approximately|around|as)\s*(?:indeed\s*)?(?:=|≈|about|approximately|around)?\s*([-+]?\d+(?:[.,]\d+)?)/gi,
    /\b(?:indeed\s+)?(?:gives?|equals?|comes\s+out\s+to|results?\s+in)\s*(?:about|approximately|around)?\s*([-+]?\d+(?:[.,]\d+)?)/gi,
  ];
  for (const pattern of patterns) {
    let match;
    while ((match = pattern.exec(raw)) !== null) {
      const value = parseLocalizedFloat(match[1]);
      if (value !== null) values.push({ value, index: match.index });
    }
  }
  return values;
}

function numericValueNegatedNear(text, index) {
  const raw = String(text || '');
  const before = raw.slice(Math.max(0, index - 70), index).toLowerCase();
  const after = raw.slice(index, Math.min(raw.length, index + 90)).toLowerCase();
  return /\b(?:not|no|isn'?t|wrong|incorrect|mistake|error|too\s+(?:large|small|high|low))\b/.test(before)
    || /\b(?:not|wrong|incorrect|mistake|error|too\s+(?:large|small|high|low))\b/.test(after);
}

function replyMentionsActiveNumericTarget(text, activeStepId) {
  const raw = String(text || '').toLowerCase();
  const areaTarget = String(activeStepId || '').toLowerCase().match(/area_([a-z0-9]+)/)?.[1];
  if (areaTarget) {
    return new RegExp(`\\b(?:area\\s+(?:of\\s+)?(?:triangle\\s+)?${areaTarget}|triangle\\s+${areaTarget}|${areaTarget})\\b`, 'i').test(raw);
  }
  const sumTarget = String(activeStepId || '').toLowerCase().match(/sum_group_([0-9]+)/)?.[1];
  if (sumTarget) {
    return new RegExp(`\\b(?:sum\\s+group\\s+${sumTarget}|group\\s+${sumTarget})\\b`, 'i').test(raw);
  }
  return true;
}

function tutorClaimsWrongNumericForActiveConcept(text, cart, activeStepId, session) {
  if (!activeStepId || !cart?.concepts?.[activeStepId]) return null;
  if (session && session.conceptStates?.[activeStepId] === 'LIT') return null;
  const raw = String(text || '');
  if (!replyMentionsActiveNumericTarget(raw, activeStepId)) return null;
  const spec = cart.concepts[activeStepId]?.numeric_validation;
  const expected = Number(spec?.expected);
  const tolerance = Number(spec?.tolerance ?? 0.01);
  if (!Number.isFinite(expected) || !Number.isFinite(tolerance)) return null;
  const wrongMargin = Math.max(tolerance * 1.5, 1);
  for (const { value, index } of extractAffirmedResultValues(raw)) {
    if (Math.abs(value - expected) <= tolerance) continue;
    if (Math.abs(value - expected) < wrongMargin) continue;
    if (numericValueNegatedNear(raw, index)) continue;
    return {
      code: 'wrong_numeric_affirmation',
      concept_id: activeStepId,
      expected,
      affirmed: value,
    };
  }
  return null;
}

function productFormulaSineAngles(concept) {
  return (concept?.proportion_validation?.factors || [])
    .map((factor) => String(factor || '').match(/\bsin\s*\(?\s*(\d+(?:[.,]\d+)?)\s*°?\)?/i)?.[1])
    .filter(Boolean)
    .map(parseLocalizedFloat)
    .filter((value) => value !== null);
}

function degreeNumberSource(degree) {
  const rounded = Math.round(Number(degree) * 1000) / 1000;
  return numberValueSource(String(rounded));
}

function productFormulaAngleClaimIsNegated(text, degreeSource) {
  const raw = String(text || '');
  return new RegExp(`\\b(?:not|no|isn'?t|never|don'?t|do\\s+not)\\b[^.!?]{0,60}\\b${degreeSource}\\s*(?:°|degrees)?`, 'i').test(raw)
    || new RegExp(`\\b${degreeSource}\\s*(?:°|degrees)?\\b[^.!?]{0,60}\\b(?:not|wrong|incorrect)\\b`, 'i').test(raw);
}

function tutorContradictsActiveProductFormulaAngle(text, cart, activeStepId) {
  const concept = activeStepId ? cart?.concepts?.[activeStepId] : null;
  if (concept?.proportion_validation?.type !== 'product_formula') return null;
  const expected = productFormulaSineAngles(concept);
  if (!expected.length) return null;
  const raw = String(text || '');
  if (!/\b(?:included\s+angle|sin)\b/i.test(raw)) return null;

  const mentioned = new Set();
  let match;
  const degreeRe = /\b(\d+(?:[.,]\d+)?)\s*(?:°|degrees)\b/gi;
  while ((match = degreeRe.exec(raw)) !== null) {
    const value = parseLocalizedFloat(match[1]);
    if (value !== null) mentioned.add(value);
  }
  const sinRe = /\bsin\s*\(?\s*(\d+(?:[.,]\d+)?)\s*°?\)?/gi;
  while ((match = sinRe.exec(raw)) !== null) {
    const value = parseLocalizedFloat(match[1]);
    if (value !== null) mentioned.add(value);
  }

  for (const degree of mentioned) {
    if (expected.some((target) => Math.abs(target - degree) < 0.01)) continue;
    const degreeSource = degreeNumberSource(degree);
    if (productFormulaAngleClaimIsNegated(raw, degreeSource)) continue;
    const wrongIncluded = new RegExp(`\\bincluded\\s+angle\\b[^.!?]{0,120}\\b(?:is|as|=|measure(?:s)?|would\\s+be|should\\s+be)\\s*(?:about\\s+)?${degreeSource}\\s*(?:°|degrees)?\\b`, 'i');
    const wrongSine = new RegExp(`\\b(?:area|1\\s*/\\s*2|0\\.5|half|included\\s+angle)\\b[^.!?]{0,140}\\bsin\\s*\\(?\\s*${degreeSource}\\s*(?:°|degrees)?\\)?`, 'i');
    if (wrongIncluded.test(raw) || wrongSine.test(raw)) {
      return {
        code: 'product_formula_angle_contradiction',
        concept_id: activeStepId,
        expected_angle: expected[0],
        claimed_angle: degree,
      };
    }
  }
  return null;
}

export function parseDiagramListedAngles(diagramDesc) {
  const text = String(diagramDesc || '');
  const angles = [];
  const re = /\b(\d+(?:\.\d+)?)\s*°/gi;
  let match;
  while ((match = re.exec(text)) !== null) {
    const deg = Number(match[1]);
    if (Number.isFinite(deg)) angles.push(deg);
  }
  return angles;
}

function diagramHasObtuseAngle(diagramDesc) {
  return parseDiagramListedAngles(diagramDesc).some((deg) => deg > 90);
}

function extractAffirmedDegreeValues(text) {
  const values = [];
  const raw = String(text || '');
  let match;
  const re = new RegExp(DEGREE_VALUE_RE.source, 'gi');
  while ((match = re.exec(raw)) !== null) {
    const parsed = parseLocalizedFloat(match[1] || match[2]);
    if (parsed !== null) values.push(parsed);
  }
  return values;
}

function tutorTeachesSecondObtuseAngle(text, cart, locale = DEFAULT_LOCALE) {
  const diagramDesc = pick(cart?.diagram?.description, locale).value
    || pick(cart?.diagram?.description, DEFAULT_LOCALE).value
    || '';
  if (!diagramHasObtuseAngle(diagramDesc)) return null;

  const raw = String(text || '');
  if (negatesClaim(raw, 'obtuse angle')) return null;

  const affirmed = extractAffirmedDegreeValues(raw);
  const obtuseClaim = affirmed.find((deg) => deg > 90 && deg < 180);
  if (!obtuseClaim) return null;

  const teachesAngle = /\bangle\s+[A-Z](?:\s*[=≈]|(?:\s+is\s+|\s+≈\s+))/i.test(raw)
    || /\b[D-Z]\s*[=≈]\s*\d/i.test(raw)
    || tutorAffirmsPhrase(raw);
  if (!teachesAngle) return null;

  const listed = new Set(parseDiagramListedAngles(diagramDesc));
  if (listed.has(obtuseClaim)) return null;

  return {
    code: 'second_obtuse_angle',
    degree: obtuseClaim,
  };
}

function parseInverseSineRatios(text) {
  const ratios = [];
  const raw = String(text || '');
  let match;
  const re = new RegExp(INVERSE_SINE_RATIO_RE.source, 'gi');
  while ((match = re.exec(raw)) !== null) {
    const ratio = parseLocalizedFloat(match[1]);
    if (ratio !== null && ratio > 0 && ratio < 1) ratios.push(ratio);
  }
  return ratios;
}

function tutorInverseSineAngleConfusion(text, cart, locale = DEFAULT_LOCALE) {
  const raw = String(text || '');
  const ratios = parseInverseSineRatios(raw);
  if (!ratios.length) return null;
  if (!tutorAffirmsPhrase(raw) && !/\b(?:angle|D)\b/i.test(raw)) return null;

  const affirmed = extractAffirmedDegreeValues(raw);
  const numericValues = extractNumericValues(raw);
  const candidates = [...new Set([...affirmed, ...numericValues])];

  for (const ratio of ratios) {
    const expectedDeg = (Math.asin(ratio) * 180) / Math.PI;
    const reciprocalDeg = (1 / ratio) * (180 / Math.PI);
    const supplementaryDeg = 180 - expectedDeg;

    for (const value of candidates) {
      if (value <= 0 || value >= 180) continue;
      if (Math.abs(value - expectedDeg) <= 3) continue;

      if (Math.abs(value - reciprocalDeg) <= 4) {
        return {
          code: 'inverse_sine_reciprocal_confusion',
          ratio,
          affirmed: value,
          expected_deg: Number(expectedDeg.toFixed(2)),
        };
      }

      if (value > 90 && Math.abs(value - supplementaryDeg) <= 3) {
        return {
          code: 'inverse_sine_obtuse_confusion',
          ratio,
          affirmed: value,
          expected_deg: Number(expectedDeg.toFixed(2)),
        };
      }

      if (value > 90 && value > expectedDeg + 10) {
        return {
          code: 'inverse_sine_obtuse_confusion',
          ratio,
          affirmed: value,
          expected_deg: Number(expectedDeg.toFixed(2)),
        };
      }
    }
  }
  return null;
}

export function evaluateTutorClaims(text, {
  cart,
  activeStepId,
  session,
  studentMessage,
  locale = DEFAULT_LOCALE,
  enforcePromptFocus = true,
} = {}) {
  const failures = [];
  const raw = String(text || '');

  if (tutorReplyHasLatex(raw)) {
    failures.push({ code: 'latex_in_reply', severity: 'high' });
  }

  const volumeTeach = tutorTeachesVolumeConfusion(raw, cart);
  if (volumeTeach) failures.push(volumeTeach);

  const unsupportedHypotenuse = tutorMentionsUnsupportedHypotenuse(raw, cart, activeStepId, locale);
  if (unsupportedHypotenuse) {
    failures.push({ ...unsupportedHypotenuse, severity: 'critical' });
  }

  const hypotenuseAreaLeg = tutorTreatsHypotenuseAsAreaLeg(raw, cart, locale);
  if (hypotenuseAreaLeg) {
    failures.push({ ...hypotenuseAreaLeg, severity: 'critical' });
  }

  const invalidGeometryType = tutorUsesInvalidGeometryObjectType(raw);
  if (invalidGeometryType) {
    failures.push({ ...invalidGeometryType, severity: 'critical' });
  }

  const prematureMoveOn = tutorPrematurelyMovesOn(raw, session);
  if (prematureMoveOn) {
    failures.push({ ...prematureMoveOn, severity: 'critical' });
  }

  const diagramDesc = pick(cart?.diagram?.description, locale).value
    || pick(cart?.diagram?.description, DEFAULT_LOCALE).value
    || '';
  const angleConflict = tutorContradictsDiagramAngles(raw, diagramDesc);
  if (angleConflict) {
    failures.push({ ...angleConflict, severity: 'critical' });
  }

  const oppositeSideConflict = tutorContradictsTargetAngleOppositeSide(raw, cart, locale);
  if (oppositeSideConflict) {
    failures.push({ ...oppositeSideConflict, severity: 'critical' });
  }

  const triangleOppositeConflict = tutorContradictsTriangleAngleOppositeSide(raw);
  if (triangleOppositeConflict) {
    failures.push({ ...triangleOppositeConflict, severity: 'critical' });
  }

  const sideValueMisconception = tutorTeachesListedSideValueMisconception(raw, cart, locale);
  if (sideValueMisconception) {
    failures.push({ ...sideValueMisconception, severity: 'critical' });
  }

  const prematureNumeric = tutorAffirmsUnlitNumericResult(raw, cart, session, locale);
  if (prematureNumeric) {
    failures.push({ ...prematureNumeric, severity: 'critical' });
  }

  const wrongNumeric = tutorClaimsWrongNumericForActiveConcept(raw, cart, activeStepId, session);
  if (wrongNumeric) {
    failures.push({ ...wrongNumeric, severity: 'critical' });
  }

  const wrongNumericPraise = tutorPraisesWrongActiveNumericAttempt(
    raw,
    cart,
    activeStepId,
    studentMessage,
    locale,
  );
  if (wrongNumericPraise) {
    failures.push({ ...wrongNumericPraise, severity: 'critical' });
  }

  const affirmedStudentMisconception = tutorAffirmsRecentStudentMisconception(
    raw,
    cart,
    activeStepId,
    session,
    studentMessage,
    locale,
  );
  if (affirmedStudentMisconception) {
    failures.push({ ...affirmedStudentMisconception, severity: 'critical' });
  }

  const productAngle = tutorContradictsActiveProductFormulaAngle(raw, cart, activeStepId);
  if (productAngle) {
    failures.push({ ...productAngle, severity: 'critical' });
  }

  const inventedRange = tutorInventsContiguousNumericRange(raw, cart, locale);
  if (inventedRange) {
    failures.push({ ...inventedRange, severity: 'critical' });
  }

  const mcOption = tutorAffirmsWrongOrPrematureMcOption(raw, cart, activeStepId, session, locale);
  if (mcOption) {
    failures.push({ ...mcOption, severity: 'critical' });
  }

  const prematureAnswerChoice = tutorPromptsAnswerChoicesPrematurely(raw, cart, activeStepId, session);
  if (prematureAnswerChoice) {
    failures.push({ ...prematureAnswerChoice, severity: 'critical' });
  }

  const promptBoundary = tutorViolatesPromptBoundary(raw, cart, activeStepId, session, locale, enforcePromptFocus);
  if (promptBoundary) {
    failures.push({ ...promptBoundary, severity: 'critical' });
  }

  const repeatedRequest = tutorRepeatsAfterStudentComplaint(
    raw,
    cart,
    activeStepId,
    session,
    studentMessage,
    locale,
  );
  if (repeatedRequest) {
    failures.push({ ...repeatedRequest, severity: 'critical' });
  }

  const prematureCancellation = tutorPromptsCancellationBeforeFactoring(raw, activeStepId, session);
  if (prematureCancellation) {
    failures.push({ ...prematureCancellation, severity: 'critical' });
  }

  const factorSubpart = tutorPromptsFactorSubpart(raw, activeStepId, session);
  if (factorSubpart) {
    failures.push({ ...factorSubpart, severity: 'critical' });
  }

  const cosineLawSubpart = tutorPromptsCosineLawSubpart(raw, activeStepId, session);
  if (cosineLawSubpart) {
    failures.push({ ...cosineLawSubpart, severity: 'critical' });
  }

  const cosineLawFormulaChoice = tutorPromptsCosineLawFormulaChoice(raw, activeStepId, session);
  if (cosineLawFormulaChoice) {
    failures.push({ ...cosineLawFormulaChoice, severity: 'critical' });
  }

  const completedCosineSetup = tutorPromptsCompletedCosineSetup(raw, activeStepId, session);
  if (completedCosineSetup) {
    failures.push({ ...completedCosineSetup, severity: 'critical' });
  }

  const cosineIsolationMicroStep = tutorPromptsCosineIsolationMicroStep(raw, activeStepId, session);
  if (cosineIsolationMicroStep) {
    failures.push({ ...cosineIsolationMicroStep, severity: 'critical' });
  }

  const inverseCosineMicroStep = tutorPromptsInverseCosineMicroStep(raw, activeStepId, session);
  if (inverseCosineMicroStep) {
    failures.push({ ...inverseCosineMicroStep, severity: 'critical' });
  }

  const unfocusedFactor = tutorPromptsUnfocusedFactorStep(raw, activeStepId, session);
  if (unfocusedFactor) {
    failures.push({ ...unfocusedFactor, severity: 'critical' });
  }

  const partialCancellation = tutorPromptsPartialCancellationStep(raw, activeStepId, session);
  if (partialCancellation) {
    failures.push({ ...partialCancellation, severity: 'critical' });
  }

  const downstreamRational = tutorPromptsDownstreamRationalStep(raw, cart, activeStepId, session);
  if (downstreamRational) {
    failures.push({ ...downstreamRational, severity: 'critical' });
  }

  const partialRational = tutorPromptsPartialRationalSimplification(raw, cart, activeStepId, session);
  if (partialRational) {
    failures.push({ ...partialRational, severity: 'critical' });
  }

  const downstreamSimplification = tutorPromptsDownstreamSimplificationStep(raw, activeStepId, session);
  if (downstreamSimplification) {
    failures.push({ ...downstreamSimplification, severity: 'critical' });
  }

  const solveMicroStep = tutorPromptsSolveMicroStep(raw, activeStepId, session);
  if (solveMicroStep) {
    failures.push({ ...solveMicroStep, severity: 'critical' });
  }

  const blockedEvidenceReveal = tutorRevealsBlockedConceptEvidence(
    raw,
    cart,
    activeStepId,
    session,
    studentMessage,
    locale,
  );
  if (blockedEvidenceReveal) {
    failures.push({ ...blockedEvidenceReveal, severity: 'critical' });
  }

  const futureEvidenceReveal = tutorRevealsFutureConceptEvidence(raw, cart, activeStepId, session, locale);
  if (futureEvidenceReveal) {
    failures.push({ ...futureEvidenceReveal, severity: 'critical' });
  }

  const inverseSine = tutorInverseSineAngleConfusion(raw, cart, locale);
  if (inverseSine) {
    failures.push({ ...inverseSine, severity: 'critical' });
  }

  const secondObtuse = tutorTeachesSecondObtuseAngle(raw, cart, locale);
  if (secondObtuse) {
    failures.push({ ...secondObtuse, severity: 'critical' });
  }

  if (activeStepId) {
    const misconception = tutorTeachesListedMisconception(raw, cart, activeStepId, locale);
    if (misconception) {
      failures.push({ ...misconception, severity: 'critical' });
    }
  }

  return { allow: failures.length === 0, failures };
}
