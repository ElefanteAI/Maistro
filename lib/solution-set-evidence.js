import { expressionEquivalentEvidence } from './algebraic-equivalence.js';

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function validSpec(spec) {
  if (spec?.type !== 'solution_set' || !Array.isArray(spec.variables)
    || spec.variables.length !== 2 || !Array.isArray(spec.solutions)
    || spec.solutions.length === 0) return null;

  const variables = spec.variables.map(variable => String(variable).toLowerCase());
  if (variables.some(variable => !/^[a-z][a-z0-9_]*$/.test(variable))
    || new Set(variables).size !== variables.length) return null;

  const solutions = spec.solutions.map(solution => (Array.isArray(solution) ? solution.slice() : null));
  if (solutions.some(solution => !solution || solution.length !== variables.length
    || solution.some(value => typeof value !== 'number' || !Number.isFinite(value)))) return null;
  if (solutions.some((solution, index) => solutions.slice(0, index)
    .some(previous => previous.every((value, coordinate) => value === solution[coordinate])))) return null;

  if (spec.tolerance !== undefined && spec.tolerances !== undefined) return null;
  let tolerances;
  if (spec.tolerances !== undefined) {
    if (!Array.isArray(spec.tolerances) || spec.tolerances.length !== variables.length
      || spec.tolerances.some(value => typeof value !== 'number' || !Number.isFinite(value) || value < 0)) return null;
    tolerances = spec.tolerances.slice();
  } else {
    const tolerance = spec.tolerance ?? 0;
    if (typeof tolerance !== 'number' || !Number.isFinite(tolerance) || tolerance < 0) return null;
    tolerances = variables.map(() => tolerance);
  }
  return { variables, solutions, tolerances };
}

function maskRange(text, start, end) {
  return `${text.slice(0, start)}${' '.repeat(end - start)}${text.slice(end)}`;
}

function maskExcludedContexts(raw, variables) {
  let text = String(raw || '');
  const quotePatterns = [/"[^"\n]*"/gu, /“[^”\n]*”/gu, /«[^»\n]*»/gu, /'[^'\n]*'/gu, /‘[^’\n]*’/gu, /`[^`\n]*`/gu];
  for (const pattern of quotePatterns) {
    text = text.replace(pattern, value => (/=|≈|~/.test(value) ? ' '.repeat(value.length) : value));
  }

  // A mathematical clause phrased as a question is not an assertion. Sentence
  // and tuple-clause boundaries keep a later question from erasing an earlier,
  // separately asserted result.
  for (let question = text.search(/[?？]/u); question >= 0; question = text.search(/[?？]/u)) {
    let start = question;
    while (start > 0) {
      const previous = text[start - 1];
      if (previous === ';' || previous === '\n' || previous === '!' || previous === '?' || previous === '？') break;
      if (previous === '.' && !(start > 1 && /\d/.test(text[start - 2]) && /\d/.test(text[start]))) break;
      start--;
    }
    text = maskRange(text, start, question + 1);
  }

  const boundaries = [...text.matchAll(/[;\n!?]|\.(?!\d)/gu)];
  let start = 0;
  let invalidRetraction = false;
  for (const boundary of [...boundaries, { index: text.length, 0: '' }]) {
    const end = boundary.index;
    const clause = text.slice(start, end);
    if (/\b(?:not|never|pas|jamais)\b|\b(?:isn|aren|wasn|weren|doesn|don)['’]t\b|n['’]est|ne\s+sont/iu.test(clause)) {
      const mentionsVariable = variables.some(variable => new RegExp(`(?<![a-z0-9_])${escapeRegex(variable)}(?![a-z0-9_])`, 'iu').test(clause));
      const hasMathematicalRelation = /=|≈|~|:|\b(?:is|est|vaut)\b/iu.test(clause);
      if (mentionsVariable && hasMathematicalRelation && /\d/u.test(clause)) invalidRetraction = true;
      text = maskRange(text, start, end);
    }
    start = end + boundary[0].length;
  }
  return { text, invalidRetraction };
}

function balancedGroup(text, start) {
  if (text[start] !== '(') return null;
  let depth = 0;
  for (let index = start; index < text.length; index++) {
    if (text[index] === '(') depth++;
    if (text[index] !== ')') continue;
    depth--;
    if (depth === 0) return { content: text.slice(start + 1, index), end: index + 1 };
    if (depth < 0) return null;
  }
  return null;
}

