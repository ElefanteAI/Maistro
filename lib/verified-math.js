import { algebraicEvidenceClaims, evaluateMathExpression, expressionEquivalentEvidence } from './algebraic-equivalence.js';
import { evidenceValidationSpecs } from './evidence-validator-registry.js';
import { pick } from './i18n.js';

// An opt-in delivery contract, NOT a new evidence/progression authority.
export const verifiedMathEnabled = () => process.env.MAESTRO_VERIFIED_MATH === 'true';

export function buildMathReference(cart, session, activeStepId, locale = 'en') {
  const variables = {};
  const nodes = Object.entries(cart?.concepts || {}).filter(([id]) => id === activeStepId || session?.conceptStates?.[id] === 'LIT');
  for (const [id, node] of nodes) {
    if (session?.conceptStates?.[id] !== 'LIT') continue;
    for (const spec of evidenceValidationSpecs(node)) {
      for (const claim of spec.type === 'quantity_claims' ? spec.claims : []) {
        for (const alias of claim.aliases || []) {
          if (/^[a-z]$/.test(alias) && Number.isFinite(claim.expected)) variables[alias] = claim.expected;
        }
      }
    }
  }
  const expressions = new Set();
  const add = expression => {
    expression = String(expression).trim().replace(/,(?=\d)/g, '.');
    if (!expression || expression.length > 160) return;
    try { evaluateMathExpression(expression, { x: 2, ...variables }); expressions.add(expression); } catch { /* unsupported declaration is not calculation authority */ }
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
  return { variables, sources: [...expressions].map((expression, index) => ({ id: `r${index}`, expression })) };
}

export function verifiedMathPrompt(reference) {
  return `\nVERIFIED MATHEMATICS DELIVERY — overrides plain-text output format only:
Return JSON: {"reply":"Natural teaching with [[a]] placeholders, ending in one question?","math":[{"id":"a","source":"r0","form":"expression"}]}.
All written numbers, fractions and symbolic calculations in reply MUST use math placeholders. Do not calculate numbers in prose or spell out numerical calculations to evade this rule. Ordinary conceptual explanation remains natural prose. A math-free explanation uses math:[].
Each math entry references one SOURCE below. form:"expression" shows it (or the final step); form:"value" asks the server to calculate it; form:"steps" shows an equality chain. You may provide steps:["equivalent expression",...]. EVERY step must equal the source; never invent an intermediate numerator or operand. The server, not your prediction, supplies calculated values. For a new numeric product, use an equivalent transformation of its source expression, form:"expression".
Do not disclose unearned results or demand repetition of work. You may explain the mathematics in words before one manageable next question. Source values are teacher reference, not learner evidence.
AVAILABLE VERIFIED VARIABLE VALUES: ${JSON.stringify(reference.variables)}
SOURCES: ${JSON.stringify(reference.sources)}\n`;
}

export function renderVerifiedMath(raw, reference) {
  const reject = reason => ({ ok: false, reason, reply: '' });
  let envelope;
  try { envelope = JSON.parse(String(raw).replace(/^\s*```(?:json)?\s*|\s*```\s*$/g, '')); } catch { return reject('Return the required JSON reply and math array.'); }
  if (!envelope || typeof envelope.reply !== 'string' || !Array.isArray(envelope.math) || envelope.math.length > 12 || envelope.reply.length > 1800) return reject('Invalid reply envelope.');
  const prose = envelope.reply.replace(/\[\[[a-z][a-z0-9]*\]\]/g, '').replace(/\*\*/g, '');
  if (/[\d=+×÷^*/]|[⁰¹²³⁴⁵⁶⁷⁸⁹]/.test(prose)) return reject('Numbers and calculations must use verified math slots, not free text.');
  const rendered = new Map();
  for (const item of envelope.math) {
    if (!item || !/^[a-z][a-z0-9]*$/.test(item.id) || rendered.has(item.id) || !['expression', 'value', 'steps'].includes(item.form)) return reject('Invalid or duplicate math slot.');
    const source = reference.sources.find(x => x.id === item.source);
    if (!source) return reject('Unknown mathematical source.');
    const steps = item.steps ?? [];
    if (!Array.isArray(steps) || steps.length > 6) return reject('Invalid calculation steps.');
    let sourceValue;
    try { sourceValue = evaluateMathExpression(source.expression, reference.variables); } catch { /* symbolic source */ }
    for (const step of steps) {
      if (typeof step !== 'string' || step.length > 160) return reject('Invalid mathematical transformation.');
      let equivalent = false;
      try {
        evaluateMathExpression(step, { x: 2, ...reference.variables });
        equivalent = sourceValue !== undefined
          ? Math.abs(evaluateMathExpression(step, reference.variables) - sourceValue) <= 1e-8
          : expressionEquivalentEvidence(step, { type: 'expression_equivalence', expected: source.expression, variables: ['x', ...Object.keys(reference.variables)] });
      } catch { /* invalid or non-finite */ }
      if (!equivalent) return reject(`Invalid transformation of ${source.expression}; re-use that source without guessed intermediate steps.`);
    }
    if (item.form === 'value' && sourceValue === undefined) return reject('Variable value is not yet verified; show the expression instead.');
    const value = item.form === 'value' ? String(Number(sourceValue.toPrecision(12)))
      : item.form === 'steps' ? [source.expression, ...steps].join(' = ')
        : steps.at(-1) || source.expression;
    rendered.set(item.id, value);
  }
  const used = new Set();
  let missing = false;
  const reply = envelope.reply.replace(/\[\[([a-z][a-z0-9]*)\]\]/g, (_, id) => {
    if (!rendered.has(id)) { missing = true; return ''; }
    used.add(id); return rendered.get(id);
  });
  if (missing || used.size !== rendered.size || /\[\[|\]\]/.test(reply)) return reject('Unbound or unused math slot.');
  return { ok: true, reply };
}
