import { createHash } from 'node:crypto';
import { normalizeQuantityTaskAlias, resolveQuantityTaskSubject } from './quantity-task-subject.js';
import { sourceGroupAnswer } from './source-grouping-claims.js';

const normalized = normalizeQuantityTaskAlias;
const scalar = String.raw`-?(?:\d+(?:[.,]\d+)?|[.,]\d+)`;
const ordinals = { first: 0, second: 1, third: 2, premier: 0, deuxième: 1, troisième: 2 };
const ordinalName = Object.keys(ordinals).join('|');

export function scalarAnswerFrame(message) {
  const text = normalized(message).replace(/−/g, '-');
  const prefix = String.raw`(?:(?:i\s+)?(?:get|got|have|calculated|found)|j'obtiens|je trouve|j'ai\s+(?:obtenu|calculé|trouvé)|(?:my\s+)?answer\s*(?:is|:)|(?:ma\s+)?réponse\s*(?:est|:)|(?:that|it|this)\s+is|c'est|cela\s+fait)`;
  const match = new RegExp(`^(?:${prefix}\\s+)?(${scalar})(?:\\s+(?:for|pour)\\s+(.+?))?[.!?？]?$`, 'u').exec(text);
  return match ? { value: match[1], subject: match[2] || null } : null;
}

/** A local reference names only an already source-verified asked operation.
 * It declares neither a complete partition nor any future group's members. */
export function bindArithmeticAnswerReference(tutorText, question, allowRelative = false) {
  const text = normalized(tutorText);
  const at = text.lastIndexOf(normalized(question));
  if (at < 0) return null;
  // Only the immediate task directive may name the next operation. A label in
  // earlier acknowledgement belongs to the completed work, not the new task.
  const framing = text.slice(0, at).trim().split(/(?<=[.!?])\s+/u).filter(Boolean).at(-1) || '';
  if (!/\b(?:groups?|groupes?)\b/u.test(framing)
    || !/^(?:(?:now|maintenant)[,:]?\s+)?(?:let's\s+(?:break|split|group|add|calculate|work on)|let us\s+(?:break|split|group|add|calculate)|commençons|regroupons|séparons|calculons|ajoutons)\b/u.test(framing)
    || /["«»]|\b(?:if|suppose|not|said|wrote|si|supposons|pas|dit|écrit)\b/u.test(framing)) return null;
  const named = [...framing.matchAll(new RegExp(`\\b(${ordinalName}) (?:group|groupe)\\b`, 'gu'))]
    .map(match => ordinals[match[1]]);
  const numbered = [...framing.matchAll(/\b(?:group|groupe) (\d+)\b/gu)]
    .map(match => Number(match[1]) - 1);
  const indices = new Set([...named, ...numbered]);
  const relative = /\b(?:next|current|this|that|last) group\b|\b(?:ce groupe|groupe (?:suivant|actuel)|dernier groupe)\b/u.test(framing);
  if (allowRelative && relative && !indices.size) return { kind: 'relative_group',
    tutorTextSha256: createHash('sha256').update(String(tutorText)).digest('hex') };
  // A fresh proposal plus one asked operation introduces its first task.
  // Other ordinal/relative prose is deliberately not silently reinterpreted.
  const starts = /\b(?:let's (?:break|split|group)|let us (?:break|split|group)|commençons|regroupons|séparons)\b/u.test(framing);
  if (/\b(?:last|next|previous|dernier|suivant|précédent)\b/u.test(framing)
    || indices.size > 1 || (!indices.size && !starts)) return null;
  const index = indices.size ? [...indices][0] : 0;
  if (!Number.isInteger(index) || index < 0) return null;
  return { kind: 'local_group', index,
    tutorTextSha256: createHash('sha256').update(String(tutorText)).digest('hex') };
}

/** Extract a scalar only after its complete subject resolves to the task.
 * This is candidate interpretation, not mathematical or copy validation. */
export function contextualScalarCandidate(cart, binding, message, locale = 'en') {
  if (!binding || binding.scope === 'unverified') return null;
  const frame = scalarAnswerFrame(message);
  if (!frame?.subject) return null;
  const planned = sourceGroupAnswer(binding, `${frame.value} for ${frame.subject}`, locale);
  if (planned) return planned;
  const subject = frame.subject;
  if (binding.operation && /^(?:(?:this|that|the) calculation|ce calcul)$/u.test(subject)) return frame.value;
  const local = binding.answerReference;
  if (local?.kind === 'local_group') {
    const group = new RegExp(`^(?:(?:the|that|this|le|ce) )?(?:(${ordinalName}) )?(?:group|groupe)(?: (\\d+))?$`, 'u').exec(subject);
    if (group && !(group[1] && group[2])) {
      const index = group[1] ? ordinals[group[1]] : group[2] ? Number(group[2]) - 1 : local.index;
      if (index === local.index) return frame.value;
    }
  }
  if (binding.quantityClaim) {
    const requested = resolveQuantityTaskSubject(cart, binding.conceptId,
      `${locale === 'fr' ? 'Quelle est' : 'What is'} ${subject}?`, locale);
    if (requested?.length === 1 && JSON.stringify(requested[0]) === JSON.stringify(binding.quantityClaim)) return frame.value;
  }
  return null;
}
