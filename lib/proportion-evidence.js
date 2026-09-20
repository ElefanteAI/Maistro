import { normalizeUnicode, extractNumericValues } from './matching.js';
import { numericValueNegatedNear } from './numeric-result-evidence.js';

const TRIG_ENGLISH_WORDS = [
  ['__TRIG_SIN__', 'sin', /\bsine\b/g],
  ['__TRIG_COS__', 'cos', /\bcosine\b/g],
  ['__TRIG_TAN__', 'tan', /\btangent\b/g],
];

/** French decimal comma before punctuation stripping (49,33 → 49.33). */
function normalizeDecimalCommas(text) {
  return String(text ?? '').replace(/(\d),(\d{1,2})\b/g, '$1.$2');
}

function compactProportionText(text) {
  let compact = normalizeUnicode(String(text ?? '').toLowerCase());
  compact = normalizeDecimalCommas(compact);
  for (const [token, , pattern] of TRIG_ENGLISH_WORDS) {
    compact = compact.replace(pattern, token);
  }
  compact = compact
    .replace(/°/g, '')
    .replace(/×/g, '*')
    .replace(/(\d|[)])\s*x\s*(?=[(0-9])/gi, '$1*')
    .replace(/\b(times|multiplied by|multiplied with)\b/gi, '*')
    .replace(/\b(sin|cos|tan)\s+of\s*\(?\s*(-?\d+(?:\.\d+)?|[a-z])\s*\)?/gi, '$1($2)')
    .replace(/\b(formul|formula|formular|formulas?)\b/gi, '')
    .replace(/\buse\s+(sin|cos|tan)\b/gi, '$1')
    .replace(/(\d+(?:\.\d+)?)(sin|cos|tan)\(/gi, '$1*$2(')
    .replace(
      /=\(([^=()]*(?:\([^()]*\)[^=()]*)*)\)\/([a-z0-9.]+)/g,
      (_m, numerator, denominator) => `=${numerator}/${denominator}`,
    )
    .replace(/\bover\b/g, '/')
    .replace(/\bdivided\s+by\b/g, '/')
    .replace(/\bequal\s+to\b/g, '=')
    .replace(/\bequals?\b/g, '=')
    .replace(/\b(sin|cos|tan)\s*(-?\d+(?:\.\d+)?)\b/g, '$1($2)')
    .replace(/\b(sin|cos|tan)\s+([a-z])\b/g, '$1($2)')
    .replace(/\b(sin|cos|tan)([a-z])(?![a-z0-9(])/g, '$1($2)')
    .replace(/(\d+(?:\.\d+)?)\s+(sin|cos|tan)\(/gi, '$1*$2(')
    .replace(/[{}]/g, '')
    .replace(/\s*([=<>+\-*/^()[\]≈,])\s*/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
  for (const [token, fn] of TRIG_ENGLISH_WORDS) {
    compact = compact.replaceAll(token, fn);
  }
  return compact;
}

function cleanProportionSide(raw) {
  return String(raw ?? '').toLowerCase().replace(/[^a-z0-9.°]/g, '');
}

function parseNumericSide(raw) {
  const value = Number(String(raw ?? '').replace(',', '.'));
  if (!Number.isFinite(value)) return { kind: 'symbol', value: String(raw ?? '').toLowerCase() };
  return { kind: 'number', value };
}

function sideMatchesAlias(side, aliases = []) {
  const normalized = cleanProportionSide(side);
  if (!normalized) return false;
  for (const alias of aliases) {
    const key = String(alias).toLowerCase();
    if (key === normalized) return true;
    if (parseNumericSide(key).kind === 'number' && parseNumericSide(normalized).kind === 'number') {
      const a = parseNumericSide(key).value;
      const b = parseNumericSide(normalized).value;
      const tolerance = Math.max(0.05, Math.abs(a) * 0.01);
      if (Math.abs(a - b) <= tolerance) return true;
    }
  }
  return false;
}

function angleMatchesAlias(angle, aliases = []) {
  // The angle symbol denotes the same declared vertex; never infer a different
  // vertex or side pairing from notation alone.
  const normalizeAngle = value => String(value ?? '').toLowerCase().replace(/[°∠\s]/g, '');
  const normalized = normalizeAngle(angle);
  return aliases.some(alias => normalizeAngle(alias) === normalized);
}

function extractSineLawTerms(text) {
  const compact = compactProportionText(text);
  const terms = [];
  for (const match of compact.matchAll(/([a-z0-9.]+)\/sin\(([^)]+)\)/g)) {
    if (numericValueNegatedNear(compact, match.index)) continue;
    terms.push({ side: match[1], angle: match[2] });
  }
  for (const match of compact.matchAll(/sin\(([^)]+)\)\/([a-z0-9.]+)/g)) {
    if (numericValueNegatedNear(compact, match.index)) continue;
    terms.push({ side: match[2], angle: match[1] });
  }
  return terms;
}

function extractTrigRatioSolvedTerms(text) {
  const compact = compactProportionText(text);
  const terms = [];
  const value = String.raw`([a-z]{1,6}|[0-9]+(?:\.[0-9]+)?)`;
  const trig = String.raw`(sin|cos|tan)\(([^)]+)\)`;
  const sep = String.raw`\s*(?:=|\bis\b)\s*`;
  const mul = String.raw`\s*\*\s*`;
  const div = String.raw`\s*\/\s*`;
  const end = String.raw`(?=$|[^a-z0-9.])`;
  const push = ({ fn, angle, numerator, denominator }) => {
    if (fn && angle && numerator && denominator) {
      terms.push({ fn: fn.toLowerCase(), angle, numerator, denominator });
    }
  };

  for (const match of compact.matchAll(new RegExp(String.raw`\b${value}${sep}${trig}${mul}${value}\b`, 'g'))) {
    push({ numerator: match[1], fn: match[2], angle: match[3], denominator: match[4] });
  }
  for (const match of compact.matchAll(new RegExp(String.raw`\b${value}${sep}${value}${mul}${trig}${end}`, 'g'))) {
    push({ numerator: match[1], denominator: match[2], fn: match[3], angle: match[4] });
  }
  for (const match of compact.matchAll(new RegExp(String.raw`\b${value}${mul}${trig}${sep}${value}\b`, 'g'))) {
    push({ denominator: match[1], fn: match[2], angle: match[3], numerator: match[4] });
  }
  for (const match of compact.matchAll(new RegExp(String.raw`\b${trig}${mul}${value}${sep}${value}\b`, 'g'))) {
    push({ fn: match[1], angle: match[2], denominator: match[3], numerator: match[4] });
  }
  for (const match of compact.matchAll(new RegExp(String.raw`\b${value}${sep}${value}${div}${trig}${end}`, 'g'))) {
    push({ denominator: match[1], numerator: match[2], fn: match[3], angle: match[4] });
  }
  for (const match of compact.matchAll(new RegExp(String.raw`\b${value}${div}${trig}${sep}${value}\b`, 'g'))) {
    push({ numerator: match[1], fn: match[2], angle: match[3], denominator: match[4] });
  }
  return terms;
}

function extractTrigRatioTerms(text) {
  const compact = compactProportionText(text);
  const terms = [];
  for (const match of compact.matchAll(/(sin|cos|tan)\(([^)]+)\)=([^/=+\-*]+)\/([^/=+\-*,;]+)/g)) {
    terms.push({
      fn: match[1],
      angle: cleanProportionSide(match[2]),
      numerator: cleanProportionSide(match[3]),
      denominator: cleanProportionSide(match[4]),
    });
  }
  for (const match of compact.matchAll(/([^/=+\-*]+)\/(sin|cos|tan)\(([^)]+)\)/g)) {
    terms.push({
      fn: match[2],
      angle: match[3],
      numerator: match[1],
      denominator: null,
      inverted: true,
    });
  }
  return terms;
}

