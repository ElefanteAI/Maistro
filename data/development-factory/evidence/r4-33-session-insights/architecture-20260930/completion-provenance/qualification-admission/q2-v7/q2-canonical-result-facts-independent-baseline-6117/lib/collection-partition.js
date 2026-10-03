import { createHash } from 'node:crypto';
import { normalizeNumberWords } from './number-words.js';
import { orderedSourceValues } from './source-collection.js';
import { quantityAssertionText } from './quantity-claim-evidence.js';

const scalar = '-?(?:\\d+(?:[.,]\\d+)?|[.,]\\d+)';
export const normalizePartitionText = (text, locale) => normalizeNumberWords(String(text || '').toLowerCase()
  .replace(/\*+/g, '').replace(/[’]/g, "'").replace(/−/g, '-'), locale)
  .replace(/\b(?:le|la) (premier|première|dernier|dernière)\b/gu, '1 $1')
  .replace(/\s+/g, ' ').trim();
const normalize = normalizePartitionText;
export const collectionFingerprint = values => createHash('sha256').update(JSON.stringify(values)).digest('hex');

export function partitionGroupAliases(group, locale = 'en') {
  const names = locale === 'fr'
    ? { first: ['premier', 'premiers', 'première', 'premières'],
      next: ['suivant', 'suivants', 'suivante', 'suivantes'], last: ['dernier', 'derniers', 'dernière', 'dernières'] }[group.selector]
    : [group.selector];
  return (names || []).map(name => locale === 'fr' ? `${group.size} ${name}` : `${name} ${group.size}`);
}

