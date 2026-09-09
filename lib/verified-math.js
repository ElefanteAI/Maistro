import { algebraicEvidenceClaims, evaluateMathExpression, normalizeSpokenOperators } from './algebraic-equivalence.js';
import { evidenceValidationSpecs } from './evidence-validator-registry.js';
import { pick } from './i18n.js';
import { normalizeUnicode } from './matching.js';
import { numericValueNegatedNear } from './numeric-result-evidence.js';

// Opt-in delivery protection, never learner evidence/progression authority.
export const verifiedMathEnabled = () => process.env.MAESTRO_VERIFIED_MATH === 'true';

export function buildMathReference(cart, session, activeStepId, locale = 'en') {
  const variables = {}, conflicted = new Set();
  const nodes = Object.entries(cart?.concepts || {}).filter(([id]) => id === activeStepId || session?.conceptStates?.[id] === 'LIT');
  for (const [id, node] of nodes) {
    if (session?.conceptStates?.[id] !== 'LIT') continue;
    for (const spec of evidenceValidationSpecs(node)) {
      for (const claim of spec.type === 'quantity_claims' ? spec.claims : []) {
        for (const alias of claim.aliases || []) {
          if (!/^[a-z]$/.test(alias) || !Number.isFinite(claim.expected)) continue;
          if (Object.hasOwn(variables, alias) && variables[alias] !== claim.expected) conflicted.add(alias);
          if (!conflicted.has(alias)) variables[alias] = claim.expected;
        }
      }
    }
  }
  for (const alias of conflicted) delete variables[alias];
  const expressions = new Set();
  const add = expression => {
    expression = String(expression).trim().replace(/,(?=\d)/g, '.');
    if (!expression || expression.length > 160) return;
    // Do not turn ambiguous prose shorthand a/5x into a calculator fact.
    if (/\/\s*\d+(?:\.\d+)?\s*[a-z]/i.test(expression)) return;
    try { evaluateMathExpression(expression, { x: 2, ...variables }); expressions.add(expression); } catch {}
  };
  const texts = [pick(cart?.problem_text, locale).value, pick(cart?.diagram?.description, locale).value];
  for (const [, node] of nodes) {
    texts.push(pick(node.formula_explanation, locale).value);
    for (const spec of evidenceValidationSpecs(node)) {
      if (['expression_equivalence', 'equation_equivalence'].includes(spec.type)) String(spec.expected).split('=').forEach(add);
    }
  }
  for (const text of texts.filter(Boolean)) {
    for (const claim of algebraicEvidenceClaims(text, { variables: ['x', ...Object.keys(variables)] }, { learnerCandidate: true })) {
      claim.text.split(/=|≈/).forEach(add);
    }
  }
  for (const expression of [...expressions]) {
    for (const literal of expression.match(/\d+(?:\.\d+)?/g) || []) add(literal);
  }
  const tolerances = nodes.flatMap(([, node]) => node.numeric_validation
    ? [{ value: Number(node.numeric_validation.expected), tolerance: Number(node.numeric_validation.tolerance ?? 0.01) }] : []);
  return { variables, tolerances, sources: [...expressions].map(expression => ({ expression })) };
}

export function verifiedMathPrompt(reference) {
  const calculations = reference.sources.filter(x => /[+*/^]|\d\s*x/.test(x.expression)).flatMap(source => {
    try { return [`${source.expression} = ${Number(evaluateMathExpression(source.expression, reference.variables).toPrecision(12))}`]; }
    catch { return []; }
  });
  return `\nSERVER-CHECKED MATHEMATICS (teacher reference, NOT learner evidence):
Verified variables: ${JSON.stringify(reference.variables)}
${calculations.join('\n')}
Use these checked values instead of guessing intermediate arithmetic, even inside a question. Preserve the same quantities across substitutions; a derived quantity is not the original variable. Follow a learner's valid alternative solution route. Check each transformation, not only the final result. Do not disclose unearned answers or demand that the learner repeat a supplied result. Write normal teaching prose, not JSON or an internal calculation protocol.\n`;
}

// Bounded written-number/source checks complement complete-equation validation.
// They do NOT prove arbitrary prose, formula selection, or learner mastery.
export function validateNaturalMath(text, reference, locale = 'en') {
  // Ordinary prose such as "one fraction" is not a numerical assertion.
  const raw = normalizeSpokenOperators(normalizeUnicode(String(text || '').replace(/\*\*/g, '')).toLowerCase());
  const known = [];
  for (const source of reference.sources) {
    try { known.push(evaluateMathExpression(source.expression, reference.variables)); } catch {}
  }
  const supported = value => known.some(x => Math.abs(x - value) <= 0.01)
    || (reference.tolerances || []).some(x => Math.abs(x.value - value) <= x.tolerance);
  const protectedSpans = [];
  for (const claim of algebraicEvidenceClaims(raw, { variables: ['x', ...Object.keys(reference.variables)] }, { learnerCandidate: true })) {
    const parts = claim.text.split('=');
    let groundedEquality = false;
    try {
      const values = parts.map(part => evaluateMathExpression(part, reference.variables));
      groundedEquality = parts.length > 1 && values.every(value => Math.abs(value - values[0]) < 1e-8)
        && [...parts[0].matchAll(/\d+(?:[.,]\d+)?/g)].every(match => supported(Number(match[0].replace(',', '.'))));
    } catch {}
    for (const expression of parts) {
      try {
        if (!groundedEquality && !supported(evaluateMathExpression(expression, reference.variables))) continue;
        const literal = expression.trim();
        for (let index = raw.indexOf(literal); index >= 0; index = raw.indexOf(literal, index + literal.length)) {
          protectedSpans.push([index, index + literal.length]);
        }
      } catch {}
    }
  }
  for (const match of raw.matchAll(/[-+]?\d+(?:[.,]\d+)?/g)) {
    const value = Number(match[0].replace(',', '.'));
    if (supported(value) || protectedSpans.some(([start, end]) => match.index >= start && match.index + match[0].length <= end)
      || numericValueNegatedNear(raw, match.index)) continue;
    return { ok: false, reason: `The number ${match[0]} has no verified source or calculation in this reply. Reuse the server-checked expression/value, not a guessed intermediate.` };
  }
  return { ok: true, reply: text };
}