function trigRatioTermsMatch(message, spec = {}, extractor = extractTrigRatioTerms) {
  const fn = String(spec.fn || '').toLowerCase();
  const angles = Array.isArray(spec.angle) ? spec.angle : [spec.angle].filter(Boolean);
  const numerators = Array.isArray(spec.numerator) ? spec.numerator : [spec.numerator].filter(Boolean);
  const denominators = Array.isArray(spec.denominator) ? spec.denominator : [spec.denominator].filter(Boolean);
  if (!fn || !angles.length || !numerators.length || !denominators.length) return false;

  return extractor(message).some((term) => (
    term.fn === fn
    && angleMatchesAlias(term.angle, angles)
    && sideMatchesAlias(term.numerator, numerators)
    && (term.inverted || sideMatchesAlias(term.denominator, denominators))
  ));
}

/** Ratio form sin(55)=BC/86 — may credit evidence_requires_numeric steps. */
export function trigRatioEvidence(message, spec = {}) {
  return trigRatioTermsMatch(message, spec, extractTrigRatioTerms);
}

/** Solved form BC=86*sin(55) — setup intent, not step completion when numeric required. */
export function trigRatioSolvedFormEvidence(message, spec = {}) {
  return trigRatioTermsMatch(message, spec, extractTrigRatioSolvedTerms);
}