function splitTopLevel(text, delimiter) {
  const parts = [];
  let depth = 0;
  let start = 0;
  for (let index = 0; index < text.length; index++) {
    if (text[index] === '(') depth++;
    else if (text[index] === ')') depth--;
    else if (text[index] === delimiter && depth === 0) {
      parts.push(text.slice(start, index));
      start = index + 1;
    }
    if (depth < 0) return null;
  }
  if (depth !== 0) return null;
  parts.push(text.slice(start));
  return parts;
}

function normalizeCoordinate(expression, decimalCommaAllowed) {
  const trimmed = expression.trim();
  if (!trimmed || !/\d/u.test(trimmed)
    || !/^[\s\d.,()+\-*/^×·÷−–—⁰¹²³⁴⁵⁶⁷⁸⁹]+$/u.test(trimmed)) return null;
  if (!decimalCommaAllowed && trimmed.includes(',')) return null;
  return decimalCommaAllowed ? trimmed.replace(/,(?=\d)/g, '.') : trimmed;
}

function parseTuple(text, start, delimiter, arity) {
  const group = balancedGroup(text, start);
  if (!group) return null;
  const parts = splitTopLevel(group.content, delimiter);
  if (!parts || parts.length !== arity) return null;
  const expressions = parts.map(part => normalizeCoordinate(part, delimiter === ';'));
  return expressions.every(Boolean) ? { expressions, end: group.end } : null;
}

function sameVariables(headerVariables, declaredVariables) {
  return headerVariables.length === declaredVariables.length
    && new Set(headerVariables).size === headerVariables.length
    && headerVariables.every(variable => declaredVariables.includes(variable));
}

function parseHeaderTuples(text, declaredVariables) {
  const candidates = [];
  const ranges = [];
  const headerPattern = /\(([^()]*)\)\s*=/gu;
  for (const match of text.matchAll(headerPattern)) {
    const delimiter = match[1].includes(';') && !match[1].includes(',') ? ';'
      : match[1].includes(',') && !match[1].includes(';') ? ',' : null;
    const headerVariables = delimiter ? match[1].split(delimiter).map(value => value.trim().toLowerCase()) : [];
    const identifierHeader = headerVariables.length > 0
      && headerVariables.every(variable => /^[a-z][a-z0-9_]*$/.test(variable));
    if (!identifierHeader) continue;
    if (!sameVariables(headerVariables, declaredVariables)) return { valid: false };

    let cursor = match.index + match[0].length;
    const tuples = [];
    while (true) {
      while (/\s/u.test(text[cursor] || '')) cursor++;
      const tuple = parseTuple(text, cursor, delimiter, declaredVariables.length);
      if (!tuple) return { valid: false };
      const byVariable = Object.fromEntries(headerVariables.map((variable, index) => [variable, tuple.expressions[index]]));
      tuples.push(declaredVariables.map(variable => byVariable[variable]));
      cursor = tuple.end;
      const rest = text.slice(cursor);
      const connector = rest.match(/^\s*(?:(?:or|ou|and|et)\b|;)/iu);
      if (!connector) break;
      cursor += connector[0].length;
      let next = cursor;
      while (/\s/u.test(text[next] || '')) next++;
      if (text[next] !== '(') return { valid: false };
    }
    const trailing = text.slice(cursor);
    if (/^\s*(?:[,+\-−–—*/^×·÷=≈~<>≤≥≠()⁰¹²³⁴⁵⁶⁷⁸⁹\d]|!=|(?:plus|minus|moins|times|fois|divided|divis[ée])\b)/iu.test(trailing)) {
      return { valid: false };
    }
    candidates.push(...tuples);
    ranges.push([match.index, cursor]);
  }
  return { valid: true, candidates, ranges };
}

function assignmentPattern(variables) {
  const alternatives = variables.slice().sort((a, b) => b.length - a.length).map(escapeRegex).join('|');
  return new RegExp(`(?<![a-z0-9_])(${alternatives})(?![a-z0-9_])\\s*(?:=|≈|~|:|\\bis\\b|\\best\\b|\\bvaut\\b)\\s*`, 'giu');
}

