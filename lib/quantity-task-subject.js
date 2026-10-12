import { evidenceValidationSpecs } from './evidence-validator-registry.js';
import { resolveQuantityTaskContext } from './quantity-task-context.js';
import { createHash } from 'node:crypto';

export const normalizeQuantityTaskAlias = text => String(text || '').normalize('NFKC').toLowerCase()
  .replace(/[’]/g, "'").replace(/\*\*/g, '').replace(/\s+/g, ' ').trim();
const normalized = normalizeQuantityTaskAlias;
const conjunction = /\s+(?:and|et)\s+|,\s*(?:(?:and|et)\s+)?/u;

function subjectOf(question, locale) {
  const value = normalized(question);
  if ((value.match(/[?？]/gu) || []).length !== 1 || !/[?？]$/.test(value)) return null;
  const request = locale === 'fr'
    ? /^(?:quelle est|quel est|quelles sont|quels sont|quelles valeurs sont)\s+(?:(?:la|le|les)\s+)?(?:valeur (?:de |du |de la ))?(.+?)\s*[?？]$/u
    : /^(?:what is|what are|which values are)\s+(?:the )?(?:value of (?:the )?)?(.+?)\s*[?？]$/u;
  return value.match(request)?.[1] || null;
}

function qualifiedSubject(subject, locale) {
  // Only a neutral whole-source locative/order qualifier is supported here.
  // A subset or another calculation changes the requested quantity's scope.
  const qualifier = locale === 'fr'
    ? /\s+(?:de la liste|de la série de données|du jeu de données)(?:\s+(?:ordonné(?:e)?|trié(?:e)?|lorsqu['’]?(?:elle|il) est (?:ordonné(?:e)?|trié(?:e)?)))?$/u
    : /\s+(?:of|in) (?:the|this) (?:ordered )?(?:data ?set|list)(?: when (?:it is|it's) (?:arranged in order|put in order|sorted))?$/u;
  const match = qualifier.exec(subject);
  return match ? { subject: subject.slice(0, match.index), qualified: true } : { subject, qualified: false };
}

/** Resolve a closed quantity noun phrase, not arbitrary learner language.
 * Aliases and source context are cartridge-owned; request grammar is shared.
 * Return declaration identities in the order actually requested. */
export function resolveQuantityTaskSubject(cart, conceptId, question, locale = 'en') {
  const node = cart?.concepts?.[conceptId];
  if (!node || node.numeric_validation) return null;
  const fullSubject = subjectOf(question, locale);
  if (!fullSubject) return null;
  const { subject, qualified } = qualifiedSubject(fullSubject, locale);
  // Typed comparison sides share the quantity_claims subject contract: the
  // same declaration identities serve question binding, focus permission and
  // concise-answer receipts, using each side's own aliases and expected value.
  const targets = evidenceValidationSpecs(node).flatMap((spec, specIndex) => {
    if (spec.type === 'quantity_claims') {
      return (spec.claims || []).map((claim, claimIndex) => ({ specIndex, claimIndex, claim }));
    }
    if (spec.type === 'quantity_comparison') {
      return ['left', 'right'].flatMap((comparisonSide, claimIndex) => (
        Array.isArray(spec[comparisonSide]?.aliases)
          ? [{ specIndex, claimIndex, claim: spec[comparisonSide],
            declarationType: spec.type, comparisonSide }] : []
      ));
    }
    return [];
  }).map(({ specIndex, claimIndex, claim, declarationType, comparisonSide }) => ({ specIndex, claimIndex,
    ...(declarationType ? { declarationType, comparisonSide } : {}),
    expected: Number(claim.expected), tolerance: Number(claim.tolerance || 0),
    declarationSha256: createHash('sha256').update(JSON.stringify(claim)).digest('hex'),
    aliases: (claim.aliases || []).map(normalized),
    context: resolveQuantityTaskContext(cart, claim), contextDeclared: claim.task_context !== undefined,
  }));
  const aliases = new Map();
  for (const target of targets) for (const alias of target.aliases) {
    if (!aliases.has(alias)) aliases.set(alias, []);
    if (!aliases.get(alias).includes(target)) aliases.get(alias).push(target);
  }
  const candidates = [];
  const remember = names => {
    const selected = names.map(name => aliases.get(name));
    if (!names.length || names.length > 8 || selected.some(owners => owners?.length !== 1)) return;
    const unique = selected.map(owners => owners[0]);
    if (new Set(unique).size !== unique.length) return;
    candidates.push(unique);
  };
  remember([subject]);
  remember(subject.split(conjunction).map(part => part.trim()));
  // Coordinated modifiers may share a noun, in either EN/FR position.
  // Expand only into complete declared aliases; no vocabulary is invented.
  const heads = new Set([...aliases.keys()].flatMap(alias => {
    const words = alias.split(' ');
    return words.length > 1 ? [words[0], words.at(-1)] : [];
  }));
  for (const head of heads) for (const form of new Set([head, `${head}s`])) {
    if (subject.endsWith(` ${form}`)) {
      const modifiers = subject.slice(0, -(form.length + 1)).split(conjunction);
      if (modifiers.length > 1) remember(modifiers.map(modifier => `${modifier.trim()} ${head}`));
    }
    if (subject.startsWith(`${form} `)) {
      const modifiers = subject.slice(form.length + 1).split(conjunction);
      if (modifiers.length > 1) remember(modifiers.map(modifier => `${head} ${modifier.trim()}`));
    }
  }
  const meanings = new Map();
  for (const selected of candidates) {
    if (selected.some(target => !Number.isFinite(target.expected) || !Number.isFinite(target.tolerance)
      || target.tolerance < 0 || (target.contextDeclared && !target.context))) continue;
    if (qualified && (selected.some(target => !target.context)
      || new Set(selected.map(target => JSON.stringify(target.context))).size !== 1)) continue;
    const result = selected.map(({ specIndex, claimIndex, expected, tolerance, declarationSha256, context,
      declarationType, comparisonSide }) => ({
      specIndex, claimIndex, expected, tolerance, declarationSha256, ...(context ? { context } : {}),
      ...(declarationType ? { declarationType, comparisonSide } : {}),
    }));
    meanings.set(JSON.stringify(result), result);
  }
  return meanings.size === 1 ? [...meanings.values()][0] : null;
}