export function trigRatioSetupEvidence(message, spec = {}) {
  return trigRatioEvidence(message, spec) || trigRatioSolvedFormEvidence(message, spec);
}

function extractSineLawSolvedTerms(text) {
  const compact = compactProportionText(text);
  const terms = [];
  for (const match of compact.matchAll(
    /sin\(([^)]+)\)\s*=\s*([a-z0-9.]+)\s*\*+\s*(?:\(?\s*)?sin\(([^)]+)\)\s*\/\s*([a-z0-9.]+)/g,
  )) {
    if (numericValueNegatedNear(compact, match.index)) continue;
    terms.push({
      kind: 'ratio',
      angleA: match[1],
      sideA: match[2],
      angleB: match[3],
      sideB: match[4],
    });
  }
  for (const match of compact.matchAll(
    /sin\(([^)]+)\)\s*=\s*\(([a-z0-9.*]+)\*+sin\(([^)]+)\)\)\s*\/\s*([a-z0-9.]+)/g,
  )) {
    if (numericValueNegatedNear(compact, match.index)) continue;
    terms.push({
      kind: 'ratio',
      angleA: match[1],
      sideA: match[2],
      angleB: match[3],
      sideB: match[4],
    });
  }
  for (const match of compact.matchAll(/sin\(([^)]+)\)\s*=\s*([a-z0-9.]+)\s*\*+\s*([0-9.]+)/g)) {
    if (numericValueNegatedNear(compact, match.index)) continue;
    terms.push({
      kind: 'decimal',
      angleA: match[1],
      sideA: match[2],
      decimal: match[3],
    });
  }
  for (const match of compact.matchAll(
    /sin\(([^)]+)\)\s*=\s*([a-z0-9.]+)\s*\*+\s*([0-9.]+)\s*\/\s*([a-z0-9.]+)/g,
  )) {
    if (numericValueNegatedNear(compact, match.index)) continue;
    terms.push({
      kind: 'substituted_ratio',
      angleA: match[1],
      sideA: match[2],
      trigDecimal: match[3],
      sideB: match[4],
    });
  }
  for (const match of compact.matchAll(
    /sin\(([^)]+)\)\s*=\s*\(([a-z0-9.*]+)\)\s*\/\s*([a-z0-9.]+)/g,
  )) {
    if (numericValueNegatedNear(compact, match.index)) continue;
    const factors = String(match[2]).split('*').filter(Boolean);
    if (factors.length !== 2) continue;
    terms.push({
      kind: 'substituted_ratio',
      angleA: match[1],
      sideA: factors[0],
      trigDecimal: factors[1],
      sideB: match[3],
    });
  }
  return terms;
}

