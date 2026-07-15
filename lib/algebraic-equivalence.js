const SUPERSCRIPTS = { '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9' };

function normalize(raw) {
  let text = String(raw || '').toLowerCase().replace(/[−–—]/g, '-').replace(/[×·]/g, '*').replace(/÷/g, '/');
  text = text.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, digits => `^${[...digits].map(d => SUPERSCRIPTS[d]).join('')}`);
  return text.replace(/\s+/g, '');
}

function tokens(raw) {
  const text = normalize(raw);
  const result = [];
  let index = 0;
  while (index < text.length) {
    const rest = text.slice(index);
    const number = rest.match(/^(?:\d+(?:\.\d*)?|\.\d+)/);
    if (number) {
      result.push({ type: 'number', value: Number(number[0]) });
      index += number[0].length;
      continue;
    }
    const identifier = rest.match(/^[a-z][a-z0-9_]*/);
    if (identifier) {
      result.push({ type: 'identifier', value: identifier[0] });
      index += identifier[0].length;
      continue;
    }
    if ('+-*/^()'.includes(text[index])) {
      result.push({ type: text[index], value: text[index] });
      index++;
      continue;
    }
    throw new Error(`unsupported algebra token: ${text[index]}`);
  }
  return result;
}

function evaluate(raw, variables) {
  const input = tokens(raw);
  let position = 0;
  const peek = () => input[position]?.type;
  const take = type => (peek() === type ? input[position++] : null);
  const startsPrimary = type => type === 'number' || type === 'identifier' || type === '(';

  function primary() {
    if (take('+')) return primary();
    if (take('-')) return -primary();
    const number = take('number');
    if (number) return number.value;
    const identifier = take('identifier');
    if (identifier) {
      if (!Object.hasOwn(variables, identifier.value)) throw new Error(`unknown variable: ${identifier.value}`);
      return variables[identifier.value];
    }
    if (take('(')) {
      const value = expression();
      if (!take(')')) throw new Error('missing closing parenthesis');
      return value;
    }
    throw new Error('expected algebraic value');
  }

  function power() {
    const left = primary();
    return take('^') ? left ** power() : left;
  }

  function product() {
    let value = power();
    while (true) {
      if (take('*')) value *= power();
      else if (take('/')) value /= power();
      else if (startsPrimary(peek())) value *= power();
      else return value;
    }
  }

  function expression() {
    let value = product();
    while (true) {
      if (take('+')) value += product();
      else if (take('-')) value -= product();
      else return value;
    }
  }

  const value = expression();
  if (position !== input.length) throw new Error('unexpected trailing algebra');
  return value;
}

function equationParts(raw) {
  const text = String(raw || '').trim();
  if ((text.match(/=/g) || []).length !== 1) return null;
  const [left, right] = text.split('=').map(part => part.trim());
  if (!left || !right) return null;
  const allowed = /^[\s\d.,a-z_()+\-−–—*/^×·÷⁰¹²³⁴⁵⁶⁷⁸⁹]+$/i;
  return allowed.test(left) && allowed.test(right)
    ? [left.replace(/,(?=\d)/g, '.'), right.replace(/,(?=\d)/g, '.')]
    : null;
}

function relationParts(raw) {
  const text = String(raw || '').trim().replace(/≤/g, '<=').replace(/≥/g, '>=');
  const matches = [...text.matchAll(/<=|>=|<|>/g)];
  if (matches.length !== 1) return null;
  const operator = matches[0][0];
  const index = matches[0].index;
  const left = text.slice(0, index).trim();
  const right = text.slice(index + operator.length).trim();
  const allowed = /^[\s\d.,a-z_()+\-−–—*/^×·÷⁰¹²³⁴⁵⁶⁷⁸⁹]+$/i;
  if (!left || !right || !allowed.test(left) || !allowed.test(right)) return null;
  return [left.replace(/,(?=\d)/g, '.'), operator, right.replace(/,(?=\d)/g, '.')];
}

function candidateExpression(message) {
  const text = String(message || '').trim();
  const afterEquality = text.includes('=') ? text.split('=').at(-1).trim() : text;
  if (!/^[\s\d.,a-z_()+\-−–—*/^×·÷⁰¹²³⁴⁵⁶⁷⁸⁹]+$/i.test(afterEquality)) return null;
  return afterEquality.replace(/,(?=\d)/g, '.');
}

