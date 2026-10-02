const SUPERSCRIPTS = { '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9' };

function normalize(raw) {
  let text = String(raw || '').toLowerCase().replace(/[−–—]/g, '-').replace(/[×·]/g, '*').replace(/÷/g, '/');
  text = text.replace(/\[/g, '(').replace(/\]/g, ')');
  // Bounded calculator notation used in Secondary mathematics. Normalize only
  // explicit numeric-angle shorthand; function and radical evaluation stays
  // in the parser below (never JavaScript eval).
  text = text.replace(/½/g, '0.5*').replace(/√/g, 'sqrt')
    .replace(/(?<![a-z_])(?:sin|cos|tan)\s*(\d+(?:\.\d+)?)\s*°?/gu, (match, angle) => `${match.match(/(?:sin|cos|tan)/u)[0]}(${angle})`)
    .replace(/°/g, '');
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
    const number = take('number');
    if (number) return number.value;
    const identifier = take('identifier');
    if (identifier) {
      if (peek() === '(' && ['sqrt', 'sin', 'cos', 'tan'].includes(identifier.value)) {
        take('(');
        const argument = expression();
        if (!take(')')) throw new Error('missing function closing parenthesis');
        if (identifier.value === 'sqrt') return Math.sqrt(argument);
        if (identifier.value === 'sin') return Math.sin(argument * Math.PI / 180);
        if (identifier.value === 'cos') return Math.cos(argument * Math.PI / 180);
        if (identifier.value === 'tan') return Math.tan(argument * Math.PI / 180);
        throw new Error(`unsupported math function: ${identifier.value}`);
      }
      if (identifier.value === 'pi') return Math.PI;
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
    return take('^') ? left ** unary() : left;
  }

  function unary() {
    if (take('+')) return unary();
    if (take('-')) return -unary();
    return power();
  }

  function product() {
    let value = unary();
    while (true) {
      if (take('*')) value *= unary();
      else if (take('/')) value /= unary();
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

// Calculation service for tutor delivery. Uses the existing bounded grammar,
// never JavaScript eval; callers cannot inject functions or property access.
export function evaluateMathExpression(raw, variables = {}) {
  if (typeof raw !== 'string' || raw.length > 400) throw new Error('unsupported calculation');
  const value = evaluate(raw, variables);
  if (!Number.isFinite(value)) throw new Error('non-finite calculation');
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

// Spoken notation is translated into the same tokens as written notation;
// it does not choose an authored phrase or bypass evaluation of the full claim.
export function normalizeSpokenOperators(text) {
  return text
    .replace(/(?<!\p{L})(?:(?:is\s+)?equal\s+to|equals?|(?:est\s+)?[ée]gal(?:e)?\s+[àa]|[ée]gale(?:nt)?)(?!\p{L})/gu, '=')
    .replace(/(?<!\p{L})(?:multiplied\s+by|times|multipli[ée]e?\s+par|fois)(?!\p{L})/gu, '*')
    .replace(/(?<!\p{L})(?:divided\s+by|divis[ée]e?\s+par)(?!\p{L})/gu, '/')
    .replace(/(?<!\p{L})plus(?!\p{L})/gu, '+')
    .replace(/(?<!\p{L})(?:minus|moins)(?!\p{L})/gu, '-')
    .replace(/(?<!\p{L})(?:squared|au\s+carr[ée]|carr[ée])(?!\p{L})/gu, '^2')
    .replace(/(?<!\p{L})(?:cubed|au\s+cube)(?!\p{L})/gu, '^3');
}

export function normalizeMathEvidenceText(message, variables, locale = 'en') {
  return normalizeSpokenOperators(String(message || '').toLowerCase()).replace(/[−–—]/g, '-').replace(/[×·]/g, '*').replace(/÷/g, '/')
    .replace(/\[/g, '(').replace(/\]/g, ')')
    .replace(/≤/g, '<=').replace(/≥/g, '>=')
    .replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, digits => `^${[...digits].map(d => SUPERSCRIPTS[d]).join('')}`)
    .replace(locale === 'fr' ? /$^/g : /(?<!\d)(\d{1,3}(?:,\d{3})+)(?!\d)/g, whole => whole.replace(/,/g, ''))
    // Short comma decimals occur in source-authored French working even when
    // the direct validator is called without a locale. Three-digit groups were
    // already handled above; leave comma-separated lists outside this grammar.
    .replace(/(\d),(\d{1,2})(?!\d)/g, '$1.$2')
    // Plain-text student input uses x2 for x². Resolve that notation only for
    // declared one-letter variables; never reinterpret a declared name x2.
    // This shared view also supplies provenance and disclosure checks.
    .replace(/(?<![\p{L}_])([a-z])(\d+)(?![\p{L}\p{N}_])/gu, (whole, variable, exponent) =>
      variables.includes(variable) && !variables.includes(whole) ? `${variable}^${exponent}` : whole);
}

/** Classify whether a complete remainder is safe to treat as prose framing. */
function classifyCoverageView(text, variables) {
  const declared = new Set(variables.map(variable => normalize(String(variable))));
  let mathematical = false;
  for (const match of text.matchAll(/\s+|[\p{L}][\p{L}\p{N}]*|\d+(?:\.\d*)?|\.\d+|[\s\S]/gu)) {
    const token = match[0];
    if (/^\s+$/u.test(token)) continue;
    if (/\p{N}/u.test(token)) { mathematical = true; continue; }
    if (/^[\p{L}][\p{L}\p{N}]*$/u.test(token)) {
      if (declared.has(normalize(token))) mathematical = true;
      continue;
    }
    if ('+-*/^()'.includes(token)) { mathematical = true; continue; }
    return { kind: 'ambiguous', token };
  }
  return { kind: mathematical ? 'mathematical' : 'prose' };
}

export function classifyMathematicalCoverage(raw, variables = [], locale = 'en') {
  const rawCoverage = classifyCoverageView(String(raw ?? '').toLowerCase(), variables);
  const normalizedCoverage = classifyCoverageView(normalizeMathEvidenceText(raw, variables, locale), variables);
  if (rawCoverage.kind === 'ambiguous') return rawCoverage;
  if (normalizedCoverage.kind === 'ambiguous') return normalizedCoverage;
  if (rawCoverage.kind === 'mathematical' || normalizedCoverage.kind === 'mathematical') {
    return { kind: 'mathematical' };
  }
  return { kind: 'prose' };
}

/** Classify only the original surface, without spoken-operator normalization. */
export function classifyOriginalSurfaceCoverage(raw, variables = []) {
  return classifyCoverageView(String(raw ?? '').toLowerCase(), variables);
}

// Keep each complete mathematical span: prose may surround an assertion, but an
// operator or an unknown mathematical variable must never truncate it to a
// correct prefix. Only whole-word identifiers are recognized, not letters in prose.
function mathStatements(message, variables, { learnerCandidate = false, recognizedIdentifiers = [], locale = 'en' } = {}) {
  const text = normalizeMathEvidenceText(message, variables, locale);
  const statements = [];
  // A subsequent question must not erase an earlier assertion (the same parser
  // is used to detect tutor disclosure). Decimal points are not sentence breaks.
  const assertions = text.split(/\r?\n/).flatMap(line => line.split(';'))
    .flatMap(segment => segment.split(/(?<=[.!?？])(?:\s+|$)/))
    .filter(sentence => learnerCandidate || !/[?？]$/.test(sentence.trim()));
  for (const line of assertions) {
    if (/\b(?:not|never|pas|jamais)\b|n['’]est/u.test(line)) continue;
    const label = line.match(/^\s*([^:]+):\s*(.*)$/);
    const coefficient = label && (variables.some(variable => new RegExp(`^${variable}(?:\\^\\d+)?$`).test(label[1].trim()))
      ? label[1].trim() : /^(?:constant|constante)$/.test(label[1].trim()) ? '1' : null);
    const body = label ? label[2] : line;
    // A prose word with an internal apostrophe is one lexeme, not a foreign
    // mathematical variable made from its suffix (for example the s in that's).
    const lexemes = body.match(/\d+(?:\.\d+)?|\.\d+|[\p{L}_][\p{L}\p{N}_]*(?:['’][\p{L}\p{N}_]+)*|\s+|./gu) || [];
    let span = '';
    const flush = () => {
      const value = span.trim();
      if (value.startsWith('=')) {
        // A leading equals sign on a new math line continues the preceding
        // expression. A prose label such as "product = -8" is not that line.
        if (/^\s*=/.test(body)) {
          if (statements.length) statements.at(-1).text += value;
          else statements.push({ text: value, coefficient });
        }
        span = '';
        return;
      }
      if (value && (/[=+*/^()<>±]/.test(value) || /\d\s*-/.test(value)
        || normalize(body) === normalize(value) || variables.some(variable => new RegExp(`\\d${variable}\\b`).test(value)))) {
        statements.push({ text: value, coefficient });
      }
      span = '';
    };
    for (const lexeme of lexemes) {
      if (/^\s+$/.test(lexeme) || /^(?:\d+(?:\.\d+)?|\.\d+)$/.test(lexeme)
        || /^[=+*/^()<>±-]$/.test(lexeme) || variables.includes(lexeme)
        || recognizedIdentifiers.includes(lexeme) || /^[a-z]$/.test(lexeme)) span += lexeme;
      else flush();
    }
    flush();
  }
  return statements;
}

function expressionSyntaxKey(expression, variables) {
  try {
    // Validate syntax with the existing evaluator; this is not a mathematical
    // equivalence key. A new expansion must not become a copy of its factors.
    evaluate(expression, Object.fromEntries(variables.map(name => [name, 2])));
    let input = tokens(expression);
    // Parentheses enclosing the entire claim are presentation, not a new
    // operation. Keep every internal precedence-bearing group intact.
    while (input[0]?.type === '(' && input.at(-1)?.type === ')') {
      let depth = 0;
      const closesAtEnd = input.every((token, index) => {
        if (token.type === '(') depth++;
        if (token.type === ')') depth--;
        return depth > 0 || index === input.length - 1;
      });
      if (!closesAtEnd) break;
      input = input.slice(1, -1);
    }
    const canonical = [];
    for (const token of input) {
      const previous = canonical.at(-1);
      if (previous && ['number', 'identifier', ')'].includes(previous.type)
        && ['number', 'identifier', '('].includes(token.type)) canonical.push({ type: '*', value: '*' });
      canonical.push(token);
    }
    return `expression:${canonical.map(token => token.value).join('')}`;
  } catch {
    return null;
  }
}

/** Parsed source views for provenance and learner candidates. Original text and
 * history are never changed. Strict tutor-assertion parsing remains the default. */
export function algebraicEvidenceClaims(message, spec = {}, options = {}) {
  const variables = Array.isArray(spec.variables) && spec.variables.length ? spec.variables : ['x'];
  const functionName = typeof spec.function_binding?.name === 'string'
    ? normalize(spec.function_binding.name) : null;
  return mathStatements(message, variables, {
    ...options,
    recognizedIdentifiers: functionName ? [functionName] : [],
  }).map(statement => {
    const sides = statement.text.split(/<=|>=|=|<|>/);
    const operators = statement.text.match(/<=|>=|=|<|>/g) || [];
    const parts = sides.map(side => expressionSyntaxKey(side, variables));
    let fingerprint = null;
    if (parts.every(Boolean)) {
      fingerprint = parts.length === 1 ? parts[0]
        : operators.length === 1 && operators[0] === '=' ? `equation:${[...parts].sort().join('=')}`
          : `relation:${parts.map((part, index) => `${part}${operators[index] || ''}`).join('')}`;
    }
    return { text: statement.text, fingerprint, parts: parts.filter(Boolean) };
  });
}

// Tutor arithmetic checks need absolute rounding tolerance, not the relative
// equivalence tolerance used for symbolic learner evidence. Reuse the safe
// evaluator on complete numeric sides; never extract a binary suffix.
export function falseNumericEqualityValues(message, absoluteTolerance = 0.01, locale = 'en') {
  const source = String(message || '');
  const safelyEvaluatedApproximationChunks = [];
  const approximationMismatches = [];
  for (const line of source.split('\n')) {
    const chunks = line.split(/(?<=[!?]|(?<!\d)\.\s)|,(?=\s*(?:(?:and|et|then|so|therefore|donc|puis)\s+)?[\p{L}]{1,12}\s*=)/iu);
    for (const chunk of chunks) {
      if (!chunk.includes('≈')) continue;
      const body = chunk.replace(/^\s*(?:(?:and|et|then|so|therefore|donc|puis)\s+)?[\p{L}]{1,12}\s*(?:=|≈)\s*/iu, '');
      const parts = body.split('≈').map(part => part.trim().replace(/[.!?]\s*$/u, ''));
      const expressions = parts.map(part => part
        .replace(/\s*(?:(?:mm|cm|km|m)(?:²|³|\^?[23])?)\s*$/iu, '')
        .trim());
      let values;
      try {
        values = expressions.map(expression => evaluateMathExpression(expression));
      } catch {
        continue;
      }
      if (values.some(value => !Number.isFinite(value))) continue;
      safelyEvaluatedApproximationChunks.push(chunk);
      for (let index = 1; index < values.length; index += 1) {
        if (Math.abs(values[index - 1] - values[index]) > absoluteTolerance) {
          approximationMismatches.push(values[index - 1], values[index]);
        }
      }
    }
  }

  const legacySource = safelyEvaluatedApproximationChunks.reduce((text, chunk) => text.replace(chunk, ' '), source);
  let normalized = legacySource.replace(/≈/g, '=')
    // Short comma fractions occur in both language views of worked arithmetic.
    // Keep three-digit comma groups for the locale-aware parser below.
    .replace(/(?<=\d),(?=\d{1,2}(?!\d))/gu, '.')
    .replace(/(\d|\))\s*x\s*(?=\d|\()/gi, '$1 * ')
    .replace(/^\s*(?:[*•]|\d+[.)])\s+/gm, '');
  // Square root is a supported numeric operation for explicit arithmetic
  // checking. Expand only the known function using balanced parentheses;
  // other function calls remain symbolic below and cannot be evaluated as a
  // numeric prefix (for example, sin(A) in a geometry formula).
  for (let pass = 0; pass < 8; pass += 1) {
    const match = /\bsqrt\s*\(/iu.exec(normalized);
    if (!match) break;
    const open = match.index + match[0].lastIndexOf('(');
    let depth = 1;
    let close = open + 1;
    for (; close < normalized.length && depth > 0; close += 1) {
      if (normalized[close] === '(') depth += 1;
      else if (normalized[close] === ')') depth -= 1;
    }
    if (depth !== 0) break;
    const argument = normalized.slice(open + 1, close - 1);
    normalized = `${normalized.slice(0, match.index)}(${argument})^0.5${normalized.slice(close)}`;
  }
  // In worked calculations, a short quantity label may precede the numeric
  // chain (for example `DP = sqrt(...) = ...`). The label is not part of the
  // arithmetic expression; remove only that line-leading assignment prefix.
  normalized = normalized.replace(/^\s*[\p{L}]{1,4}\s*=\s*(?=\(|\d)/gmu, '');
  // Unknown function calls remain symbolic; dropping their identifier would
  // turn a partial prefix (81 = 274 - 210cos(A)) into false numeric arithmetic.
  const text = normalized.replace(/[\p{L}_][\p{L}\p{N}_]*(?=\()/gu, 'x');
  // Inspect each row independently so a final question does not erase the
  // preceding worked equations in a Markdown list.
  const mismatches = [];
  for (const line of text.split('\n')) {
    for (const statement of mathStatements(line, [], { locale })) {
      if (/[<>]/.test(statement.text)) continue;
      const sides = statement.text.split('=');
      for (let index = 1; index < sides.length; index++) {
        const pair = sides.slice(index - 1, index + 1);
        if (!pair.every(side => /^[\s\d.()+*/^\-]+$/.test(side))) continue;
        try {
          const [left, right] = pair.map(side => evaluate(side, {}));
          if (!Number.isFinite(left) || !Number.isFinite(right)
            || Math.abs(left - right) > absoluteTolerance) mismatches.push(left, right);
        } catch {
          // Unsupported/incomplete syntax is not proof of a false equation.
        }
      }
    }
  }
  return [...approximationMismatches, ...mismatches];
}

export function hasFalseNumericEquality(message, absoluteTolerance = 0.01, locale = 'en') {
  return falseNumericEqualityValues(message, absoluteTolerance, locale).length > 0;
}

function equivalentExpressions(candidate, expectedExpression, variables, toleranceValue) {
  const samples = [2, 3, 5, 7];
  let compared = 0;
  for (let sampleIndex = 0; sampleIndex < samples.length; sampleIndex++) {
    const values = Object.fromEntries(variables.map((name, variableIndex) => [name, samples[(sampleIndex + variableIndex) % samples.length]]));
    try {
      const actual = evaluate(candidate, values);
      const expected = evaluate(expectedExpression, values);
      if (!Number.isFinite(actual) || !Number.isFinite(expected)) continue;
      const tolerance = Number(toleranceValue ?? 1e-8) * Math.max(1, Math.abs(expected));
      if (Math.abs(actual - expected) > tolerance) return false;
      compared++;
    } catch {
      return false;
    }
  }
  return compared >= 3;
}

function statementVariableScope(statement, variables) {
  const identifiers = normalize(statement).match(/[a-z][a-z0-9_]*/g) || [];
  const declared = new Set(variables);
  return {
    hasDeclared: identifiers.some(identifier => declared.has(identifier)),
    hasForeign: identifiers.some(identifier => !declared.has(identifier)),
  };
}

function declaredFunctionSubject(spec) {
  const binding = spec?.function_binding;
  if (!binding || typeof binding.name !== 'string' || typeof binding.argument !== 'string') return null;
  return normalize(`${binding.name}(${binding.argument})`);
}

function expressionEvidenceResult(message, spec = {}) {
  if (spec?.type !== 'expression_equivalence' || typeof spec.expected !== 'string') {
    return { matches: false, hasRequiredFormClaim: false };
  }
  const variables = Array.isArray(spec.variables) && spec.variables.length ? spec.variables : ['x'];
  const functionSubject = declaredFunctionSubject(spec);
  const functionName = functionSubject ? normalize(spec.function_binding.name) : null;
  // Quoted math remains reference material for every evidence type, not only
  // authored function bindings. It must not become an adopted learner claim.
  const evidenceMessage = String(message || '').replace(/"[^"\r\n]*"|“[^”\r\n]*”/gu, ' ');
  const statements = mathStatements(evidenceMessage, variables, {
    recognizedIdentifiers: functionName ? [functionName] : [],
  });
  const candidates = [];
  const distributedTerms = [];
  let hasRequiredFormClaim = false;
  for (const statement of statements) {
    const rawParts = statement.text.split('=').map(part => part.trim());
    const declaresBoundFunction = Boolean(functionSubject && normalize(rawParts[0]) === functionSubject);
    // A declared function subject is metadata that binds the following
    // expression to this evidence owner. It is not an algebraic operand and is
    // removed only when the complete authored name-and-argument pair matches.
    const parts = declaresBoundFunction ? rawParts.slice(1) : rawParts;
    const scope = statementVariableScope(parts.join('='), variables);
    // A complete assertion about the target remains authoritative. Fragments
    // containing only foreign symbols belong to neither this target nor its
    // truth decision: they are unknown and cannot supply a candidate. If a
    // foreign symbol occurs inside a target assertion, keep the conservative
    // failure so unsupported syntax cannot be truncated to a correct prefix.
    if (scope.hasForeign && !scope.hasDeclared) {
      if (declaresBoundFunction) return { matches: false, hasRequiredFormClaim: true };
      continue;
    }
    if (scope.hasForeign && scope.hasDeclared) return { matches: false, hasRequiredFormClaim: true };
    if (parts.some(part => !part)) {
      if (scope.hasDeclared || declaresBoundFunction) return { matches: false, hasRequiredFormClaim: true };
      continue;
    }
    // A chain is evidence only when every asserted equality is true. A false
    // left side cannot be discarded just because the final right side matches.
    for (let index = 1; index < parts.length; index++) {
      if (!equivalentExpressions(parts[index - 1], parts[index], variables, spec.tolerance)) {
        return { matches: false, hasRequiredFormClaim: true };
      }
    }
    const result = parts.at(-1);
    // A true equality may place the required witness on either side: for
    // example (expanded quadratic)^2 = fully-expanded quartic. Inspect every
    // owned side only after the complete chain has passed equivalence, so a
    // correct-looking prefix in a false chain remains unusable.
    try {
      const formCandidates = parts.filter(part => (spec.required_form === 'expanded'
        ? !hasUndistributedGroup(part, variables)
        : spec.required_form === 'expanded_square'
          ? expressionIsExpandedSquare(part, variables)
          : true));
      if (formCandidates.length) {
        hasRequiredFormClaim = true;
        if (declaresBoundFunction && !formCandidates.some(candidate => (
          equivalentExpressions(candidate, spec.expected, variables, spec.tolerance)
        ))) return { matches: false, hasRequiredFormClaim: true };
        candidates.push(...formCandidates);
      }
    } catch {
      // Unsupported target syntax is not a correct-prefix escape. A fragment
      // with no target owner is simply unknown and cannot become evidence.
      if (scope.hasDeclared || declaresBoundFunction) return { matches: false, hasRequiredFormClaim: true };
      continue;
    }
    // Distribution can be presented as separate monomial identities. Sum only
    // such explicit rows (or coefficient labels), never incidental prose numbers.
    const monomial = normalize(result);
    if (statement.coefficient) distributedTerms.push(`(${result})*(${statement.coefficient})`);
    else if (parts.length > 1 && variables.some(variable => new RegExp(`^[+-]?(?:\\d+(?:\\.\\d+)?\\*?)?${variable}(?:\\^\\d+)?$`).test(monomial))) {
      distributedTerms.push(`(${result})`);
    }
  }
  const distributedMatch = distributedTerms.length > 1
    && equivalentExpressions(distributedTerms.join('+'), spec.expected, variables, spec.tolerance);
  return {
    matches: candidates.some(candidate => equivalentExpressions(candidate, spec.expected, variables, spec.tolerance))
      || distributedMatch,
    hasRequiredFormClaim: hasRequiredFormClaim || distributedTerms.length > 1,
  };
}

export function expressionEquivalentEvidence(message, spec = {}) {
  return expressionEvidenceResult(message, spec).matches;
}

/** Whether the message makes a supported-syntax claim in the requested form,
 * irrespective of whether that claim equals the configured target. */
export function expressionHasRequiredFormClaim(message, spec = {}) {
  return expressionEvidenceResult(message, spec).hasRequiredFormClaim;
}

function equivalentEquations(candidate, expected, variables) {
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

export function equationEquivalentEvidence(message, spec = {}) {
  if (spec?.type !== 'equation_equivalence' || typeof spec.expected !== 'string') return false;
  const expected = equationParts(spec.expected);
  if (!expected) return false;
  const variables = Array.isArray(spec.variables) && spec.variables.length ? spec.variables : ['x'];
  // A learner often gives the requested rule and then continues solving the
  // problem in the same message (for example `y = 15000 - 10x; 0 = ...;
  // x = 1500`).  Those later equations are valid downstream work, not
  // competing definitions of the requested rule.  Infer a subject only when
  // the authored equation has one isolated variable side; a wrong equation
  // for that same subject must still veto the claim.
  const subjectVariable = expected.find(side => {
    const normalized = normalize(side);
    return variables.some(variable => normalized === variable);
  }) || null;
  const hasSubjectSide = parts => subjectVariable
    && parts.some(side => normalize(side) === subjectVariable);
  const hasDeclaredVariable = parts => parts.some(side => variables.some(variable =>
    expressionContainsVariable(side, variable)));
  const isSupportedDownstreamEquation = (parts, priorParts) => {
    if (!subjectVariable || !priorParts || parts.length !== 2) return false;
    // Setting the previously defined quantity to zero is a legitimate new
    // problem condition, but only when it reuses the exact declared rule.
    const zeroSide = parts.find(side => /^\+?0+(?:\.0+)?$/.test(normalize(side)));
    if (zeroSide && parts.some(side => side !== zeroSide
      && equivalentExpressions(side, expected.find(expectedSide =>
        normalize(expectedSide) !== subjectVariable), variables))) return true;
    // A numeric solution must actually satisfy the immediately preceding
    // equation. An arbitrary assignment cannot inherit a correct earlier rule.
    const variable = variables.find(name => parts.some(side => normalize(side) === name));
    if (!variable) return false;
    const opposite = parts.find(side => normalize(side) !== variable);
    let value;
    try { value = evaluate(opposite, {}); } catch { return false; }
    if (!Number.isFinite(value)) return false;
    try {
      const values = { [variable]: value };
      return Math.abs(evaluate(priorParts[0], values) - evaluate(priorParts[1], values)) <= 0.02;
    } catch { return false; }
  };
  let matched = false;
  let priorParts = null;
  for (const statement of mathStatements(message, variables)) {
    if (!statement.text.includes('=')) continue;
    const parts = statement.text.split('=').map(part => part.trim());
    let statementMatched = false;
    let statementContradicts = false;
    for (let index = 1; index < parts.length; index++) {
      const candidate = [parts[index - 1], parts[index]];
      if (equivalentEquations(candidate, expected, variables)) {
        statementMatched = true;
      } else if (!equivalentExpressions(candidate[0], candidate[1], variables)) {
        statementContradicts = true;
      }
    }
    if (statementMatched) {
      // A false link inside one equality chain is still a contradiction; do
      // not let `y=correct=wrong` pass merely because its first link matched.
      if (statementContradicts) return false;
      matched = true;
      priorParts = parts.slice(0, 2);
    } else if (statementContradicts) {
      // A later declared-variable equation may be downstream work, but it
      // needs a mathematical link to the prior equation. Unrelated arithmetic
      // remains with its own owner and cannot invalidate this witness.
      if (hasSubjectSide(parts) || (hasDeclaredVariable(parts)
        && !isSupportedDownstreamEquation(parts, priorParts))) return false;
      if (hasDeclaredVariable(parts)) priorParts = parts.slice(0, 2);
    }
  }
  return matched;
}

// Registry adapter: literal zero must be a side of the equivalent equation,
// not merely another true arithmetic identity elsewhere in the message.
export function equationEvidenceHasZeroSide(message, spec = {}) {
  if (!equationEquivalentEvidence(message, spec)) return false;
  const variables = Array.isArray(spec.variables) && spec.variables.length ? spec.variables : ['x'];
  const expected = equationParts(spec.expected);
  const isZero = side => /^\(?[+-]?0+(?:\.0+)?\)?$/.test(normalize(side));
  return mathStatements(message, variables).some(statement => {
    const parts = statement.text.split('=');
    return parts.slice(1).some((right, index) => (isZero(parts[index]) || isZero(right))
      && equivalentEquations([parts[index], right], expected, variables));
  });
}

function expressionIsOnlyVariable(expression, variable) {
  try {
    let input = tokens(expression);
    while (input[0]?.type === '(' && input.at(-1)?.type === ')') {
      let depth = 0;
      const closesAtEnd = input.every((token, index) => {
        if (token.type === '(') depth++;
        if (token.type === ')') depth--;
        return depth > 0 || index === input.length - 1;
      });
      if (!closesAtEnd) break;
      input = input.slice(1, -1);
    }
    return input.length === 1 && input[0].type === 'identifier' && input[0].value === variable;
  } catch {
    return false;
  }
}

function expressionContainsVariable(expression, variable) {
  try {
    return tokens(expression).some(token => token.type === 'identifier' && token.value === variable);
  } catch {
    return true;
  }
}

export function equationEvidenceHasIsolatedVariable(message, spec = {}) {
  if (!equationEquivalentEvidence(message, spec)) return false;
  const variables = Array.isArray(spec.variables) && spec.variables.length ? spec.variables : ['x'];
  const expected = equationParts(spec.expected);
  return mathStatements(message, variables).some(statement => {
    const parts = statement.text.split('=');
    return parts.slice(1).some((right, index) => {
      const candidate = [parts[index], right];
      if (!equivalentEquations(candidate, expected, variables)) return false;
      return variables.some(variable => (
        expressionIsOnlyVariable(candidate[0], variable) && !expressionContainsVariable(candidate[1], variable)
      ) || (
        expressionIsOnlyVariable(candidate[1], variable) && !expressionContainsVariable(candidate[0], variable)
      ));
    });
  });
}

// Form check only: the existing equation parser still owns mathematical truth.
// Additive groups may remain as harmless grouping, but not as factors waiting
// to be distributed. Constant-only arithmetic does not require extra work.
function hasUndistributedGroup(expression, variables) {
  const input = tokens(expression);
  const stack = [];
  const isFactor = token => token && ['number', 'identifier', ')'].includes(token.type);
  for (let index = 0; index < input.length; index++) {
    if (input[index].type === '(') stack.push(index);
    if (input[index].type !== ')') continue;
    const start = stack.pop();
    const group = input.slice(start + 1, index);
    const hasVariable = group.some(token => token.type === 'identifier' && variables.includes(token.value));
    const hasSum = group.some((token, offset) => ['+', '-'].includes(token.type) && isFactor(group[offset - 1]));
    if (!hasVariable || !hasSum) continue;
    const before = input[start - 1];
    const after = input[index + 1];
    const power = after?.type === '^' && !(input[index + 2]?.type === 'number' && input[index + 2].value === 1);
    if (isFactor(before) || ['*', '/', '-'].includes(before?.type)
      || ['number', 'identifier', '(', '*', '/'].includes(after?.type) || power) return true;
  }
  return false;
}

function expandedSquareInner(expression) {
  const input = tokens(expression);
  if (input.length < 5 || input[0].type !== '(' || input.at(-2)?.type !== '^'
    || input.at(-1)?.type !== 'number' || input.at(-1).value !== 2) return null;
  let depth = 0;
  let closeIndex = -1;
  for (let index = 0; index < input.length; index++) {
    if (input[index].type === '(') depth += 1;
    if (input[index].type !== ')') continue;
    depth -= 1;
    if (depth === 0) {
      closeIndex = index;
      break;
    }
  }
  if (closeIndex !== input.length - 3) return null;
  return input.slice(1, closeIndex).map(token => token.value).join('');
}

function expressionIsExpandedSquare(expression, variables) {
  try {
    const inner = expandedSquareInner(expression);
    if (!inner || !variables.some(variable => tokens(inner).some(
      token => token.type === 'identifier' && token.value === variable,
    ))) return false;
    // The witness is a square of an already expanded polynomial, not the
    // original product merely wrapped in an outer square.
    if (!/[+-]/.test(inner.replace(/^[+-]/, ''))) return false;
    return !hasUndistributedGroup(inner, variables);
  } catch {
    return false;
  }
}

export function equationEvidenceIsExpanded(message, spec = {}) {
  if (!equationEquivalentEvidence(message, spec)) return false;
  const variables = Array.isArray(spec.variables) && spec.variables.length ? spec.variables : ['x'];
  const expected = equationParts(spec.expected);
  return mathStatements(message, variables).some(statement => {
    const parts = statement.text.split('=');
    return parts.slice(1).some((right, index) => {
      const candidate = [parts[index], right];
      return equivalentEquations(candidate, expected, variables)
        && candidate.every(side => !hasUndistributedGroup(side, variables));
    });
  });
}

export function equationEvidenceHasEvaluatedNumericPowers(message, spec = {}) {
  if (!equationEquivalentEvidence(message, spec)) return false;
  const variables = Array.isArray(spec.variables) && spec.variables.length ? spec.variables : ['x'];
  const expected = equationParts(spec.expected);
  const unevaluatedNumericPower = /\d+(?:[.,]\d+)?\s*(?:\^\s*2|²)/u;
  return mathStatements(message, variables).some(statement => {
    const parts = statement.text.split('=').map(part => part.trim());
    return parts.slice(1).some((right, index) => {
      const equality = [parts[index], right];
      if (!equivalentEquations(equality, expected, variables)) return false;
      const poweredSides = equality.filter(side => unevaluatedNumericPower.test(side));
      if (!poweredSides.length) return true;
      // A valid chain may show numeric squares before their evaluated values.
      // Accept those powers only when the same chain explicitly gives an
      // equivalent, power-free form (for example 7²+15²−9² = 49+225−81).
      return poweredSides.every(powered => parts.some(candidate => candidate !== powered
        && !unevaluatedNumericPower.test(candidate)
        && equivalentExpressions(powered, candidate, variables)));
    });
  });
}

function relationTruth(parts, values) {
  const left = evaluate(parts[0], values);
  const right = evaluate(parts[2], values);
  if (parts[1] === '<') return left < right;
  if (parts[1] === '<=') return left <= right;
  if (parts[1] === '>') return left > right;
  return left >= right;
}

function equivalentRelations(candidate, expected, variable) {
  const numericLiterals = `${candidate.join(' ')} ${expected.join(' ')}`.match(/-?\d+(?:[.,]\d+)?/g) || [];
  const boundaries = numericLiterals.map(value => Number(value.replace(',', '.'))).filter(Number.isFinite);
  const samples = new Set([-20, -10, -5, -3, -2, -1, 0, 1, 2, 3, 5, 10, 20]);
  for (const boundary of boundaries) {
    samples.add(boundary);
    samples.add(boundary - 1e-6);
    samples.add(boundary + 1e-6);
  }
  try {
    for (const value of samples) {
      const assignment = { [variable]: value };
      if (relationTruth(candidate, assignment) !== relationTruth(expected, assignment)) return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function relationEquivalentEvidence(message, spec = {}) {
  if (spec?.type !== 'relation_equivalence' || typeof spec.expected !== 'string') return false;
  const expected = relationParts(spec.expected);
  const variables = Array.isArray(spec.variables) && spec.variables.length ? spec.variables : ['x'];
  if (!expected || variables.length !== 1) return false;
  const statements = mathStatements(message, variables).filter(statement => /[<>]/.test(statement.text));
  return statements.length > 0 && statements.every(statement => {
    const candidate = relationParts(statement.text);
    return candidate && equivalentRelations(candidate, expected, variables[0]);
  });
}