function sineLawPairSpecsSatisfied(pairSpecs, pairs) {
  if (!Array.isArray(pairSpecs) || pairSpecs.length < 2) return false;
  if (sineLawPairsConflict(pairSpecs, pairs)) return false;
  const matchedSpecs = new Set();
  for (const pair of pairs) {
    for (let i = 0; i < pairSpecs.length; i++) {
      const spec = pairSpecs[i];
      const sides = Array.isArray(spec.sides) ? spec.sides : [];
      const angles = Array.isArray(spec.angles) ? spec.angles : [];
      if (sideMatchesAlias(pair.side, sides) && angleMatchesAlias(pair.angle, angles)) {
        matchedSpecs.add(i);
      }
    }
  }
  return matchedSpecs.size >= pairSpecs.length;
}

// A matching relation cannot erase another adopted pairing that assigns the
// same declared side to a different angle. Unrelated third pairs remain legal.
function sineLawPairsConflict(pairSpecs, pairs) {
  return pairs.some(pair => {
    const owners = pairSpecs.filter(spec => sideMatchesAlias(pair.side, spec.sides || []));
    return owners.length > 0 && !owners.some(spec => angleMatchesAlias(pair.angle, spec.angles || []));
  });
}

function decimalMatchesSineOverSide(decimal, angle, side) {
  const angleNum = Number(String(angle ?? '').replace(/°/g, ''));
  const sideNum = Number(String(side ?? '').replace(',', '.'));
  const decimalNum = Number(String(decimal ?? '').replace(',', '.'));
  if (!Number.isFinite(angleNum) || !Number.isFinite(sideNum) || !Number.isFinite(decimalNum)) return false;
  const expected = Math.sin((angleNum * Math.PI) / 180) / sideNum;
  const tolerance = Math.max(0.00005, Math.abs(expected) * 0.02);
  return Math.abs(decimalNum - expected) <= tolerance;
}

function trigDecimalMatchesAngle(decimal, angle) {
  const angleNum = Number(String(angle ?? '').replace(/°/g, ''));
  const decimalNum = Number(String(decimal ?? '').replace(',', '.'));
  if (!Number.isFinite(angleNum) || !Number.isFinite(decimalNum)) return false;
  const expected = Math.sin((angleNum * Math.PI) / 180);
  const tolerance = Math.max(0.001, Math.abs(expected) * 0.02);
  return Math.abs(decimalNum - expected) <= tolerance;
}

function substitutedRatioMatchesPairSpecs(term, pairSpecs) {
  let matchedA = false;
  let matchedB = false;
  let trigAngle = null;
  for (const spec of pairSpecs) {
    const sides = Array.isArray(spec.sides) ? spec.sides : [];
    const angles = Array.isArray(spec.angles) ? spec.angles : [];
    if (sideMatchesAlias(term.sideA, sides) && angleMatchesAlias(term.angleA, angles)) {
      matchedA = true;
    }
    if (sideMatchesAlias(term.sideB, sides) && angles.some((a) => String(a).replace(/°/g, '') === '135')) {
      matchedB = true;
      trigAngle = '135';
    }
  }
  return matchedA && matchedB && trigDecimalMatchesAngle(term.trigDecimal, trigAngle);
}

/** Ratio form AB/sin(D) = 73/sin(135). */
export function sineLawPairingEvidence(message, pairSpecs = []) {
  if (!Array.isArray(pairSpecs) || pairSpecs.length < 2) return false;
  const terms = extractSineLawTerms(message);
  if (terms.length < 2) return false;
  return sineLawPairSpecsSatisfied(pairSpecs, terms);
}

/**
 * Solved form sin(D) = 49.33 * sin(135) / 73 or sin(D) = 49.33 * 0.00968639.
 * Bank-wide — structural pairing, not keyword list.
 */
