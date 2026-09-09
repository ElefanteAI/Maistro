import { orderedSourceValues } from './source-collection.js';
import { validateSourceGrouping } from './source-selection.js';
import { collectionFingerprint } from './collection-partition.js';

const scalar = String.raw`-?(?:\d+(?:[.,]\d+)?|[.,]\d+)`;
const interval = new RegExp(`^(${scalar})\\s*(?:[-–—]|to|through|à)\\s*(${scalar})$`, 'u');
const numeral = new RegExp(`^${scalar}$`, 'u');
const listSeparator = /,\s+(?:(?:and|et)\s+)?|;\s*|\s+(?:and|et)\s+/u;
const number = text => Number(text.replace(',', '.'));
const groupName = String.raw`(?:(first|second|third|last|premier|deuxième|troisième|dernier)\s+(?:group|groupe)|(?:group|groupe)\s+(\d+))`;
const names = { first: 0, second: 1, third: 2, premier: 0, deuxième: 1, troisième: 2 };
const groupIndex = (ordinal, digit, length) => digit ? Number(digit) - 1
  : /^(last|dernier)$/.test(ordinal) ? length - 1 : names[ordinal];

function selector(text) {
  const range = text.match(interval);
  if (range) return { kind: 'interval', lower: number(range[1]), upper: number(range[2]) };
  return numeral.test(text) ? { kind: 'value', value: number(text) } : null;
}

/** Bounded adapter for explicit numeric grouping plans. The mathematical
 * authority is the shared selector, not whether a listed subset looks valid.
 * Return null outside this representation; recognized malformed plans fail
 * closed. No lesson text, expected answer or concept identifier is encoded. */
export function sourceGroupingClaims(cart, conceptId, tutorText) {
  const text = String(tutorText || '').toLowerCase().replace(/\*\*/g, '').replace(/−/g, '-');
  const declarations = [];
  const header = /(?:^|(?<=[.!?])\s+|\n)([^:?!\n]*\b(?:group(?:s|ing)?|split|partition|regroupons|regrouper|groupes?)\b[^:?!\n]*):\s*([^\n?!]+?)(?=[.!](?!\d)|\n|[?!]|$)/gu;
  for (const match of text.matchAll(header)) {
    const parts = match[2].trim().split(listSeparator).map(part => part.trim());
    if (!parts.some(part => interval.test(part))) continue;
    declarations.push({ match, parts });
  }
  if (!declarations.length) return null;
  const fail = () => ({ ok: false, issues: [{ code: 'unverified_source_selection' }] });
  if (declarations.length !== 1) return fail();
  const { match, parts } = declarations[0];
  // Explicit conditional, reported or abandoned plans cannot own a task.
  // A conversational proposal adopted by the following question remains legal.
  if (/\b(?:if|suppose|imagine|instead|not|said|wrote|si|supposons|imaginons|pas|dit|écrit)\b|["«»]/u.test(match[1])) return fail();
  const source = orderedSourceValues(cart, cart?.concepts?.[conceptId]);
  const groups = parts.map(part => ({ selector: selector(part) }));
  const coverage = /\b(?:start|begin|only|partial|commençons|seulement|partiel)\b/u.test(match[1]) ? 'partial' : 'partition';
  const resolved = validateSourceGrouping(source, groups, coverage);
  if (!resolved.ok) return { ...resolved, issues: resolved.issues.map(issue => ({ ...issue, code: 'unverified_source_selection' })) };
  const after = text.slice(match.index + match[0].length);
  for (const reference of after.matchAll(new RegExp(`${groupName}\\b`, 'gu'))) {
    if (!groups[groupIndex(reference[1], reference[2], groups.length)]) return fail();
  }
  // Explicit members may occur in a statement or in the eventual question.
  // Consume the complete list; unsupported tails must not validate a prefix.
  const members = new RegExp(`${groupName}\\s*(?:,|:|is\\b|are\\b|est\\b|sont\\b|contains?\\b|includes?\\b|contient\\b|comprend\\b)\\s*([^?!]+?)(?=[.!](?!\\d)|[?!]|$)`, 'gu');
  for (const claim of after.matchAll(members)) {
    const index = groupIndex(claim[1], claim[2], groups.length);
    const tokens = claim[3].trim().split(listSeparator).map(token => token.trim());
    if (!groups[index] || tokens.some(token => !numeral.test(token))) return fail();
    const checked = validateSourceGrouping(source, [{ ...groups[index], claimed_values: tokens.map(number) }]);
    if (!checked.ok) return checked;
  }
  let task = null;
  const question = new RegExp(`(?:what(?: is|'s|’s) the sum of (?:the values in )?(?:the )?|quelle est la somme (?:des valeurs )?du )${groupName}(?:\\s*,\\s*[^?!]+)?\\s*[?]\\s*$`, 'u').exec(after);
  if (question && (text.match(/\?/g) || []).length === 1) {
    const index = groupIndex(question[1], question[2], groups.length);
    if (!groups[index]) return fail();
    task = { selector: groups[index].selector, indices: resolved.groups[index].indices,
      values: resolved.groups[index].values, sourceCollectionSha256: collectionFingerprint(source),
      tutorTextSha256: collectionFingerprint(String(tutorText)) };
  }
  return { ...resolved, task };
}
