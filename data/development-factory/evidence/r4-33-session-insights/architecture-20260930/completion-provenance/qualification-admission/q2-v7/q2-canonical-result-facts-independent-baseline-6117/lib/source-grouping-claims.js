import { orderedSourceValues } from './source-collection.js';
import { validateSourceGrouping, selectWithinSourceIndices } from './source-selection.js';
import { collectionFingerprint, positionalGroupingDeclaration, partitionGroupAliases, bindCollectionPartition } from './collection-partition.js';
import { normalizeNumberWords } from './number-words.js';

const scalar = String.raw`-?(?:\d+(?:[.,]\d+)?|[.,]\d+)`;
const interval = new RegExp(`^(${scalar})\\s*(?:[-–—]|to|through|à)\\s*(${scalar})$`, 'u');
const numeral = new RegExp(`^${scalar}$`, 'u');
const listSeparator = /,\s+(?:(?:and|et)\s+)?|;\s*|\s+(?:and|et)\s+/u;
const number = text => Number(text.replace(',', '.'));
const groupName = String.raw`(?:(?:first|second|third|last|next|current|this|that|premier|deuxième|troisième|dernier|ce)\s+(?:group|groupe)|(?:group|groupe)\s+(?:\d+|suivant|actuel))`;
const names = { first: 0, second: 1, third: 2, premier: 0, deuxième: 1, troisième: 2 };
const positionalName = String.raw`(?:(?:first|next|last)\s+\d+|\d+\s+(?:premiers?|premières?|suivants?|suivantes?|derniers?|dernières?))(?:\s+(?:values?|numbers?|valeurs?|nombres?))?`;
function planAliases(plan) {
  return (plan?.positionGroups || []).flatMap((group, index) => ['en', 'fr'].flatMap(locale =>
    partitionGroupAliases(group, locale).map(alias => ({ alias, index }))));
}
function referencePattern(plan) {
  const aliases = planAliases(plan).map(({ alias }) => alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  return aliases.length ? `(?:(?:${aliases.join('|')})(?:\\s+(?:values?|numbers?|valeurs?|nombres?))?|${groupName})` : groupName;
}
function planReferenceIndex(plan, reference, current, previous) {
  const key = reference.replace(/\s+(?:values?|numbers?|valeurs?|nombres?)$/u, '');
  const aliases = planAliases(plan).filter(item => item.alias === key);
  if (aliases.length) return new Set(aliases.map(item => item.index)).size === 1 ? aliases[0].index : undefined;
  return groupIndex(reference, plan.groups.length, current, previous);
}
function groupIndex(reference, length, current, previous) {
  const digit = reference.match(/\d+/)?.[0];
  if (digit) return Number(digit) - 1;
  if (/\b(?:last|dernier)\b/u.test(reference)) return length - 1;
  if (/\b(?:next|suivant)\b/u.test(reference)) return Number.isInteger(previous) ? previous + 1 : undefined;
  if (/\b(?:current|this|that|ce|actuel)\b/u.test(reference)) return current;
  return names[reference.split(' ')[0]];
}

function selector(text) {
  const range = text.match(interval);
  if (range) return { kind: 'interval', lower: number(range[1]), upper: number(range[2]) };
  return numeral.test(text) ? { kind: 'value', value: number(text) } : null;
}

const groupingVerb = /\b(?:group(?:s|ing)?|regroup(?:ing)?|split|partition|regroupons|regrouper|groupes?)\b/u;
function declaredCriterion(clause, requireAdoption = false) {
  const verb = groupingVerb.exec(clause);
  if (!verb) return null;
  const lead = clause.slice(0, verb.index);
  if (/\b(?:if|suppose|imagine|not|said|wrote|si|supposons|imaginons|ne|pas|dit|écrit)\b|["«»]/u.test(lead)) return null;
  if (requireAdoption && !/^\s*(?:group|regroup|split|partition|regroupons|regrouper)\b/u.test(clause)
    && !/\b(?:let['’]s|let us|we (?:can|will|should|need to)|nous (?:allons|devons)|on (?:va|doit))\b/u.test(lead)) return null;
  const criterion = /\b(?:by|based on|according to|selon|en fonction de|par)\s+(.+)$|d['’]après\s+(.+)$/u.exec(clause.slice(verb.index));
  return criterion ? (criterion[1] || criterion[2]).trim() : null;
}

function criterionRepresentedBySelectors(criterion, groups) {
  const name = criterion.replace(/^(?:(?:the|their|source|la|les|leur|leurs)\s+)?(?:actual\s+)?/u, '');
  if (/^positions?$/u.test(name)) return groups.every(group => group.selector?.kind === 'positions');
  if (/^(?:values?|valeurs?)$/u.test(name)) return groups.every(group => ['interval', 'value'].includes(group.selector?.kind));
  return false;
}

/** Bounded adapter for explicit numeric grouping plans. The mathematical
 * authority is the shared selector, not whether a listed subset looks valid.
 * Return null outside this representation; recognized malformed plans fail
 * closed. No lesson text, expected answer or concept identifier is encoded. */
function inspectGrouping(cart, conceptId, tutorText, inherited = null, resolveOperation = null, history = [], locale = 'en') {
  const positional = positionalGroupingDeclaration(cart, conceptId, tutorText, locale);
  const text = positional?.text || normalizeNumberWords(String(tutorText || '').toLowerCase().replace(/\*\*/g, '').replace(/−/g, '-').replace(/’/g, "'"), locale);
  const declarations = [];
  const source = orderedSourceValues(cart, cart?.concepts?.[conceptId]);
  // Adoption belongs to the whole reply, not punctuation around its members.
  // A preceding discussion sentence does not adopt a plan; a directive does.
  const criteria = new Set(source ? text.split(/[?!\n]|\.(?!\d)/u)
    .map(clause => declaredCriterion(clause.split(':')[0], true)).filter(Boolean) : []);
  const header = /(?:^|(?<=[.!?])\s+|\n)([^:?!.\n]*\b(?:group(?:s|ing)?|regroup(?:ing)?|split|partition|regroupons|regrouper|groupes?)\b[^:?!.\n]*?)(?::\s*|\s+(?=-?\d))([^\n?!]+?)(?=[.!](?!\d)|\n|[?!]|$)/gu;
  for (const match of text.matchAll(header)) {
    // An explicit criterion is a separate mathematical assertion from its
    // member payload. A valid operation (or interval list) cannot certify an
    // unsupported predicate. Keep unknown distinct from "no grouping claim"
    // so downstream arithmetic binding cannot silently discard that claim.
    // Neutral plan/list prose and already supported selectors remain legal.
    const criterion = source && declaredCriterion(match[1]);
    if (criterion && /\d/u.test(match[2])) criteria.add(criterion);
    const parts = match[2].trim().replace(/\s+(?:separately|séparément)$/u, '').split(listSeparator).map(part => part.trim());
    if (!parts.some(part => interval.test(part))) continue;
    declarations.push({ match, parts });
  }
  const unsupported = () => ({ ok: false, issues: [{ code: 'unverified_source_selection', reason: 'unsupported_criterion' }] });
  if (criteria.size && !declarations.length && !positional) return unsupported();
  if (!declarations.length && !positional && !inherited) return null;
  if (!declarations.length && !positional && !new RegExp(`${referencePattern(inherited.plan)}|${positionalName}`, 'u').test(text)) return null;
  const fail = () => ({ ok: false, issues: [{ code: 'unverified_source_selection' }] });
  if (declarations.length + (positional ? 1 : 0) > 1 || (positional && !positional.ok)) return fail();
  const { match, parts } = declarations[0] || {};
  // Explicit conditional, reported or abandoned plans cannot own a task.
  // A conversational proposal adopted by the following question remains legal.
  if (match && /\b(?:if|suppose|imagine|not|said|wrote|si|supposons|imaginons|pas|dit|écrit)\b|["«»]/u.test(match[1])) return fail();
  const groups = positional ? positional.groups.map(({ start, end }) => ({ selector: { kind: 'positions', start, end } }))
    : parts ? parts.map(part => ({ selector: selector(part) })) : inherited.plan.groups;
  const declared = Boolean(match || positional);
  const coverage = positional ? 'partition' : match ? /\b(?:start|begin|only|partial|commençons|seulement|partiel)\b/u.test(match[1]) ? 'partial' : 'partition' : inherited.plan.coverage;
  const resolved = validateSourceGrouping(source, groups, coverage);
  if (!resolved.ok) return { ...resolved, issues: resolved.issues.map(issue => ({ ...issue, code: 'unverified_source_selection' })) };
  const declaration = cart?.concepts?.[conceptId]?.source_collection;
  const sourceDeclarationSha256 = collectionFingerprint({ declaration,
    text: declaration?.source_field.split('.').reduce((value, key) => value?.[key], cart) });
  const plan = declared ? { version: 1, groups, coverage, sourceDeclarationSha256,
    originTutorSha256: collectionFingerprint(String(tutorText)),
    ...(positional ? { positionGroups: positional.groups } : {}) } : inherited.plan;
  if (plan.sourceDeclarationSha256 !== sourceDeclarationSha256) return fail();
  const after = positional ? text.slice(positional.end) : match ? text.slice(match.index + match[0].length) : text;
  const previous = declared ? undefined : inherited.index;
  let current = previous;
  const referenceName = referencePattern(plan);
  const references = [...after.matchAll(new RegExp(`${referenceName}\\b`, 'gu'))];
  const resolvedReferences = [];
  for (const reference of references) {
    const index = planReferenceIndex(plan, reference[0], current, previous);
    if (!Number.isInteger(index) || !groups[index]) return fail();
    resolvedReferences.push({ index, at: reference.index, text: reference[0] });
    current = index;
  }
  // Explicit members may occur in a statement or in the eventual question.
  // Consume the complete list; unsupported tails must not validate a prefix.
  const requested = after.match(/(?:what(?: is|'s|’s)|can you|which|quelle|peux-tu|combien font)[^?]*\?\s*$/u)?.[0] || after;
  const requestAt = after.length - requested.length;
  const requestedReference = resolvedReferences.filter(reference => reference.at >= requestAt).at(-1);
  const operation = resolveOperation && requestedReference ? resolveOperation(tutorText, history) : null;
  const members = new RegExp(`(${referenceName})\\s*(?:,\\s*(?:(?:which|qui)\\s+(?:consists? of|are|is|contains?|includes?|contient|comprend|sont|est)\\s*)?|:|is\\b|are\\b|est\\b|sont\\b|contains?\\b|includes?\\b|contient\\b|comprend\\b)\\s*([^?!]+?)(?=[.!](?!\\d)|[?!]|$)`, 'gu');
  const resultClaims = [];
  for (const claim of after.matchAll(members)) {
    if (claim.index >= requestAt && operation?.explicit && operation?.values) continue;
    const index = resolvedReferences.find(reference => reference.at === claim.index)?.index;
    const before = after.slice(0, claim.index);
    const prefix = before.split(/[;\n]|\.(?!\d)|[!?]/u).at(-1);
    if (/\b(?:sum|total) of (?:the )?$|\b(?:somme|total) (?:du |de ce )$/u.test(before)
      && !/\b(?:what|can you|quelle|peux-tu)\b/u.test(prefix)
      && !/^\s*,/u.test(claim[0].slice(claim[1].length))) {
      resultClaims.push({ text: `${prefix}${claim[0]}`.trim(),
        expected: resolved.groups[index].values.reduce((sum, value) => sum + value, 0) });
      continue;
    }
    const memberText = claim[2].trim();
    const single = /^(?:the single value|la seule valeur)\b/u.test(memberText);
    const tokens = memberText.replace(/^(?:the (?:single )?values?|les valeurs|la seule valeur)\s+/u, '')
      .split(listSeparator).map(token => token.trim());
    if (single && tokens.length !== 1) return fail();
    if (!groups[index] || tokens.some(token => !numeral.test(token))) return fail();
    const checked = validateSourceGrouping(source, [{ ...groups[index], claimed_values: tokens.map(number) }]);
    if (!checked.ok) return checked;
  }
  let task = null;
  const question = new RegExp(`(?:what(?: is|'s|’s) the sum of (?:the values in )?(?:the )?|can you calculate the sum of (?:the values in )?(?:the )?|quelle est la somme (?:des valeurs )?(?:du |des )|peux-tu calculer la somme (?:des valeurs )?(?:du |des |de ce ))(${referenceName})(?:\\s*,\\s*[^?!]+)?\\s*[?]\\s*$`, 'u').exec(after);
  if (question && !operation?.explicit && (text.match(/\?/g) || []).length === 1) {
    const index = resolvedReferences.at(-1)?.index;
    if (!groups[index]) return fail();
    task = { selector: groups[index].selector, indices: resolved.groups[index].indices,
      values: resolved.groups[index].values, sourceCollectionSha256: collectionFingerprint(source),
      tutorTextSha256: collectionFingerprint(String(tutorText)), groupIndex: index, groupingPlan: plan };
  }
  if (!task && resolveOperation && resolvedReferences.length) {
    const scopedOperation = operation || resolveOperation(tutorText, history);
    if (scopedOperation?.groupReference || (requestedReference && scopedOperation?.values)) {
      const index = scopedOperation.groupReference?.index ?? requestedReference?.index ?? resolvedReferences.at(-1)?.index;
      const parent = resolved.groups[index];
      const indices = parent && selectWithinSourceIndices(source, parent.indices, scopedOperation.values);
      if (!indices) return fail();
      if (requestedReference && /(?:sum of|somme (?:du|des))/u.test(requested)
        && indices.length !== parent.indices.length) return fail();
      task = { selector: groups[index].selector, indices, values: indices.map(index => source[index]),
        sourceCollectionSha256: collectionFingerprint(source), tutorTextSha256: collectionFingerprint(String(tutorText)),
        groupIndex: index, groupingPlan: plan,
        ...(indices.length < parent.indices.length ? { selectionScope: 'within_group' } : {}) };
    }
  }
  // A recognized mathematical group request must have an answer owner before
  // delivery, not merely contain a valid-looking subset of source values.
  if (new RegExp(`${referenceName}|${positionalName}`, 'u').test(requested) && /[?]/u.test(requested) && !task) return fail();
  if ([...criteria].some(criterion => !criterionRepresentedBySelectors(criterion, groups))) return unsupported();
  return { ...resolved, task, resultClaims, declaredPlan: declared, plan };
}

/** Recover only server-frozen adopted plans. Revalidate each original turn;
 * truncated, edited or missing ownership cannot silently restore old meaning. */
export function sourceGroupingClaims(cart, conceptId, tutorText, history = [], resolveOperation = null, locale = 'en') {
  let inherited = null;
  let invalidOwnership = false;
  for (const [entryIndex, entry] of (history || []).entries()) {
    if (entry?.role !== 'assistant') continue;
    if (entry.teachingTask?.conceptId && entry.teachingTask.conceptId !== conceptId) {
      inherited = null;
      continue;
    }
    const inspected = inspectGrouping(cart, conceptId, entry.content, inherited, resolveOperation, history.slice(0, entryIndex), locale);
    if (!inspected) continue;
    const frozen = entry.teachingTask?.sourceSelection;
    const partition = entry.teachingTask?.kind === 'partition' && inspected.ok
      ? bindCollectionPartition(cart, conceptId, entry.content, locale) : null;
    if (partition && resolveOperation) partition.question = resolveOperation(entry.content, history.slice(0, entryIndex))?.question;
    if (entry.teachingTask?.conceptId === conceptId && inspected.ok && inspected.task
      && JSON.stringify(inspected.task) === JSON.stringify(frozen)) {
      inherited = { plan: frozen.groupingPlan, index: frozen.groupIndex };
      invalidOwnership = false;
    } else if (entry.teachingTask?.conceptId === conceptId && inspected.ok && inspected.plan?.positionGroups
      && entry.teachingTask?.kind === 'partition'
      && JSON.stringify(partition) === JSON.stringify(entry.teachingTask)) {
      inherited = { plan: inspected.plan, index: undefined };
      invalidOwnership = false;
    } else if (!inspected.ok || inspected.task || inspected.declaredPlan || frozen) {
      inherited = null;
      invalidOwnership = true;
    }
  }
  const result = inspectGrouping(cart, conceptId, tutorText, inherited, resolveOperation, history, locale);
  return result || (invalidOwnership && new RegExp(`${groupName}|${positionalName}`, 'iu').test(normalizeNumberWords(tutorText, locale))
    ? { ok: false, issues: [{ code: 'unverified_source_selection' }] } : null);
}

export function sourceGroupAnswer(binding, message, locale = 'en') {
  const selected = binding?.sourceSelection;
  if (!selected?.groupingPlan || !Number.isInteger(selected.groupIndex)) return null;
  const raw = normalizeNumberWords(String(message || '').toLowerCase().replace(/’/g, "'").replace(/−/g, '-'), locale).trim().replace(/[.!]$/, '');
  const match = new RegExp(`^(?:(?:i get|i got|i have|j'obtiens|je trouve)\\s+)?(${scalar})\\s+(?:for|pour)\\s+(?:(?:the|that|this|le|les|ce)\\s+)?(${referencePattern(selected.groupingPlan)})$`, 'u').exec(raw);
  if (!match || (!planAliases(selected.groupingPlan).length && /\b(?:next|suivant)\b/u.test(match[2]))) return null;
  const index = planReferenceIndex(selected.groupingPlan, match[2], selected.groupIndex, undefined);
  return index === selected.groupIndex ? match[1] : null;
}