export function sineLawSolvedFormEvidence(message, pairSpecs = []) {
  if (!Array.isArray(pairSpecs) || pairSpecs.length < 2) return false;
  if (sineLawPairsConflict(pairSpecs, extractSineLawTerms(message))) return false;
  const solved = extractSineLawSolvedTerms(message);
  if (!solved.length) return false;
  if (sineLawPairsConflict(pairSpecs, solved.flatMap(term => [
    { side: term.sideA, angle: term.angleA },
    ...(term.kind === 'ratio' ? [{ side: term.sideB, angle: term.angleB }] : []),
  ]))) return false;

  for (const term of solved) {
    if (term.kind === 'ratio') {
      const pairs = [
        { side: term.sideA, angle: term.angleA },
        { side: term.sideB, angle: term.angleB },
      ];
      if (sineLawPairSpecsSatisfied(pairSpecs, pairs)) return true;
    }
    if (term.kind === 'decimal') {
      for (let i = 0; i < pairSpecs.length; i++) {
        for (let j = 0; j < pairSpecs.length; j++) {
          if (i === j) continue;
          const specA = pairSpecs[i];
          const specB = pairSpecs[j];
          const sidesA = Array.isArray(specA.sides) ? specA.sides : [];
          const anglesA = Array.isArray(specA.angles) ? specA.angles : [];
          const sidesB = Array.isArray(specB.sides) ? specB.sides : [];
          const anglesB = Array.isArray(specB.angles) ? specB.angles : [];
          if (!sideMatchesAlias(term.sideA, sidesA) || !angleMatchesAlias(term.angleA, anglesA)) continue;
          for (const angleB of anglesB) {
            for (const sideB of sidesB) {
              if (decimalMatchesSineOverSide(term.decimal, angleB, sideB)) return true;
            }
          }
        }
      }
    }
    if (term.kind === 'substituted_ratio' && substitutedRatioMatchesPairSpecs(term, pairSpecs)) {
      return true;
    }
  }
  return false;
}

export function sineLawSetupEvidence(message, pairSpecs = []) {
  const solvedPairs = extractSineLawSolvedTerms(message).flatMap(term => [
    { side: term.sideA, angle: term.angleA },
    ...(term.kind === 'ratio' ? [{ side: term.sideB, angle: term.angleB }] : []),
  ]);
  if (sineLawPairsConflict(pairSpecs, [...extractSineLawTerms(message), ...solvedPairs])) return false;
  return sineLawPairingEvidence(message, pairSpecs)
    || sineLawSolvedFormEvidence(message, pairSpecs);
}

function verbalAliasMatch(value, aliases = []) {
  const normalized = String(value || '').toLowerCase().replace(/[°∠\s]/g, '');
  return aliases.some(alias => String(alias || '').toLowerCase().replace(/[°∠\s]/g, '') === normalized);
}

