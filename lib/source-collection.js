const SOURCE_FIELDS = new Set(['problem_text', 'diagram.description']);

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function sourceText(cart, field) {
  if (field === 'problem_text') return cart?.problem_text;
  if (field === 'diagram.description') return cart?.diagram?.description;
  return undefined;
}

// A comma is a decimal separator when it is adjacent to both digits. A comma
// separated list therefore remains a sequence when authors include spacing.
const NUMBER_TOKEN = /[-+\u2212]?((?:\d+(?:[.,]\d+)?)|(?:\.\d+))/g;

function numericTokens(text) {
  const tokens = [];
  for (const match of String(text).matchAll(NUMBER_TOKEN)) {
    const raw = match[0];
    const value = Number(raw.replace('\u2212', '-').replace(',', '.'));
    if (!Number.isFinite(value)) return null;
    tokens.push({ raw, value });
  }
  return tokens;
}

function sameNumber(actual, expected) {
  return actual === expected || Object.is(actual, expected);
}

function sumMatchesNumber(actual, expected) {
  if (sameNumber(actual, expected)) return true;
  // Decimal literals can differ by a few binary floating-point ulps after summation.
  if (!Number.isFinite(actual) || !Number.isFinite(expected)) return false;
  const scale = Math.max(Math.abs(actual), Math.abs(expected));
  return Math.abs(actual - expected) <= Number.EPSILON * 8 * scale;
}

export function sourceSumMatches(values, expected) {
  if (!Array.isArray(values) || values.some(value => typeof value !== 'number' || !Number.isFinite(value))) {
    return false;
  }
  if (typeof expected !== 'number' || !Number.isFinite(expected)) return false;
  const total = values.reduce((sum, value) => sum + value, 0);
  return Number.isFinite(total) && sumMatchesNumber(total, expected);
}

function resultContracts(node) {
  const contracts = [];
  if (node?.numeric_validation !== undefined) {
    const expected = node.numeric_validation?.expected;
    if (!Number.isFinite(expected) || typeof expected !== 'number') {
      return { error: 'numeric_validation.expected must be a finite number' };
    }
    contracts.push({ kind: 'numeric_validation', expected });
  }
  if (node?.evidence_validations !== undefined && !Array.isArray(node.evidence_validations)) {
    return { error: 'evidence_validations must be an array' };
  }
  if (Array.isArray(node?.evidence_validations) && node.evidence_validations.some(spec => !isPlainObject(spec))) {
    return { error: 'evidence_validations must contain objects' };
  }
  const quantitySpecs = (node?.evidence_validations || [])
    .filter(spec => spec.type === 'quantity_claims');
  for (const spec of quantitySpecs) {
    if (!Array.isArray(spec.claims) || spec.claims.length !== 1) {
      return { error: 'quantity_claims must declare exactly one result claim' };
    }
    const expected = spec.claims[0]?.expected;
    if (typeof expected !== 'number' || !Number.isFinite(expected)) {
      return { error: 'quantity_claims result expected must be a finite number' };
    }
    contracts.push({ kind: 'quantity_claims', expected });
  }
  if (contracts.length !== 1) {
    return { error: 'must declare exactly one numeric result contract (numeric_validation or one quantity_claims claim)' };
  }
  return { contract: contracts[0] };
}

function validateValues(values) {
  if (!Array.isArray(values) || values.length < 2 || values.length > 128) {
    return 'values must contain 2 to 128 numbers';
  }
  if (values.some(value => typeof value !== 'number' || !Number.isFinite(value))) {
    return 'values must contain only finite JavaScript numbers';
  }
  return null;
}

function findSequence(text, values) {
  const tokens = numericTokens(text);
  if (!tokens) return { error: 'source text contains a non-finite numeric token' };
  const matches = [];
  for (let start = 0; start <= tokens.length - values.length; start += 1) {
    if (values.every((value, offset) => sameNumber(tokens[start + offset].value, value))) {
      matches.push(start);
    }
  }
  if (matches.length === 0) return { error: 'values do not occur as one contiguous numerical sequence' };
  if (matches.length > 1) return { error: 'values occur in more than one contiguous numerical sequence' };
  return { values: tokens.slice(matches[0], matches[0] + values.length).map(token => token.value) };
}

export function sourceCollectionError(cart, node) {
  const declaration = node?.source_collection;
  if (declaration === undefined) return null;
  if (!isPlainObject(declaration)) return 'source_collection must be an object';
  const unknownField = Object.keys(declaration).find(key => !['operation', 'source_field', 'values'].includes(key));
  if (unknownField) return `source_collection contains unknown field: ${unknownField}`;
  if (declaration.operation !== 'sum') return 'source_collection.operation must be "sum"';
  if (!SOURCE_FIELDS.has(declaration.source_field)) {
    return 'source_collection.source_field must be "problem_text" or "diagram.description"';
  }
  const valuesError = validateValues(declaration.values);
  if (valuesError) return `source_collection.${valuesError}`;

  const contract = resultContracts(node);
  if (contract.error) return `source_collection: ${contract.error}`;
  const expectedTotal = declaration.values.reduce((sum, value) => sum + value, 0);
  if (!Number.isFinite(expectedTotal)) {
    return 'source_collection sum must be a finite aggregate';
  }
  if (!sourceSumMatches(declaration.values, contract.contract.expected)) {
    return `source_collection sum ${expectedTotal} must match ${contract.contract.kind}.expected ${contract.contract.expected}`;
  }

  const localized = sourceText(cart, declaration.source_field);
  if (!isPlainObject(localized)) return `source_collection source text ${declaration.source_field} is missing`;
  for (const locale of ['en', 'fr']) {
    if (typeof localized[locale] !== 'string' || localized[locale].trim() === '') {
      return `source_collection source text ${declaration.source_field}.${locale} is missing`;
    }
    const result = findSequence(localized[locale], declaration.values);
    if (result.error) return `source_collection ${locale}: ${result.error}`;
  }
  return null;
}

export function orderedSourceValues(cart, node) {
  if (node?.source_collection === undefined) return null;
  if (sourceCollectionError(cart, node)) return null;
  return [...node.source_collection.values];
}
