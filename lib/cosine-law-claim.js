const SIDE_LABEL = /^[A-Z]{2}$/;

function compactMath(value) {
  return String(value ?? '')
    .toLowerCase()
    .replace(/[−–—]/g, '-')
    .replace(/[×·]/g, '*')
    .replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, digits => `^${[...digits].map(digit => '⁰¹²³⁴⁵⁶⁷⁸⁹'.indexOf(digit)).join('')}`)
    .replace(/°/g, '')
    .replace(/[\s*()]/g, '');
}

function sidePairs(triangle) {
  return [triangle[0] + triangle[1], triangle[1] + triangle[2], triangle[0] + triangle[2]];
}

export function cosineLawMisconceptionSpecError(rule, concept) {
  if (!rule || typeof rule !== 'object' || Array.isArray(rule)) return 'must be an object';
  const allowed = new Set(['key', 'type', 'triangle', 'included_angle_vertex', 'included_angle_degrees', 'side_aliases']);
  const unknown = Object.keys(rule).find(key => !allowed.has(key));
  if (unknown) return `has unsupported field ${unknown}`;
  if (rule.type !== 'cosine_law_side_roles') return 'has unsupported type';
  if (typeof rule.key !== 'string' || !Object.hasOwn(concept?.misconceptions || {}, rule.key)) return 'key must name a declared misconception';
  if (typeof rule.triangle !== 'string' || !/^[A-Z]{3}$/.test(rule.triangle) || new Set(rule.triangle).size !== 3) return 'triangle must contain three distinct uppercase vertices';
  if (!rule.triangle.includes(rule.included_angle_vertex)) return 'included_angle_vertex must be a triangle vertex';
  if (!Number.isFinite(rule.included_angle_degrees) || rule.included_angle_degrees <= 0 || rule.included_angle_degrees >= 180) return 'included_angle_degrees must be between 0 and 180';
  if (!rule.side_aliases || typeof rule.side_aliases !== 'object' || Array.isArray(rule.side_aliases)) return 'side_aliases must be an object';
  const sides = sidePairs(rule.triangle);
  const sideSet = new Set(sides);
  if (Object.keys(rule.side_aliases).some(side => !sideSet.has(side))) return 'side_aliases contains a side outside the declared triangle';
  const owners = new Map();
  for (const side of sides) {
    const aliases = rule.side_aliases[side] ?? [];
    if (!Array.isArray(aliases) || aliases.some(alias => typeof alias !== 'string' || !alias.trim())) return `side_aliases.${side} must be an array of non-empty expressions`;
    for (const alias of [side, ...aliases]) {
      const normalized = compactMath(alias);
      if (!normalized || !/^[a-z0-9.^]+$/.test(normalized)) return `side_aliases.${side} contains unsupported math notation`;
      const owner = owners.get(normalized);
      if (owner && owner !== side) return `side alias ${alias} is ambiguous between ${owner} and ${side}`;
      owners.set(normalized, side);
    }
  }
  return null;
}

function normalizedSideAliases(rule) {
  return Object.fromEntries(sidePairs(rule.triangle).map(side => [
    side,
    [...new Set([side, ...(rule.side_aliases?.[side] || [])].map(compactMath))],
  ]));
}

function sideFor(alias, aliases) {
  return Object.entries(aliases).find(([, values]) => values.includes(alias))?.[0] || null;
}

function squarePairSides(value, aliases) {
  const normalized = compactMath(value);
  const split = normalized.match(/^(.+?)\^2\+(.+?)\^2$/);
  if (!split) return null;
  const first = sideFor(split[1].replace(/\^2$/, ''), aliases);
  const second = sideFor(split[2].replace(/\^2$/, ''), aliases);
  return first && second && first !== second ? [first, second].sort() : null;
}

function crossPairSides(value, aliases) {
  const normalized = compactMath(value);
  const candidates = [];
  for (const [firstSide, firstAliases] of Object.entries(aliases)) {
    for (const [secondSide, secondAliases] of Object.entries(aliases)) {
      if (firstSide === secondSide) continue;
      for (const first of firstAliases) for (const second of secondAliases) {
        if (normalized === first + second || normalized === second + first) {
          candidates.push([firstSide, secondSide].sort().join('|'));
        }
      }
    }
  }
  return candidates.length && new Set(candidates).size === 1 ? candidates[0].split('|') : null;
}

