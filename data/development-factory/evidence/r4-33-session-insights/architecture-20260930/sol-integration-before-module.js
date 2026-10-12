import { createHash } from 'node:crypto';
import { evaluateMathExpression, expressionEquivalentEvidence } from './algebraic-equivalence.js';

const SAMPLES = [0, 1, -1, 2, 3, -2, 5, 7];
const SAFE_FUNCTIONS = new Set(['sqrt', 'sin', 'cos', 'tan']);
const MATH_START = /[\p{L}\p{N}_([{]/u;

function sha(value) { return createHash('sha256').update(String(value)).digest('hex'); }
function deepFreeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.values(value).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value;
}
function norm(value) {
  const superscripts = { '⁰':'0','¹':'1','²':'2','³':'3','⁴':'4','⁵':'5','⁶':'6','⁷':'7','⁸':'8','⁹':'9' };
  return String(value).replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]+/gu, part => `^${[...part].map(c => superscripts[c]).join('')}`)
    .replace(/[−–—]/gu, '-').replace(/[×·]/gu, '*').replace(/÷/gu, '/');
}
function clauses(message) {
  const result = [];
  const pattern = /[^.!?？;\n]+(?:[.!?？;\n]|$)/gu;
  for (const match of String(message).matchAll(pattern)) {
    const raw = match[0];
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const offset = raw.indexOf(trimmed);
    result.push({ text: trimmed, start: match.index + offset, end: match.index + offset + trimmed.length,
      terminator: raw.slice(trimmed.length + offset).trim() || null });
  }
  return result;
}
function stance(text) {
  if (/["“”‘’]/u.test(text)) return 'reference';
  if (/\b(?:if|suppose|supposing|what if|would|could|might|hypothetically|si|supposons|pourrait|aurait)\b/iu.test(text)) return 'proposed';
  if (/\b(?:not|never|pas|jamais|rather than|instead of)\b/iu.test(text)) return 'retracted';
  return 'adopted';
}
function isSupported(text, variables) {
  const source = norm(text).trim();
  if (!source || source.length > 400) return false;
  if ([...source.matchAll(/\b([a-z][a-z0-9_]*)\s*\(/giu)].some(m => !SAFE_FUNCTIONS.has(m[1].toLowerCase()))) return false;
  try {
    evaluateMathExpression(source, Object.fromEntries(variables.map(name => [name, 2])));
    return true;
  } catch { return false; }
}
function boundaryOkay(rest) {
  const tail = rest.trim();
  if (!tail) return true;
  if (/^(?:here|there|above|below|ici|là|ci-dessus|ci-dessous)\b/iu.test(tail)) return true;
  if (/^[,，]\s*(?:so|therefore|thus|and\s+(?:the|this)|which|because|for\s+(?:the|x\s+term)|soit|donc|ainsi|et\s+(?:le|la)|pour\s+(?:le|la))\b/iu.test(tail)) return true;
  if (/^[,，]\s*(?:[.!?？]|$)/u.test(tail)) return true;
  return /^[,，]\s*(?:the\s+)?(?:given|original|target)\s+(?:expression|quantity)\s+is\b/iu.test(tail);
}
function findExpression(text, variables, mode = 'prefix') {
  const raw = String(text);
  const candidates = [];
  for (let start = 0; start < raw.length; start += 1) {
    if (!MATH_START.test(raw[start])) continue;
    for (let end = raw.length; end > start; end -= 1) {
      let a = start; let b = end;
      while (a < b && /\s/u.test(raw[a])) a += 1;
      while (b > a && /[\s,，:;.!?？]+/u.test(raw[b - 1])) b -= 1;
      if (a >= b) continue;
      const candidate = raw.slice(a, b);
      if (!isSupported(candidate, variables)) continue;
      if (mode === 'prefix' && !boundaryOkay(raw.slice(b))) continue;
      if (mode === 'suffix' && !boundaryOkay(raw.slice(0, a).trimStart().length ? '' : '')) continue;
      candidates.push({ text: candidate, start: a, end: b });
    }
  }
  if (!candidates.length) return null;
  if (mode === 'suffix') return candidates.sort((a, b) => b.end - a.end || (b.end - b.start) - (a.end - a.start))[0];
  return candidates.sort((a, b) => a.start - b.start || (b.end - b.start) - (a.end - a.start))[0];
}
function sourceEquivalent(expression, declaration) {
  return expressionEquivalentEvidence(expression, {
    type: 'expression_equivalence', expected: declaration.source_expression, variables: declaration.variables,
  });
}
function counterexample(expression, source, variables) {
  if (!isSupported(expression, variables) || !isSupported(source, variables)) return null;
  for (let i = 0; i < SAMPLES.length; i += 1) {
    const values = Object.fromEntries(variables.map((name, j) => [name, SAMPLES[(i + j) % SAMPLES.length]]));
    try {
      const claimed = evaluateMathExpression(norm(expression), values);
      const expected = evaluateMathExpression(norm(source), values);
      if (Math.abs(claimed - expected) > 1e-8 * Math.max(1, Math.abs(expected))) {
        return { variable_values: values, claimed_value: claimed, source_value: expected };
      }
    } catch { return null; }
  }
  return null;
}
function copied(expression, history) {
  const compact = norm(expression).replace(/\s+/gu, '').toLowerCase();
  return Boolean(compact && (Array.isArray(history) ? history : []).some(item => item?.role === 'assistant'
    && norm(item.content || '').replace(/\s+/gu, '').toLowerCase().includes(compact)));
}
function record({ message, turn, declaration, span, clause, role, provenance, ownership,
  syntax, assessment, antecedents = [], witness = null }) {
  const rawSpan = message.slice(span.start, span.end);
  const id = sha([turn, declaration?.id, declaration?.source_sha256, span.start, span.end, provenance, rawSpan].join('|'));
  return { id, raw_span: rawSpan, raw_clause: clause, raw_start: span.start, raw_end: span.end,
    role, provenance, ownership, syntax, assessment,
    declaration_id: declaration?.id || null, source_id: declaration?.source_id || null,
    source_sha256: declaration?.source_sha256 || null,
    antecedent_claim_ids: antecedents.map(item => item.id), ...(witness ? { witness } : {}) };
}
function absolute(frame, expression) {
  return { start: frame.start + expression.start, end: frame.start + expression.end };
}

/** Read complete learner expression frames and distinguish source ownership from truth. */
export function assessLearnerMathTurn({ message = '', history = [], locale = 'en', turn = null, declarations = [] } = {}) {
  const raw = String(message);
  const sentenceFrames = clauses(raw);
  const claims = [];
  const normalized = (Array.isArray(declarations) ? declarations : []).map(item => ({
    ...item, variables: Array.isArray(item.variables) && item.variables.length ? item.variables : ['x'],
    source_sha256: item.source_sha256 || sha(item.source_expression || ''),
  }));

  for (const declaration of normalized) {
    const adoptedOperands = [];
    const supportedEquations = [];
    for (const frame of sentenceFrames) {
      const status = frame.terminator === '?' || frame.terminator === '？' ? 'proposed' : stance(frame.text);
      if (status !== 'adopted') continue;

      // An equality owns a result when exactly one complete side is source-equivalent.
      const equals = [...frame.text.matchAll(/=/gu)];
      if (equals.length === 1) {
        const index = equals[0].index;
        const lhsRaw = frame.text.slice(0, index);
        const rhsRaw = frame.text.slice(index + 1);
        const lhs = findExpression(lhsRaw, declaration.variables, 'suffix');
        const rhs = findExpression(rhsRaw, declaration.variables, 'prefix');
        if (lhs && rhs) {
          const lhsSpan = absolute(frame, lhs);
          const rhsSpan = { start: frame.start + index + 1 + rhs.start, end: frame.start + index + 1 + rhs.end };
          const lhsOwned = sourceEquivalent(lhs.text, declaration);
          const rhsOwned = sourceEquivalent(rhs.text, declaration);
          const owned = lhsOwned !== rhsOwned;
          const resultExpr = lhsOwned ? rhs : lhs;
          const resultSpan = lhsOwned ? rhsSpan : lhsSpan;
          const isCopy = copied(resultExpr.text, history);
          const supported = isSupported(lhs.text, declaration.variables) && isSupported(rhs.text, declaration.variables);
          let assessment = 'unknown'; let witness = null;
          if (owned && supported && !isCopy) {
            if (sourceEquivalent(resultExpr.text, declaration)) assessment = 'validated';
            else if (witness = counterexample(resultExpr.text, declaration.source_expression, declaration.variables)) assessment = 'contradicted';
          }
          const claim = record({ message: raw, turn, declaration, span: resultSpan, clause: frame.text,
            role: 'adopted', provenance: isCopy ? 'tutor_supplied' : 'independent',
            ownership: owned ? 'whole_result' : 'intermediate', syntax: supported ? 'supported' : 'unsupported',
            assessment, witness });
          claims.push(claim);

          // Only a mathematically valid, adopted equality may establish an operand.
          const equalityValid = supported && expressionEquivalentEvidence(lhs.text, {
            type: 'expression_equivalence', expected: rhs.text, variables: declaration.variables,
          });
          if (!isCopy && equalityValid) {
            supportedEquations.push({ lhs: lhs.text, rhs: rhs.text, claim, frame });
            adoptedOperands.push({ expression: lhs.text, claim, frame });
            adoptedOperands.push({ expression: rhs.text, claim, frame });
          }
        }
      }

      // Declaration-derived source statement: “the given expression is E”.
      const assignment = frame.text.match(/\b(?:the\s+)?(?:given|original|target)\s+(?:expression|quantity)\s+is\s+(.+)$/iu);
      if (assignment) {
        const local = frame.text.lastIndexOf(assignment[1]);
        const expr = findExpression(assignment[1], declaration.variables, 'prefix');
        if (expr) {
          const span = { start: frame.start + local + expr.start, end: frame.start + local + expr.end };
          const isCopy = copied(expr.text, history);
          const owned = sourceEquivalent(expr.text, declaration);
          const witness = owned || isCopy ? null : counterexample(expr.text, declaration.source_expression, declaration.variables);
          const claim = record({ message: raw, turn, declaration, span, clause: frame.text, role: 'adopted',
            provenance: isCopy ? 'tutor_supplied' : 'independent', ownership: 'whole_result',
            syntax: 'supported', assessment: owned ? 'validated' : witness ? 'contradicted' : 'unknown', witness });
          claims.push(claim);
          if (owned && !isCopy) adoptedOperands.push({ expression: expr.text, claim, frame });
        }
      }

      // Explicit operations have one unique preceding, valid source-linked operand.
      const operation = frame.text.match(/\b(squaring|square|expanding|expand)\s+(?:it|that|this|the\s+(?:product|trinomial|expression))\s+(?:gives|gave|produces|produced|yields|yielded|is)\s+(.+)$/iu);
      if (operation) {
        const resultText = operation[2].trim();
        const local = frame.text.lastIndexOf(operation[2]);
        const resultFrame = findExpression(resultText, declaration.variables, 'prefix');
        const square = /^squar/iu.test(operation[1]);
        const candidates = adoptedOperands.filter(item => item.frame.start < frame.start
          && sourceEquivalent(square ? `(${item.expression})^2` : item.expression, declaration));
        const unique = [...new Map(candidates.map(item => [item.claim.id, item])).values()];
        if (resultFrame) {
          const span = { start: frame.start + local + resultFrame.start, end: frame.start + local + resultFrame.end };
          const isCopy = copied(resultFrame.text, history);
          const owned = unique.length === 1;
          const form = declaration.requirements?.find(item => item.required_form === 'expanded');
          const wholeForm = !form || !/\b(?:term|coefficient)\b/iu.test(frame.text);
          let assessment = 'unknown'; let witness = null;
          if (owned && wholeForm && !isCopy && isSupported(resultFrame.text, declaration.variables)) {
            if (sourceEquivalent(resultFrame.text, declaration)) assessment = 'validated';
            else if (witness = counterexample(resultFrame.text, declaration.source_expression, declaration.variables)) assessment = 'contradicted';
          }
          claims.push(record({ message: raw, turn, declaration, span, clause: frame.text, role: 'adopted',
            provenance: isCopy ? 'tutor_supplied' : 'independent', ownership: owned ? (wholeForm ? 'whole_result' : 'component') : 'unbound',
            syntax: isSupported(resultFrame.text, declaration.variables) ? 'supported' : 'unsupported', assessment,
            antecedents: unique.map(item => item.claim), witness }));
        }
      }

      // Unsupported function calls/tails remain visible as unknown complete claims.
      if (/\b[a-z][a-z0-9_]*\s*\(/iu.test(frame.text)
        && !claims.some(item => item.raw_start <= frame.start && item.raw_end >= frame.end)) {
        claims.push(record({ message: raw, turn, declaration, span: frame, clause: frame.text, role: status,
          provenance: 'unknown', ownership: 'unbound', syntax: 'unsupported', assessment: 'unknown' }));
      }
    }
  }

  const errors = claims.filter(item => item.assessment === 'contradicted' && item.provenance === 'independent'
    && item.ownership === 'whole_result' && item.syntax === 'supported');
  const assessment = { schema: 'maestro.learner-math-assessment.v1', locale, turn,
    claims, observed_errors: errors.map(item => item.id) };
  return deepFreeze(assessment);
}