function parseLabeledTuples(text, variables) {
  const candidates = [];
  const pattern = assignmentPattern(variables);
  const clauses = text.split(/[;\n]|\.(?!\d)|\b(?:or|ou)\b/iu);
  for (const clause of clauses) {
    const assignments = [...clause.matchAll(pattern)];
    if (assignments.length === 0) continue;
    if (assignments.length !== variables.length) return { valid: false };
    const labels = assignments.map(match => match[1].toLowerCase());
    if (!sameVariables(labels, variables)) return { valid: false };

    const byVariable = {};
    for (let index = 0; index < assignments.length; index++) {
      const assignment = assignments[index];
      let raw = clause.slice(assignment.index + assignment[0].length,
        assignments[index + 1]?.index ?? clause.length);
      if (index < assignments.length - 1) {
        const connector = raw.match(/\s*(?:,|\band\b|\bet\b)\s*$/iu);
        if (!connector) return { valid: false };
        raw = raw.slice(0, raw.length - connector[0].length);
      }
      const expression = normalizeCoordinate(raw.replace(/[!]+\s*$/u, ''), true);
      if (!expression) return { valid: false };
      byVariable[assignment[1].toLowerCase()] = expression;
    }
    candidates.push(variables.map(variable => byVariable[variable]));
  }
  return { valid: true, candidates };
}

function coordinateMatches(expression, expected, absoluteTolerance) {
  const scale = Math.max(1, Math.abs(expected));
  const floatingMargin = Number.EPSILON * Math.max(1, Math.abs(expected), absoluteTolerance);
  return expressionEquivalentEvidence(expression, {
    type: 'expression_equivalence',
    expected: String(expected),
    variables: ['__solution_coordinate__'],
    tolerance: (absoluteTolerance + floatingMargin) / scale,
  });
}

function duplicateCandidate(candidate, prior) {
  return candidate.every((expression, coordinate) => expressionEquivalentEvidence(expression, {
    type: 'expression_equivalence',
    expected: prior[coordinate],
    variables: ['__solution_coordinate__'],
    tolerance: Number.EPSILON,
  }));
}

function hasPerfectMatching(candidates, solutions, tolerances) {
  const adjacency = candidates.map(candidate => solutions.flatMap((solution, solutionIndex) => (
    candidate.every((expression, coordinate) => coordinateMatches(expression, solution[coordinate], tolerances[coordinate]))
      ? [solutionIndex] : []
  )));
  if (adjacency.some(matches => matches.length === 0)) return false;

  const assignedCandidate = Array(solutions.length).fill(-1);
  const visit = (candidateIndex, seen) => adjacency[candidateIndex].some((solutionIndex) => {
    if (seen.has(solutionIndex)) return false;
    seen.add(solutionIndex);
    if (assignedCandidate[solutionIndex] === -1 || visit(assignedCandidate[solutionIndex], seen)) {
      assignedCandidate[solutionIndex] = candidateIndex;
      return true;
    }
    return false;
  });
  return candidates.every((_, candidateIndex) => visit(candidateIndex, new Set()));
}

/**
 * Validate a bounded, explicit, finite two-variable solution set. This function
 * proves only the message's mathematical tuple claim; provenance and graph
 * ownership remain outside this module.
 */
export function solutionSetEvidence(message, spec = {}) {
  const declaration = validSpec(spec);
  if (!declaration || typeof message !== 'string' || !message.trim()) return false;

  const contextual = maskExcludedContexts(message.toLowerCase(), declaration.variables);
  if (contextual.invalidRetraction) return false;
  let active = contextual.text;
  const header = parseHeaderTuples(active, declaration.variables);
  if (!header.valid) return false;
  for (const [start, end] of header.ranges) active = maskRange(active, start, end);

  const labeled = parseLabeledTuples(active, declaration.variables);
  if (!labeled.valid) return false;
  const candidates = [...header.candidates, ...labeled.candidates];
  if (candidates.length !== declaration.solutions.length) return false;

  // Any remaining coordinate-looking tuple is unlabelled or was left behind by
  // malformed syntax, and therefore has no declared variable-order authority.
  if (/\([^()]*\d[^()]*[,;][^()]*\d[^()]*\)/u.test(active)) return false;
  if (candidates.some((candidate, index) => candidates.slice(0, index)
    .some(previous => duplicateCandidate(candidate, previous)))) return false;

  return hasPerfectMatching(candidates, declaration.solutions, declaration.tolerances);
}