function equationClaims(message, aliases) {
  const text = String(message ?? '')
    .replace(/“[^”\r\n]*”|"[^"\r\n]*"/g, ' ')
    .replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, digits => `^${[...digits].map(digit => '⁰¹²³⁴⁵⁶⁷⁸⁹'.indexOf(digit)).join('')}`);
  const equations = [];
  const leftPattern = /\b([A-Z]{2})\s*\^2\s*=\s*/gi;
  for (const match of text.matchAll(leftPattern)) {
    const leftSide = sideFor(match[1].toLowerCase(), aliases);
    if (!leftSide) continue;
    const start = match.index + match[0].length;
    let end = text.length;
    const suffix = text.slice(start);
    const nextAssertion = suffix.search(/(?:,?\s+(?:and|so|therefore)\s+)[A-Z]{2}\s*(?:=|≈)|[.!?;\r\n]/i);
    if (nextAssertion >= 0) end = start + nextAssertion;
    const rhs = text.slice(start, end).trim().replace(/[,.]+\s*$/, '');
    const compact = compactMath(rhs);
    // Angle is checked by the caller; use the final cosine occurrence so an
    // authored side alias such as 86 cos 55 remains part of that side.
    const cosIndex = compact.lastIndexOf('cos');
    if (cosIndex < 0) continue;
    const angleMatch = compact.slice(cosIndex).match(/^cos(\d+(?:\.\d+)?)/);
    if (!angleMatch) continue;
    const beforeAngle = compact.slice(0, cosIndex);
    const minus = beforeAngle.lastIndexOf('-2');
    const plus = beforeAngle.lastIndexOf('+2');
    const crossIndex = Math.max(minus, plus);
    if (crossIndex < 0) continue;
    const sign = beforeAngle[crossIndex];
    const squareSides = squarePairSides(beforeAngle.slice(0, crossIndex), aliases);
    const crossSides = crossPairSides(beforeAngle.slice(crossIndex + 2), aliases);
    const clauseStart = Math.max(text.lastIndexOf('.', match.index), text.lastIndexOf('!', match.index), text.lastIndexOf('?', match.index), text.lastIndexOf(';', match.index), text.lastIndexOf('\n', match.index)) + 1;
    const clauseEnd = [text.indexOf('.', end), text.indexOf('!', end), text.indexOf('?', end), text.indexOf(';', end), text.indexOf('\n', end)]
      .filter(index => index >= 0).reduce((minimum, index) => Math.min(minimum, index), text.length);
    const nearby = text.slice(Math.max(clauseStart, match.index - 45), Math.min(clauseEnd, end + 45));
    if (/\b(?:wrong|incorrect|false)\b|\bnot\s+(?:the\s+)?(?:correct|valid|right)\b|\b(?:isn't|is\s+not|doesn't|does\s+not)\s+(?:correct|valid|right|work)\b/i.test(nearby)) continue;
    equations.push({ leftSide, squareSides, crossSides, sign, angleDegrees: Number(angleMatch[1]) });
  }
  return equations;
}

// Return true only for a recognizable cosine-law equation that assigns the
// declared included angle to the wrong side roles. Unknown notation stays
// unknown; it is never silently credited as a valid relationship.
export function matchesWrongCosineLawSideAssignment(message, rule) {
  if (cosineLawMisconceptionSpecError(rule, { misconceptions: { [rule?.key]: true } })) return false;
  const aliases = normalizedSideAliases(rule);
  const sides = sidePairs(rule.triangle);
  const adjacent = sides.filter(side => side.includes(rule.included_angle_vertex)).sort();
  const opposite = sides.find(side => !side.includes(rule.included_angle_vertex));
  const angleDegrees = Number(rule.included_angle_degrees);
  return equationClaims(message, aliases).some(equation => (
    equation.angleDegrees === angleDegrees
    && (equation.leftSide !== opposite || equation.squareSides?.join('|') !== adjacent.join('|')
      || equation.crossSides?.join('|') !== adjacent.join('|') || equation.sign !== '-')
    && equation.squareSides && equation.crossSides
  ));
}