export function expressionEquivalentEvidence(message, spec = {}) {
  if (spec?.type !== 'expression_equivalence' || typeof spec.expected !== 'string') return false;
  const candidate = candidateExpression(message);
  if (!candidate) return false;
  const variables = Array.isArray(spec.variables) && spec.variables.length ? spec.variables : ['x'];
  const samples = [2, 3, 5, 7];
  let compared = 0;
  for (let sampleIndex = 0; sampleIndex < samples.length; sampleIndex++) {
    const values = Object.fromEntries(variables.map((name, variableIndex) => [name, samples[(sampleIndex + variableIndex) % samples.length]]));
    try {
      const actual = evaluate(candidate, values);
      const expected = evaluate(spec.expected, values);
      if (!Number.isFinite(actual) || !Number.isFinite(expected)) continue;
      const tolerance = Number(spec.tolerance ?? 1e-8) * Math.max(1, Math.abs(expected));
      if (Math.abs(actual - expected) > tolerance) return false;
      compared++;
    } catch {
      return false;
    }
  }
  return compared >= 3;
}

export function equationEquivalentEvidence(message, spec = {}) {
  if (spec?.type !== 'equation_equivalence' || typeof spec.expected !== 'string') return false;
  const candidate = equationParts(message);
  const expected = equationParts(spec.expected);
  if (!candidate || !expected) return false;
  const variables = Array.isArray(spec.variables) && spec.variables.length ? spec.variables : ['x'];
  const samples = [2, 3, 5, 7, 11];
  let ratio = null;
  let compared = 0;
  for (let sampleIndex = 0; sampleIndex < samples.length; sampleIndex++) {
    const values = Object.fromEntries(variables.map((name, variableIndex) => [name, samples[(sampleIndex + variableIndex) % samples.length]]));
    try {
      const actualResidual = evaluate(candidate[0], values) - evaluate(candidate[1], values);
      const expectedResidual = evaluate(expected[0], values) - evaluate(expected[1], values);
      if (!Number.isFinite(actualResidual) || !Number.isFinite(expectedResidual)) continue;
      if (Math.abs(expectedResidual) < 1e-10) {
        if (Math.abs(actualResidual) > 1e-8) return false;
        continue;
      }
      const currentRatio = actualResidual / expectedResidual;
      if (!Number.isFinite(currentRatio) || Math.abs(currentRatio) < 1e-10) return false;
      if (ratio === null) ratio = currentRatio;
      else if (Math.abs(currentRatio - ratio) > 1e-8 * Math.max(1, Math.abs(ratio))) return false;
      compared++;
    } catch {
      return false;
    }
  }
  return compared >= 3;
}

function relationTruth(parts, values) {
  const left = evaluate(parts[0], values);
  const right = evaluate(parts[2], values);
  if (parts[1] === '<') return left < right;
  if (parts[1] === '<=') return left <= right;
  if (parts[1] === '>') return left > right;
  return left >= right;
}

export function relationEquivalentEvidence(message, spec = {}) {
  if (spec?.type !== 'relation_equivalence' || typeof spec.expected !== 'string') return false;
  const candidate = relationParts(message);
  const expected = relationParts(spec.expected);
  if (!candidate || !expected) return false;
  const variables = Array.isArray(spec.variables) && spec.variables.length ? spec.variables : ['x'];
  if (variables.length !== 1) return false;
  const numericLiterals = `${message} ${spec.expected}`.match(/-?\d+(?:[.,]\d+)?/g) || [];
  const boundaries = numericLiterals.map(value => Number(value.replace(',', '.'))).filter(Number.isFinite);
  const samples = new Set([-20, -10, -5, -3, -2, -1, 0, 1, 2, 3, 5, 10, 20]);
  for (const boundary of boundaries) {
    samples.add(boundary);
    samples.add(boundary - 1e-6);
    samples.add(boundary + 1e-6);
  }
  try {
    for (const value of samples) {
      const assignment = { [variables[0]]: value };
      if (relationTruth(candidate, assignment) !== relationTruth(expected, assignment)) return false;
    }
    return true;
  } catch {
    return false;
  }
}
