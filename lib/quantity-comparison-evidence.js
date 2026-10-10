import { assessQuantityClaim, quantityAssertionText } from './quantity-claim-evidence.js';

const RELATIONS = new Set(['equal', 'not_equal', 'less_than', 'greater_than', 'less_or_equal', 'greater_or_equal']);
const SPEC_KEYS = new Set(['type', 'left', 'right', 'relation', 'examples']);
const SIDE_KEYS = new Set(['aliases', 'expected', 'task_context']);
const SIDE_CONTEXT_KEYS = new Set(['source_concept', 'view']);
const NUMBER = String.raw`[+-]?(?:\d+(?:[.,]\d+)?|\.\d+)`;

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function aliasPattern(aliases) {
  return aliases.slice().sort((a, b) => b.length - a.length).map(escapeRegex).join('|');
}

function relationValue(left, right) {
  if (left === right) return 'equal';
  if (left < right) return 'less_than';
  return 'greater_than';
}

function isConsistentRelation(asserted, left, right) {
  if (asserted === 'equal') return left === right;
  if (asserted === 'not_equal') return left !== right;
  if (asserted === 'less_than') return left < right;
  if (asserted === 'greater_than') return left > right;
  if (asserted === 'less_or_equal') return left <= right;
  if (asserted === 'greater_or_equal') return left >= right;
  return false;
}

function isCompatibleDeclaration(relation, left, right) {
  return isConsistentRelation(relation, left, right);
}

function normalizeOperator(raw, reversed = false) {
  const operator = String(raw).replace('≤', '<=').replace('≥', '>=').replace('≠', '!=');
  const relation = operator === '=' || operator === '==' ? 'equal'
    : operator === '!=' ? 'not_equal'
      : operator === '<' ? 'less_than'
        : operator === '>' ? 'greater_than'
          : operator === '<=' ? 'less_or_equal' : 'greater_or_equal';
  if (!reversed) return relation;
  return ({ less_than: 'greater_than', greater_than: 'less_than',
    less_or_equal: 'greater_or_equal', greater_or_equal: 'less_or_equal' })[relation] || relation;
}

const NEGATION = String.raw`(?:(?:is|are|was|were)\s+not\s+(?:the\s+)?same(?:\s+as)?|(?:is|are)\s+not\s+(?:equal|identical)(?:\s+to)?|not\s+(?:the\s+)?same(?:\s+as)?|not\s+(?:equal|identical)(?:\s+to)?|isn't\s+(?:the\s+)?same(?:\s+as)?|aren't\s+(?:the\s+)?same(?:\s+as)?|isn['’]t\s+(?:equal|identical)(?:\s+to)?|aren['’]t\s+(?:equal|identical)(?:\s+to)?|unequal|different(?:s|ly)?|differs?|distinct|not\s+(?:different|distinct)|n['’]est\s+pas\s+(?:égal|égale|égaux|égales|identique|identiques)|ne\s+sont\s+pas\s+(?:égaux|égales|identiques)|pas\s+(?:les?\s+)?mêmes?|différent(?:e|s|es)?|diffère(?:nt)?|distinct(?:e|s|es)?)`;
const EQUALITY = String.raw`(?:(?:the\s+)?same(?:\s+as)?|equal(?:s)?(?:\s+to)?|identical(?:\s+to)?|égal(?:e|s|es)?(?:\s+à)?|identique(?:s)?(?:\s+à)?|même(?:s)?)`;
const LOWER = String.raw`(?:less\s+than|smaller\s+than|lower\s+than|below|fewer\s+than|inférieur(?:e|s|es)?\s+à|moins\s+que)`;
const HIGHER = String.raw`(?:greater\s+than|larger\s+than|more\s+than|higher\s+than|above|supérieur(?:e|s|es)?\s+à|plus\s+que)`;
const RELATION = String.raw`(?:${NEGATION}|${LOWER}|${HIGHER}|${EQUALITY})`;