// A partition is a complete, disjoint cover of declared source positions. It
// creates no learning evidence and does not infer order from an additive sum.
export function bindCollectionPartition(cart, conceptId, tutorText, locale = 'en') {
  const values = orderedSourceValues(cart, cart?.concepts?.[conceptId]);
  if (!values) return null;
  const raw = normalize(tutorText, locale);
  if ((raw.match(/\?/g) || []).length !== 1 || /[=]|\b(?:not|never|pas|jamais|instead|rather|if|si)\b/.test(raw)) return null;
  const at = raw.lastIndexOf('?');
  const statement = raw.slice(0, at + 1);
  if (raw.slice(at + 1).trim()) return null;
  const request = locale === 'fr'
    ? /(?:quelle somme obtiens-tu|qu'obtiens-tu) (?:en additionnant|pour) (?:les nombres de )?chaque groupe(?: séparément)?\s*\?$/u
    : /(?:what do you get when you add (?:the )?numbers in|what is the sum of|what total do you get for) each group(?: separately)?\s*\?$/u;
  const question = statement.match(request);
  if (!question) return null;
  const introduction = statement.slice(0, question.index).trim();
  if (!/\b(?:group|split|divide|regroupons|regrouper|divisons|diviser|répartir)\b/u.test(introduction)) return null;
  if (/["«»]/u.test(introduction)) return null;
  const declaration = positionalGroupingDeclaration(cart, conceptId, tutorText, locale);
  const groups = declaration ? (declaration.ok ? declaration.groups : null) : positionalGroups(values, introduction, locale);
  if (!groups) return null;
  return { conceptId, kind: 'partition', scope: 'source_subtask', groups,
    tutorTextSha256: createHash('sha256').update(String(tutorText)).digest('hex'),
    sourceCollectionSha256: collectionFingerprint(values), question: question[0] };
}

function positionalGroups(values, introduction, locale) {
  const selectors = locale === 'fr'
    ? [...introduction.matchAll(/\b(\d+) (premiers?|premières?|suivants?|suivantes?|derniers?|dernières?)\b/gu)]
      .map(match => ({ size: Number(match[1]), kind: /prem/.test(match[2]) ? 'first' : /suiv/.test(match[2]) ? 'next' : 'last' }))
    : [...introduction.matchAll(/\b(first|next|last) (\d+)\b/gu)]
      .map(match => ({ size: Number(match[2]), kind: match[1] }));
  if (selectors.length < 2 || selectors.length > 16 || selectors[0].kind !== 'first') return null;
  const declaredCount = introduction.match(/\b(\d+) (?:parts|groups|groupes)\b/u);
  if (declaredCount && Number(declaredCount[1]) !== selectors.length) return null;
  // A named answer must have a unique group owner. Do not issue a partition
  // whose repeated relative labels cannot distinguish its groups.
  if (new Set(selectors.map(row => `${row.kind}:${row.size}`)).size !== selectors.length) return null;
  let cursor = 0;
  const groups = [];
  for (const { kind, size } of selectors) {
    if (!Number.isInteger(size) || size < 1) return null;
    const start = kind === 'first' ? 0 : kind === 'last' ? values.length - size : cursor;
    if (start !== cursor || start + size > values.length) return null;
    groups.push({ start, end: start + size, selector: kind, size });
    cursor += size;
  }
  if (cursor !== values.length) return null;
  return groups;
}

/** A declaration is independent of whether the tutor asks one calculation or
 * all groups. The legacy each-group task reuses the same positional rules. */
export function positionalGroupingDeclaration(cart, conceptId, tutorText, locale = 'en') {
  const raw = normalize(tutorText, locale);
  const candidates = [...raw.matchAll(/(?:^|(?<=[.!?])\s+)([^.!?]*\b(?:group|split|divide|regroupons|regrouper|divisons|diviser|répartir)\b[^.!?]+)/gu)]
    .filter(match => /\b(?:first|next|last) \d+\b|\b\d+ (?:premiers?|premières?|suivants?|suivantes?|derniers?|dernières?)\b/u.test(match[1]));
  if (!candidates.length) return null;
  if (candidates.length !== 1) return { ok: false };
  const match = candidates[0];
  const introduction = match[1];
  if (/[="«»]|\b(?:not|never|pas|jamais|if|si|suppose|supposons|said|dit|wrote|écrit)\b/u.test(introduction)) return { ok: false };
  const values = orderedSourceValues(cart, cart?.concepts?.[conceptId]);
  const groups = values && positionalGroups(values, introduction, locale);
  return groups ? { ok: true, groups, text: raw, end: match.index + match[0].length } : { ok: false };
}

// Only complete labelled claims bind a subtotal. Unsupported prose stays
// independent/unresolved; a convenient numeric substring never owns a group.
export function partitionAnswerClaims(task, message, locale = 'en') {
  const raw = normalize(quantityAssertionText(message), locale);
  const clauses = raw.split(/;|,(?!\d)|(?<=[.!?])\s+|\b(?:and|et)\b/u).map(text => text.trim()).filter(Boolean);
  const claims = [];
  const remaining = [];
  for (const clause of clauses) {
    const text = clause.replace(/[.!]$/, '').trim();
    const match = locale === 'fr'
      ? new RegExp(`^(?:j'obtiens |je trouve )?(${scalar}) pour (?:les )?(\\d+) (premiers?|premières?|suivants?|suivantes?|derniers?|dernières?)$`, 'u').exec(text)
      : new RegExp(`^(?:i get |i got |i have )?(${scalar}) for (?:the )?(first|next|last) (\\d+)$`, 'u').exec(text);
    if (!match) { remaining.push(clause); continue; }
    const size = Number(locale === 'fr' ? match[2] : match[3]);
    const label = locale === 'fr' ? match[3] : match[2];
    const selector = locale === 'fr' ? /prem/.test(label) ? 'first' : /suiv/.test(label) ? 'next' : 'last' : label;
    const candidates = task.groups.map((group, index) => ({ ...group, index }))
      .filter(group => group.selector === selector && group.size === size);
    // Repeated “next N” groups require a more explicit label, not a guess.
    if (candidates.length !== 1) { remaining.push(clause); continue; }
    const alias = locale === 'fr' ? `${size} ${label}` : `${selector} ${size}`;
    claims.push({ ...candidates[0], alias, result: Number(match[1].replace(',', '.')), text: clause });
  }
  return { claims, assertionText: raw, independentMessage: remaining.join('; ') };
}
