const OPERATORS = new Set(['add', 'subtract', 'multiply', 'divide']);
const RELATION_KEYS = new Set(['operator', 'operands', 'result']);

function closeEnough(actual, expected, tolerance) {
  const scale = Math.max(1, Math.abs(actual), Math.abs(expected));
  const roundoff = Number.EPSILON * scale * 16;
  return Math.abs(actual - expected) <= tolerance + roundoff;
}

function relationError(spec) {
  if (!spec || typeof spec !== 'object' || Array.isArray(spec)) return 'quantity relation specification must be an object';
  if (spec.relations === undefined) return null;
  if (!Array.isArray(spec.relations)) return 'quantity_claims.relations must be an array';
  if (!Array.isArray(spec.claims) || spec.claims.length === 0) return 'quantity_claims.relations requires claims';

  for (const [relationIndex, relation] of spec.relations.entries()) {
    const path = `quantity_claims.relations[${relationIndex}]`;
    if (!relation || typeof relation !== 'object' || Array.isArray(relation)) return `${path} must be an object`;
    const unknown = Object.keys(relation).filter(key => !RELATION_KEYS.has(key));
    if (unknown.length) return `${path} has unknown field: ${unknown[0]}`;
    if (Object.keys(relation).length !== RELATION_KEYS.size) return `${path} must contain operator, operands and result`;
    if (!OPERATORS.has(relation.operator)) return `${path}.operator is unsupported`;
    if (!Array.isArray(relation.operands) || relation.operands.length !== 2) return `${path}.operands must contain exactly two claim indices`;
    const indices = [...relation.operands, relation.result];
    if (indices.some(index => !Number.isInteger(index))) return `${path} indices must be integers`;
    if (indices.some(index => index < 0 || index >= spec.claims.length)) return `${path} references an out-of-range claim`;
    if (new Set(indices).size !== 3) return `${path} operands and result must be distinct`;

    const [aIndex, bIndex] = relation.operands;
    const resultIndex = relation.result;
    const claims = [spec.claims[aIndex], spec.claims[bIndex], spec.claims[resultIndex]];
    if (claims.some(claim => !claim || typeof claim !== 'object' || !Number.isFinite(claim.expected))) {
      return `${path} claims must have finite numeric expected values`;
    }
    const [a, b, result] = claims.map(claim => claim.expected);
    if (claims.some(claim => !Number.isFinite(claim.tolerance ?? 0) || (claim.tolerance ?? 0) < 0)) {
      return `${path} claim tolerances must be non-negative finite numbers`;
    }
    if (relation.operator === 'divide' && b === 0) return `${path} cannot divide by zero`;
    const calculated = relation.operator === 'add' ? a + b
      : relation.operator === 'subtract' ? a - b
        : relation.operator === 'multiply' ? a * b : a / b;
    if (!Number.isFinite(calculated)) return `${path} produces a non-finite result`;
    const tolerance = claims[2].tolerance ?? 0;
    if (!Number.isFinite(tolerance) || tolerance < 0) return `${path} result tolerance must be a non-negative finite number`;
    if (!closeEnough(calculated, result, tolerance)) return `${path} result is inconsistent with its operands`;
  }
  return null;
}

export function quantityRelationSpecError(spec) {
  if (spec === undefined || spec === null) return null;
  return relationError(spec);
}

export function resolveQuantityRelations(spec) {
  if (quantityRelationSpecError(spec)) return [];
  if (!spec?.relations) return [];
  return spec.relations.map(({ operator, operands: [a, b], result: resultIndex }) => {
    const expectedA = spec.claims[a].expected;
    const expectedB = spec.claims[b].expected;
    const expectedR = spec.claims[resultIndex].expected;
    return {
      operator,
      operandIndices: [a, b],
      resultIndex,
      operands: [expectedA, expectedB],
      result: expectedR,
      tolerance: spec.claims[resultIndex].tolerance || 0,
    };
  });
}
