import { evaluateMathExpression, expressionEquivalentEvidence, normalizeSpokenOperators } from './algebraic-equivalence.js';
import { resolveQuantityRelations } from './quantity-relations.js';
import { arithmeticRelationEvidence } from './arithmetic-relation-evidence.js';

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function numberMatches(value, expected, tolerance) {
  const actual = Number(String(value).replace(',', '.'));
  return Number.isFinite(actual) && Math.abs(actual - Number(expected)) <= Number(tolerance || 0);
}

function normalizeMath(raw) {
  const superscripts = { '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9' };
  return normalizeSpokenOperators(String(raw || '').toLowerCase())
    .replace(/(?<!\p{L})sur(?!\p{L})/gu, '/')
    .replace(/(?<=[\d)])\s+(?:is|est)(?:\s+(?:indeed|bien))?\s+(?=[-+(.\d])/giu, ' = ')
    .replace(/,(?=\d)/g, '.').replace(/[−–—]/g, '-')
    .replace(/[×·]/g, '*').replace(/÷/g, '/')
    .replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, value => `^${[...value].map(char => superscripts[char]).join('')}`)
    .replace(/π|\bpi\b/gi, `(${Math.PI})`);
}

const NUMBER = String.raw`(?:\d+(?:\.\d+)?|\.\d+)`;
// A quantity can be stated with its calculation (including common trig and
// radical notation). Keep this lexer narrow: only numeric atoms, operators,
// and the bounded functions understood by evaluateMathExpression are admitted.
const NUMERIC_ATOM = String.raw`(?:${NUMBER}|(?:sin|cos|tan|sqrt)\b|[√½])`;
const EXPRESSION = String.raw`[+\-(\s]*${NUMERIC_ATOM}(?:[\d.\s()+\-*/^°]|(?:sin|cos|tan|sqrt)\b|[√½])*`;
const UNIT = String.raw`(?:(?:students?|élèves?|marks?|points?|(?:mm|cm|km|m)(?:\^?[23])?)\s+)?`;
const ARTICLE = String.raw`(?:(?:the|le|la|les)\s+|l['’])?`;

function expectedExpression(expression, claim) {
  const expected = Number(claim.expected);
  try {
    const actual = evaluateMathExpression(expression.trim().replace(/\.$/, ''));
    if (numberMatches(actual, expected, claim.tolerance)) return true;
  } catch {
    // Symbolic expressions continue through the existing equivalence checker.
  }
  return expressionEquivalentEvidence(expression.trim().replace(/\.$/, ''), {
    type: 'expression_equivalence', expected: String(expected),
    tolerance: Math.max(1e-10, Number(claim.tolerance || 0) / Math.max(1, Math.abs(expected))),
  });
}

function followsMathOperand(text) {
  return /(?:[=+\-*/^()\d]|\b(?:plus|minus|moins|times|fois))\s*$/iu.test(text);
}

function unquotedClaims(raw) {
  return String(raw || '').replace(/"[^"\n]*"|“[^”\n]*”|«[^»\n]*»|`[^`\n]*`|(?<!\p{L})'[^'\n]+'(?!\p{L})/gu,
    quoted => ' '.repeat(quoted.length));
}

/** Numerical conclusions under a hypothetical premise are not adopted facts.
 * Filter before clause splitting so a comma/"and" cannot orphan the premise.
 * Independently stated sentences remain available; this is not a general
 * logical implication evaluator. */
export function quantityAssertionText(raw, { includeConditional = false } = {}) {
  const unquoted = unquotedClaims(raw);
  if (includeConditional) return unquoted;
  return unquoted.split(/(?<=[.!?])\s+|\n/u).map(sentence => {
    const conditional = /\b(?:if|unless|suppose|supposing|assuming|hypothetically|si|supposons|supposer|hypothèse)\b|\b(?:en supposant|à condition que|a condition que|à moins que|a moins que)\b/iu.exec(sentence);
    if (!conditional) return sentence;
    // A first-person calculation preface followed by a colon reports the work
    // that follows; it is not a hypothetical premise. Preserve the calculation
    // payload while leaving the framing words out of the claim parser.
    const calculationLead = /^(?:so\s+)?if\s+(?:i|we)\s+(?:run|work\s+through|calculate|check|evaluate|do)\s+(?:the\s+)?(?:numbers|math|calculations?|equations?|values)\s*:\s*/iu.exec(sentence);
    if (calculationLead) return sentence.slice(calculationLead[0].length);
    // Preserve an independently closed assertion before the conditional, but
    // not a result whose premise follows it ("length is 14 if ...").
    const prefixEnd = sentence.lastIndexOf(';', conditional.index) + 1;
    return sentence.slice(0, prefixEnd) + ' '.repeat(sentence.length - prefixEnd);
  }).join('\n');
}