function wordRelation(phrase) {
  const normalized = phrase.toLowerCase().replace(/[’]/g, "'").trim();
  if (/^(?:not\s+(?:different|distinct))$/u.test(normalized)) return 'equal';
  if (/^(?:not\s+(?:the\s+)?same|not\s+(?:equal|identical)|isn't\s+(?:the\s+)?same|aren't\s+(?:the\s+)?same|isn['’]t\s+(?:equal|identical)|aren['’]t\s+(?:equal|identical)|unequal|different|differs?|distinct|n'est\s+pas\s+(?:égal|égale|égaux|égales|identique|identiques)|ne\s+sont\s+pas\s+(?:égaux|égales|identiques)|pas\s+(?:les?\s+)?mêmes?|différent(?:e|s|es)?|diffère(?:nt)?|distinct(?:e|s|es)?)$/u.test(normalized)) return 'not_equal';
  if (/^(?:less\s+than|smaller\s+than|lower\s+than|below|fewer\s+than|inférieur(?:e|s|es)?\s+à|moins\s+que)$/u.test(normalized)) return 'less_than';
  if (/^(?:greater\s+than|larger\s+than|more\s+than|higher\s+than|above|supérieur(?:e|s|es)?\s+à|plus\s+que)$/u.test(normalized)) return 'greater_than';
  if (/^(?:(?:the\s+)?same(?:\s+as)?|equal(?:s)?(?:\s+to)?|identical(?:\s+to)?|égal(?:e|s|es)?(?:\s+à)?|identique(?:s)?(?:\s+à)?|même(?:s)?)$/u.test(normalized)) return 'equal';
  return null;
}

function aliasRelations(text, spec) {
  const claims = [];
  const left = aliasPattern(spec.left.aliases);
  const right = aliasPattern(spec.right.aliases);
  const boundary = value => `(?<![\\p{L}\\p{N}_])(?:${value})(?![\\p{L}\\p{N}_])`;
  const copula = String.raw`(?:is|are|was|were|equals?|equal|est|sont|étaient|etait|vaut|valent)`;
  const connector = String.raw`(?:and|&|et)`;
  for (const [first, second, reversed] of [[left, right, false], [right, left, true]]) {
    const a = boundary(first);
    const b = boundary(second);
    const patterns = [
      // "mean is different from median" / "mean is less than median".
      new RegExp(`${a}\\s+(?:${copula}\\s+)?(${RELATION})\\s+(?:from|than|to|as|à|que)?\\s*${b}`, 'giu'),
      // "mean and median are different/equal". Only symmetric relations fit.
      new RegExp(`${a}\\s*(?:,\\s*)?${connector}\\s*${b}\\s+(?:${copula}\\s+)?(${NEGATION}|${EQUALITY})`, 'giu'),
      // Explicit symbolic comparison of the authored labels.
      new RegExp(`${a}\\s*(<=|>=|!=|==|=|<|>|≤|≥|≠)\\s*${b}`, 'giu'),
    ];
    for (const pattern of patterns) {
      for (const match of text.matchAll(pattern)) {
        const relation = pattern.source.includes('<=|>=|!=|==')
          ? normalizeOperator(match[1], reversed)
          : wordRelation(match[1]);
        if (relation) claims.push(reversed ? normalizeOperator(({ less_than: '<', greater_than: '>', equal: '=', not_equal: '!=' })[relation] || '=', true) : relation);
      }
    }
  }

  // Singular anaphora ("the median is 15. That is different from the mean"):
  // the pronoun continues the immediately preceding single-side value
  // assertion and names the other side explicitly. Only symmetric relations
  // are sound because the closed grammar does not track the pronoun's referent
  // beyond that adjacency; both declared values must also be independently
  // asserted in this message (checked by the caller before claims are used).
  const singular = String.raw`(?:that|it|cela|celle(?:-ci)?|celui(?:-ci)?)`;
  const anaphoraClauses = text.split(/[;\n]|(?<=[.!?])\s+/u);
  for (let index = 1; index < anaphoraClauses.length; index++) {
    const previous = anaphoraClauses[index - 1];
    const priorSides = [spec.left, spec.right].filter(side => {
      const assessed = assessQuantityClaim(previous, side);
      return assessed.found && assessed.valid;
    });
    if (priorSides.length !== 1) continue;
    for (const [side, other] of [[spec.left, spec.right], [spec.right, spec.left]]) {
      if (side !== priorSides[0]) continue;
      const otherPattern = boundary(aliasPattern(other.aliases));
      const match = new RegExp(`^${singular}\\s+(?:${copula}\\s+)?(${NEGATION}|${EQUALITY})\\s+(?:from|than|to|as|à|que|de)?\\s*(?:the\\s+)?${otherPattern}`, 'iu')
        .exec(anaphoraClauses[index].trim());
      const relation = match ? wordRelation(match[1]) : null;
      if (relation === 'equal' || relation === 'not_equal') claims.push(relation);
    }
  }

  // Pronouns are accepted only when both declared quantities and their values
  // are independently asserted in this message. This supports a natural
  // "mean=..., median=..., they differ" without attaching an unrelated adjective.
  const pronoun = String.raw`(?:they|these\s+two|both\s+(?:values|quantities)|the\s+two\s+(?:values|quantities)|elles|ils|ces\s+deux|ces\s+valeurs)`;
  const pronounStart = new RegExp(`${pronoun}\\s+(?:(?:are|is|sont|est)\\s+)?`, 'giu');
  const bothAliases = spec.left.aliases.some(alias => new RegExp(boundary(escapeRegex(alias)), 'iu').test(text))
    && spec.right.aliases.some(alias => new RegExp(boundary(escapeRegex(alias)), 'iu').test(text));
  if (bothAliases) {
    const clauses = text.split(/[;\n]|(?<=[.!?])\s+/u);
    for (const clause of clauses) {
      for (const match of clause.matchAll(pronounStart)) {
        const tail = clause.slice(match.index + match[0].length);
        const found = [...tail.matchAll(new RegExp(RELATION, 'giu'))];
        if (!found.length) continue;
        const related = [found[0]];
        for (let index = 1; index < found.length; index++) {
          const previous = related.at(-1);
          const between = tail.slice(previous.index + previous[0].length, found[index].index);
          if (!/^\s*(?:and|but|or|yet|nor|et|mais|ou)\s*$/iu.test(between)) break;
          related.push(found[index]);
        }
        for (const relation of related) {
          const normalized = wordRelation(relation[0]);
          if (normalized) claims.push(normalized);
        }
      }
    }
  }
  return claims;
}

function numericRelations(text, spec) {
  const claims = [];
  const operator = String.raw`(<=|>=|!=|==|=|<|>|≤|≥|≠)`;
  const expectedLeft = Number(spec.left.expected);
  const expectedRight = Number(spec.right.expected);
  const numberPair = new RegExp(`(${NUMBER})\\s*${operator}\\s*(${NUMBER})`, 'giu');
  for (const match of text.matchAll(numberPair)) {
    const first = Number(match[1].replace(',', '.'));
    const second = Number(match[3].replace(',', '.'));
    if (first === expectedLeft && second === expectedRight) claims.push(normalizeOperator(match[2]));
    else if (first === expectedRight && second === expectedLeft) claims.push(normalizeOperator(match[2], true));
  }

  const wordComparator = String.raw`(?:is\s+)?(?:${NEGATION}|${LOWER}|${HIGHER}|${EQUALITY})`;
  const words = new RegExp(`(${NUMBER})\\s+(${wordComparator})\\s+(${NUMBER})`, 'giu');
  for (const match of text.matchAll(words)) {
    const first = Number(match[1].replace(',', '.'));
    const second = Number(match[3].replace(',', '.'));
    const relation = wordRelation(match[2].replace(/^is\s+/iu, ''));
    if (!relation) continue;
    if (first === expectedLeft && second === expectedRight) claims.push(relation);
    else if (first === expectedRight && second === expectedLeft) {
      claims.push(normalizeOperator(({ less_than: '<', greater_than: '>', equal: '=', not_equal: '!=' })[relation] || '=', true));
    }
  }
  return claims;
}

export function quantityComparisonSpecError(spec) {
  if (!spec || typeof spec !== 'object' || Array.isArray(spec)) return 'quantity_comparison must be an object';
  const unknown = Object.keys(spec).find(key => !SPEC_KEYS.has(key));
  if (unknown) return `quantity_comparison has unknown field: ${unknown}`;
  if (spec.type !== 'quantity_comparison') return 'quantity_comparison.type is required';
  for (const side of ['left', 'right']) {
    const value = spec[side];
    if (!value || typeof value !== 'object' || Array.isArray(value)) return `quantity_comparison.${side} must be an object`;
    const sideUnknown = Object.keys(value).find(key => !SIDE_KEYS.has(key));
    if (sideUnknown) return `quantity_comparison.${side} has unknown field: ${sideUnknown}`;
    // Side task_context mirrors the quantity_claims claim contract: a whole-
    // source referent for descriptive names. Only its closed shape is checked
    // here; cart-level source resolution is owned by resolveQuantityTaskContext.
    if (value.task_context !== undefined) {
      const context = value.task_context;
      if (!context || typeof context !== 'object' || Array.isArray(context)) {
        return `quantity_comparison.${side}.task_context must be an object`;
      }
      const contextUnknown = Object.keys(context).find(key => !SIDE_CONTEXT_KEYS.has(key));
      if (contextUnknown) return `quantity_comparison.${side}.task_context contains unknown field: ${contextUnknown}`;
      if (typeof context.source_concept !== 'string' || !context.source_concept.trim()) {
        return `quantity_comparison.${side}.task_context.source_concept must be a non-empty string`;
      }
      if (context.view !== 'whole_ordered_collection') {
        return `quantity_comparison.${side}.task_context.view is unsupported`;
      }
    }
    if (!Array.isArray(value.aliases) || !value.aliases.length
      || value.aliases.some(alias => typeof alias !== 'string' || !alias.trim())) {
      return `quantity_comparison.${side}.aliases must be a non-empty string array`;
    }
    const normalizedAliases = value.aliases.map(alias => alias.trim().toLocaleLowerCase());
    if (new Set(normalizedAliases).size !== normalizedAliases.length) {
      return `quantity_comparison.${side}.aliases must be unique`;
    }
    if (!Number.isFinite(value.expected)) return `quantity_comparison.${side}.expected must be finite`;
  }
  const leftAliases = new Set(spec.left.aliases.map(alias => alias.trim().toLocaleLowerCase()));
  if (spec.right.aliases.some(alias => leftAliases.has(alias.trim().toLocaleLowerCase()))) {
    return 'quantity_comparison left and right aliases must be distinct';
  }
  if (!RELATIONS.has(spec.relation)) return 'quantity_comparison.relation is unsupported';
  if (!isCompatibleDeclaration(spec.relation, Number(spec.left.expected), Number(spec.right.expected))) {
    return 'quantity_comparison.relation contradicts its expected values';
  }
  return null;
}

/**
 * Proves an explicitly stated relationship between two source-declared numeric
 * quantities. Values and relation are one evidence unit: correct numbers with
 * a false comparison do not pass. Unknown wording stays unassessed.
 */
export function quantityComparisonEvidence(message, spec = {}) {
  if (quantityComparisonSpecError(spec)) return false;
  const text = quantityAssertionText(message);
  if (!text.trim()) return false;
  const valueText = text.replace(new RegExp(RELATION, 'giu'), ' ');
  let leftValue = assessQuantityClaim(valueText, spec.left);
  let rightValue = assessQuantityClaim(valueText, spec.right);
  if (!leftValue.found || !rightValue.found) {
    // Comma apposition ("the mean, 15.6") asserts the value without a copula.
    // Bridge only declared alias/value pairs; unrelated lists stay untouched.
    const bridged = valueText.replace(new RegExp(
      `(${[...spec.left.aliases, ...spec.right.aliases].map(escapeRegex).join('|')})\\s*,\\s*(?=[+\\-−]?[\\d.,])`, 'giu',
    ), '$1 is ');
    if (bridged !== valueText) {
      leftValue = assessQuantityClaim(bridged, spec.left);
      rightValue = assessQuantityClaim(bridged, spec.right);
    }
  }
  if (!leftValue.found || !leftValue.valid || !rightValue.found || !rightValue.valid) return false;

  const claims = [...aliasRelations(text, spec), ...numericRelations(text, spec)];
  if (!claims.length) return false;
  const left = Number(spec.left.expected);
  const right = Number(spec.right.expected);
  return claims.every(claim => isConsistentRelation(claim, left, right))
    && claims.some(claim => claim === spec.relation
      || (spec.relation === 'not_equal' && ['less_than', 'greater_than'].includes(claim))
      || (spec.relation === 'less_or_equal' && ['less_than', 'equal'].includes(claim))
      || (spec.relation === 'greater_or_equal' && ['greater_than', 'equal'].includes(claim)));
}