/** Legacy sine-law recall may use words, but must adopt a declared pairing. */
export function sineLawVerbalRelationshipEvidence(message, pairSpecs = []) {
  if (!Array.isArray(pairSpecs) || pairSpecs.length < 2) return false;
  const raw = String(message || '');
  const symbolicPairs = [...extractSineLawTerms(raw), ...extractSineLawSolvedTerms(raw).flatMap(term => [
    { side: term.sideA, angle: term.angleA },
    ...(term.kind === 'ratio' ? [{ side: term.sideB, angle: term.angleB }] : []),
  ])];
  if (sineLawPairsConflict(pairSpecs, symbolicPairs)) return false;
  const clauses = raw.split(/[.!;\n]+/u).map(value => value.trim()).filter(Boolean);
  const relationships = [];
  let conflictingPair = false;
  const relation = /(?:side\s+|côté\s+)?([a-z0-9∠°]+)\s+(?:is\s+|est\s+)?(?:opposite|opposé|for(?=\s+angle))\s+(?:angle\s+|l'angle\s+|à\s+l'angle\s+)?([a-z0-9∠°]+)/giu;
  const relationFr = /(?:angle\s+|l'angle\s+|angle\s+)([a-z0-9∠°]+)\s+(?:is\s+|est\s+)?(?:opposite|opposé)\s+(?:side\s+|côté\s+|au\s+côté\s+)([a-z0-9∠°]+)/iu;
  for (const clause of clauses) {
    if (/[?？]\s*$/u.test(clause)) continue;
    if (/\b(?:not|n't|pas|jamais)\b/iu.test(clause)) continue;
    const reverse = clause.match(relationFr);
    let recognizedRelation = false;
    for (const match of reverse ? [] : clause.matchAll(relation)) {
      const pair = { side: match[1], angle: match[2] };
      const recognized = pairSpecs.some(spec => verbalAliasMatch(pair.side, spec.sides)
        || verbalAliasMatch(pair.angle, spec.angles));
      if (recognized) {
        recognizedRelation = true;
        relationships.push(pair);
        if (!pairSpecs.some(spec => verbalAliasMatch(pair.side, spec.sides)
          && verbalAliasMatch(pair.angle, spec.angles))) conflictingPair = true;
      }
    }
    if (reverse) {
      const pair = { side: reverse[2], angle: reverse[1] };
      const recognized = pairSpecs.some(spec => verbalAliasMatch(pair.side, spec.sides)
        || verbalAliasMatch(pair.angle, spec.angles));
      if (recognized) {
        recognizedRelation = true;
        relationships.push(pair);
        if (!pairSpecs.some(spec => verbalAliasMatch(pair.side, spec.sides)
          && verbalAliasMatch(pair.angle, spec.angles))) conflictingPair = true;
      }
    }
    if (!recognizedRelation && /\b(?:pairs?|relates?)\s+(?:each|a|the)\s+sides?\s+(?:with|to)\s+(?:the\s+sine\s+of\s+)?(?:its|their|the)\s+opposite\s+angles?\b/iu.test(clause)) {
      relationships.push({ generic: true });
    }
  }
  if (!relationships.length) return false;
  if (conflictingPair) return false;
  return relationships.every(({ generic, side, angle }) => generic || pairSpecs.some(spec => (
    verbalAliasMatch(side, spec.sides) && verbalAliasMatch(angle, spec.angles)
  )));
}

/** sin(D) = 49.33 * 0.00968639 — student substituted the ratio decimal; product is sin(D). */
export function sineLawProductEvidence(message, expected, tolerance = 0.005) {
  const target = Number(expected);
  const margin = Number(tolerance);
  if (!Number.isFinite(target) || !Number.isFinite(margin)) return false;
  for (const term of extractSineLawSolvedTerms(message)) {
    if (term.kind !== 'decimal') continue;
    const side = Number(String(term.sideA ?? '').replace(',', '.'));
    const ratio = Number(String(term.decimal ?? '').replace(',', '.'));
    if (!Number.isFinite(side) || !Number.isFinite(ratio)) continue;
    const product = side * ratio;
    if (Math.abs(product - target) <= margin) return true;
  }
  return false;
}

export function compactAlgebraText(text) {
  let c = normalizeUnicode(String(text ?? '').toLowerCase());
  c = normalizeDecimalCommas(c);
  // replace english trig words
  c = c.replace(/\bsine\b/g, 'sin').replace(/\bcosine\b/g, 'cos').replace(/\btangent\b/g, 'tan');
  c = c
    .replace(/\bover\b/g, '/')
    .replace(/\btimes\b/g, '*')
    .replace(/\bmultiplied by\b/g, '*')
    .replace(/\bhalf\s+of\b/g, '1/2*')
    .replace(/\bhalf\b/g, '1/2')
    .replace(/\bequals?\b/g, '=')
    .replace(/\bis\b/g, '=')
    .replace(/≈|~|≅/g, '=')
    .replace(/\b(sin|cos|tan)\s+of\s*\(?\s*([^)\s]+)\s*\)?/gi, '$1($2)')
    .replace(/\s*([=+\-*/^(),])\s*/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
  // normalize sin20 -> sin(20) for consistency
  c = c.replace(/\b(sin|cos|tan)(\d+(?:\.\d+)?)\b/g, '$1($2)');
  // normalize bare "cos a" or "cosA" -> cos(a) for solve_relation etc
  c = c.replace(/\b(cos|sin|tan)\s+([a-z0-9]+)\b/gi, '$1($2)');
  // implicit multiplication for products: 1/2jp, 1/2 jp, (a)(b) -> insert * ; avoid letter-space-letter like "cos a"
  c = c.replace(/(\d)\s*([a-z(])/gi, '$1*$2');
  c = c.replace(/\)\s*([0-9a-z(])/gi, ')*$1');
  return c;
}

/**
 * General product formula evidence for area etc. (non-proportion math).
 * spec: { type: 'product_formula', factors: string[], result?: string }
 * Driven by declarative cartridge spec. Pure function, no I/O.
 * e.g. factors: ['1/2', 'jp', 'np', 'sin(20)'] for area.
 */
export function productFormulaEvidence(message, spec = {}) {
  if (!spec || spec.type !== 'product_formula') return false;
  const compact = compactAlgebraText(message);
  const expectedFactors = (spec.factors || []).map(f => String(f).toLowerCase().replace(/\s/g, ''));
  if (!expectedFactors.length) return false;

  // Parse product expression: look for right side after = or the whole if no =
  let expr = compact;
  const eq = compact.indexOf('=');
  if (eq !== -1) expr = compact.slice(eq + 1);

  expr = expr.replace(/\bof\b/g, '*'); // handle remaining "of"

  // Split on * , clean
  const actualFactors = expr.split('*').map(f => f.trim().replace(/[()]/g, '').toLowerCase()).filter(Boolean);

  // Normalize sin20 etc already done in compact
  const normActual = actualFactors.map(f => f.replace(/\s/g, ''));
  const normExpected = expectedFactors.map(f => f.replace(/\s/g, ''));

  // flexible match for factors (allow symbols, numbers if provided in input, parens, commuted, 0.5==1/2)
  const hasAll = normExpected.every(f => normActual.some(a => {
    let aa = a.replace(/[()]/g, "");
    let ff = f.replace(/[()]/g, "");
    if (aa === '0.5') aa = '1/2';
    if (ff === '0.5') ff = '1/2';
    return aa === ff || aa.includes(ff) || ff.includes(aa);
  }));

  // setup credit on factors present (product expr matches formula ingredients); result label optional to avoid under-credit on natural "1/2 * jp * np * sin(20)"
  if (spec.result) {
    const res = String(spec.result).toLowerCase().replace(/\s/g, '');
    const hasRes = compact.includes(res + '=') || compact.includes('=' + res) || compact.includes(res);
    return hasAll;  // factors sufficient for setup evidence; hasRes not gate
  }
  return hasAll;
}

/**
 * Simple solve-for or substitution relation (e.g. x = expr, side = value / sin).
 * spec: { type: 'solve_relation', variable: string, operators?: string[] }
 */
export function solveRelationEvidence(message, spec = {}) {
  if (!spec || spec.type !== 'solve_relation') return false;
  const compact = compactAlgebraText(message);
  const v = String(spec.variable || '').toLowerCase().replace(/\s/g, '');
  if (!v) return false;
  // Check for var = expr where expr contains at least one known (non-var) factor or trig
  const vEsc = v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const hasAssign = new RegExp('\\b' + vEsc + '\\s*=').test(compact) || compact.includes(v + '=');
  if (!hasAssign) return false;
  // simplistic: if rhs has number or sin/cos/tan or other side, consider valid relation
  const afterEq = compact.split(new RegExp('\\b' + vEsc + '\\s*=\\s*'))[1] || '';
  const hasKnown = /[0-9]/.test(afterEq) || /\b(sin|cos|tan)\b/.test(afterEq) || /[a-z]/.test(afterEq);
  return hasKnown;
}