export function assessQuantityClaim(text, claim) {
  const aliases = Array.isArray(claim.aliases) ? claim.aliases : [];
  const clauses = normalizeMath(quantityAssertionText(text)).split(/[;\n]|\.(?!\d)|\b(?:and|et)\b/iu);
  const assertions = [];
  for (const clause of clauses) {
    if (/[?？]/u.test(clause)) continue;
    for (const alias of aliases) {
      const label = `(?<![\\p{L}\\p{N}_])${escapeRegex(alias)}(?![\\p{L}\\p{N}_])`;
      const occurrences = new RegExp(label, 'giu');
      for (const occurrence of clause.matchAll(occurrences)) {
        // An occurrence in "60 - y = 44" is not an isolated claim y = 44.
        // Continue looking: the same clause may subsequently state y = 16.
        if (followsMathOperand(clause.slice(0, occurrence.index))) continue;
        const tail = clause.slice(occurrence.index + occurrence[0].length);
        const denied = tail.match(new RegExp(`^\\s*(?:(?:is|est|=)\\s+(?:not|pas)|(?:isn['’]t|n['’]est\\s+pas))\\s*(${EXPRESSION})`, 'iu'));
        if (denied) {
          // Denying the declared result retracts it. Excluding some other
          // value is neither proof of this result nor a contradiction of it.
          if (expectedExpression(denied[1], claim)) assertions.push(false);
          continue;
        }
        if (/\b(?:not|never|pas|jamais)\b|n['’]est/iu.test(clause)) continue;
        const relation = tail.match(/^\s*(?:(?:[=:≈~]|(?:is|est|vaut|of|de|has|a|makes?|totals?|adds?\s+up\s+to|sums?\s+to|donne(?:nt)?|font|totalise(?:nt)?)\b)\s*)?/iu);
        const afterRelation = tail.slice(relation?.[0].length || 0)
          .replace(/^\s*(?:about|around|approximately|roughly|environ|approximativement)\s+/iu, '');
        const chain = afterRelation.match(new RegExp(`^(${EXPRESSION}(?:\\s*(?:=|≈|~)\\s*${EXPRESSION})*)`, 'u'));
        if (!chain) continue;
        const remaining = afterRelation.slice(chain[0].length);
        // Never accept a numerical prefix of a variable term or an incomplete
        // operation. Unit suffixes are labels, not arithmetic operands.
        const joinedIdentifier = !/\s$/.test(chain[1]) && /^[\p{L}_]/u.test(remaining)
          && !/^(?:mm|cm|km|m)(?:\^?[23])?(?!\p{L})/u.test(remaining);
        const complete = !joinedIdentifier && !/^[=≈+*/^]/.test(remaining.trim())
          && !/^(?:times|fois|plus|minus|moins|over|sur|divided\s+by|multiplied\s+by)\b/iu.test(remaining.trim());
        const parts = chain[1].split(/\s*(?:=|≈|~)\s*/u).filter(Boolean);
        assertions.push(complete && parts.length > 0 && parts.every(part => expectedExpression(part, claim)));
      }
      const before = new RegExp(`(?<![\\p{L}\\p{N}_.])(${EXPRESSION})\\s+${UNIT}(?:(?:=|:|is|est|pour|for|from|on|de|du|dans|à)\\s+)?${ARTICLE}${label}`, 'giu');
      for (const reverse of clause.matchAll(before)) {
        if (/\b(?:not|never|pas|jamais)\b|n['’]est/iu.test(clause)) continue;
        if (followsMathOperand(clause.slice(0, reverse.index))) continue;
        const remaining = clause.slice(reverse.index + reverse[0].length).trimStart();
        if (/^[=+\-*/^(\d]/.test(remaining)) continue;
        assertions.push(expectedExpression(reverse[1], claim));
      }
    }
  }
  // Preserve a named assertion whose value is supplied by a trailing
  // appositive after a conditional aside, e.g. "the total duration ... if ...,
  // which is 250 hours". The condition filter correctly avoids treating the
  // aside as fact, but must not discard the independent value attached to the
  // already-asserted quantity. Hypotheticals beginning with "If ..." have no
  // named assertion before the condition and therefore remain ignored.
  const raw = unquotedClaims(text);
  for (const sentence of raw.split(/(?<=[.!?])\s+|\n/u)) {
    const conditional = /\b(?:if|unless|suppose|supposing|assuming|hypothetically|si|supposons|supposer|hypothèse)\b|\b(?:en supposant|à condition que|a condition que|à moins que|a moins que)\b/iu.exec(sentence);
    if (!conditional) continue;
    const prefix = sentence.slice(0, conditional.index);
    const suffix = sentence.slice(conditional.index + conditional[0].length);
    if (!aliases.some(alias => new RegExp(`(?<![\\p{L}\\p{N}_])${escapeRegex(alias)}(?![\\p{L}\\p{N}_])`, 'iu').test(prefix))) continue;
    const appositive = suffix.match(/^\s*[^,;.!?]{0,100}?,\s*(?:which|that|ce qui|qui)\s+(?:is|was|est|était|represents|means|corresponds to|représente|signifie|correspond à)\s*((?:about\s+|approximately\s+|around\s+|environ\s+)?[-+]?\d+(?:[.,]\d+)?)/iu);
    if (appositive) assertions.push(expectedExpression(appositive[1], claim));
  }
  return { found: assertions.length > 0, valid: assertions.length > 0 && assertions.every(Boolean) };
}

function numericCalculations(raw) {
  const text = normalizeMath(raw)
    .replace(/\b(?:times|fois|multiplied by)\b/gi, '*')
    .replace(/\b(?:plus)\b/gi, '+').replace(/\b(?:minus|moins)\b/gi, '-');
  const candidates = [];
  for (const clause of text.split(/[;\n]|\.(?!\d)/)) {
    if (/[?？]/.test(clause)) continue;
    const match = clause.match(new RegExp(`(${EXPRESSION})\\s*(?:=|≈)\\s*([-+]?${NUMBER})(?![\\d.]|\\s*[+*/^−(\\-])`));
    if (!match || !/[*/^()]|\d\s*[+-]/.test(match[1])) continue;
    candidates.push({ expression: match[1].trim(), result: Number(match[2]) });
  }
  return candidates;
}

function literals(expression) {
  return (expression.match(/\d+(?:\.\d+)?/g) || []).map(Number).sort((a, b) => a - b).join(',');
}

function provesClaimByAuthoredCalculation(claim, calculations, authored) {
  const expected = Number(claim.expected);
  const tolerance = Number(claim.tolerance || 0);
  const expressionSpec = { type: 'expression_equivalence', expected: String(expected), tolerance: Math.max(1e-10, tolerance / Math.max(1, Math.abs(expected))) };
  const sources = authored.filter(source => numberMatches(source.result, expected, tolerance)
    && expressionEquivalentEvidence(source.expression, expressionSpec));
  return calculations.some(calculation => numberMatches(calculation.result, expected, tolerance)
    && expressionEquivalentEvidence(calculation.expression, expressionSpec)
    && sources.some(source => literals(source.expression) === literals(calculation.expression)));
}

/** A named, complete calculation can demonstrate the roles of its operands.
 * Declaration indices supply those roles; matching a result alone cannot. */
function quantityRelationshipProof(message, spec) {
  const text = normalizeMath(quantityAssertionText(message));
  const proven = new Set();
  for (const relation of resolveQuantityRelations(spec)) {
    const indices = [...relation.operandIndices, relation.resultIndex];
    if (indices.some(index => {
      const claim = assessQuantityClaim(text, spec.claims[index]);
      return claim.found && !claim.valid;
    })) continue;
    const resultClaim = spec.claims[relation.resultIndex];
    if (!assessQuantityClaim(text, resultClaim).valid) continue;
    let witnessed = false;
    for (const clause of text.split(/[;\n]|\.(?!\d)|\b(?:and|et)\b/iu)) {
      if (/[?？]/u.test(clause) || /\b(?:not|never|pas|jamais)\b|(?:don|doesn|isn)['’]t|n['’]est/iu.test(clause)) continue;
      for (const alias of resultClaim.aliases) {
        const label = new RegExp(`(?<![\\p{L}\\p{N}_])${escapeRegex(alias)}(?![\\p{L}\\p{N}_])`, 'giu');
        for (const occurrence of clause.matchAll(label)) {
          if (followsMathOperand(clause.slice(0, occurrence.index))) continue;
          const tail = clause.slice(occurrence.index + occurrence[0].length)
            .replace(/^\s*(?:(?:[=:≈~]|(?:is|est|vaut|donne)\b)\s*)?/iu, '');
          const chain = tail.match(new RegExp(`^(${EXPRESSION}(?:\\s*(?:=|≈|~)\\s*${EXPRESSION})+)`, 'u'));
          if (!chain) continue;
          const remaining = tail.slice(chain[0].length).trim();
          if (/^[=≈~+*/^\d(\-]/u.test(remaining)) continue;
          const parts = chain[1].split(/\s*(?:=|≈|~)\s*/u).map(part => part.trim().replace(/\.$/, ''));
          if (!parts.every(part => expectedExpression(part, resultClaim))) continue;
          // Require a complete binary operation, never a suffix of a longer
          // coincident expression. The existing relation matcher owns operand
          // order, commutation and numeric matching after this boundary check.
          const binary = new RegExp(`^[+-]?${NUMBER}\\s*[+*/-]\\s*[+-]?${NUMBER}$`, 'u');
          if (!parts.some(part => binary.test(part) && arithmeticRelationEvidence(`${part} = ${relation.result}`, {
            type: 'arithmetic_relation', operator: relation.operator,
            operands: relation.operands, result: relation.result, tolerance: relation.tolerance,
          }))) continue;
          witnessed = true;
        }
      }
    }
    if (witnessed) indices.forEach(index => proven.add(index));
  }
  return proven;
}

export function quantityClaimsEvidence(message, spec = {}, context = {}) {
  if (spec?.type !== 'quantity_claims' || !Array.isArray(spec.claims) || spec.claims.length === 0) return false;
  const text = quantityAssertionText(message).toLowerCase();
  const calculations = numericCalculations(text);
  const explanations = context.node?.formula_explanation;
  const authored = numericCalculations(typeof explanations === 'string' ? explanations : Object.values(explanations || {}).join('\n'));
  const relationshipProof = quantityRelationshipProof(text, spec);
  return spec.claims.every((claim, index) => {
    const assessment = assessQuantityClaim(text, claim);
    if (assessment.found) return assessment.valid;
    if (relationshipProof.has(index)) return true;
    return spec.claims.filter(other => numberMatches(other.expected, claim.expected, claim.tolerance)).length === 1
      && provesClaimByAuthoredCalculation(claim, calculations, authored);
  });
}

/** Reduce already scoped, independent learner messages into declared component
 * evidence. This is a read-only projection, not a second session ledger. A
 * later explicit contradiction replaces earlier proof until corrected by new
 * independent work. Missing/quoted statements do not manufacture evidence. */
export function quantityClaimSequence(messages, spec = {}, context = {}) {
  if (spec.type !== 'quantity_claims' || !Array.isArray(spec.claims) || !spec.claims.length) return [];
  const states = spec.claims.map(() => 'missing');
  for (const message of messages || []) {
    const relationshipProof = quantityRelationshipProof(message, spec);
    for (const [index, claim] of spec.claims.entries()) {
      const assessment = assessQuantityClaim(message, claim);
      if (assessment.found) states[index] = assessment.valid ? 'verified' : 'conflicted';
      else if (relationshipProof.has(index)) states[index] = 'verified';
      else if (quantityClaimsEvidence(message, { ...spec, claims: [claim] }, context)
        && spec.claims.filter(other => numberMatches(other.expected, claim.expected, claim.tolerance)).length === 1) {
        states[index] = 'verified';
      }
    }
  }
  return states;
}
