import { quantityAssertionText } from './quantity-claim-evidence.js';
import { isPureTopicQuestion } from './student-move-classifier.js';

const NUMBER = String.raw`[-+]?(?:\d+(?:\.\d+)?|\.\d+)`;
const SEPARATOR = String.raw`(?:\s*(?:,|<|>|→|\b(?:then|and|et|puis)\b)\s*)+`;
const same = (a, b) => a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) < 1e-9);

/** Declared numerical collections, not topic words or isolated copied values. */
export function numericCollectionEvidence(message, spec) {
  const values = spec.values;
  if (!Array.isArray(values) || values.length < 2 || !values.every(Number.isFinite)) return false;
  const magnitudes = values.map(v => spec.transform === 'absolute' ? Math.abs(v) : v);
  const labels = spec.labels || values.map((_, i) => i + 1);
  const sorted = magnitudes.map((value, i) => ({ value, label: labels[i] })).sort((a, b) => a.value - b.value);
  let text = quantityAssertionText(message).replace(/[−–—]/g, '-').toLowerCase();
  // French sub-unit decimals are unambiguous alongside integer item labels.
  text = text.replace(/\b0,(\d+)/g, '0.$1')
    .replace(/\b(?:distributions?|dist\.?|items?|valeurs?)\s*(?=\d)/g, '');
  const assertions = [];
  if (spec.claim === 'transformed_values' && spec.transform === 'absolute') {
    const equations = [...text.matchAll(new RegExp(`\\|\\s*(${NUMBER})\\s*\\|\\s*=\\s*(${NUMBER})`, 'g'))];
    if (equations.length) {
      const owned = equations.filter(m => values.includes(Number(m[1])));
      if (owned.some(m => Math.abs(Number(m[1])) !== Number(m[2]))) return false;
      if (values.every(v => owned.some(m => Number(m[1]) === v))) assertions.push(true);
    }
  }
  for (const clause of text.split(/[;\n]|(?<=[.!?])\s+/u)) {
    if (isPureTopicQuestion(clause)) continue;
    // A negated/quoted/hypothetical old attempt is not adopted evidence.
    if (/\b(?:not|never|pas|jamais|isn't|wasn't|isn’t|wasn’t)\b/i.test(clause)) continue;
    let previousCollectionEnd = 0;
    for (const match of clause.matchAll(new RegExp(`${NUMBER}(?:${SEPARATOR}${NUMBER})+`, 'g'))) {
      const sequence = [...match[0].matchAll(new RegExp(NUMBER, 'g'))].map(m => Number(m[0]));
      if (sequence.length !== values.length) continue;
      // One introductory label belongs to its collection, not every later
      // collection in the sentence (calculated values may be followed by IDs).
      const before = clause.slice(previousCollectionEnd, match.index);
      previousCollectionEnd = match.index + match[0].length;
      const after = clause.slice(match.index + match[0].length);
      const bare = !before.trim() && /^[.!?\s]*$/.test(after);
      const orderIndex = [...before.matchAll(/\b(?:order|weakest|strongest|ascending|descending|increasing|decreasing|ordre|faible|fort|croissant|décroissant)\b/g)].at(-1)?.index ?? -1;
      const absoluteIndex = [...before.matchAll(/\b(?:absolute|magnitudes?|absolue?s?)\b/g)].at(-1)?.index ?? -1;
      const orderClaim = orderIndex >= 0 && orderIndex > absoluteIndex;
      const absoluteClaim = absoluteIndex >= 0 && absoluteIndex > orderIndex;
      if (spec.claim === 'transformed_values') {
        const valueSet = same([...sequence].sort((a, b) => a - b), [...magnitudes].sort((a, b) => a - b));
        const labelSet = same([...sequence].sort((a, b) => a - b), [...labels].sort((a, b) => a - b));
        // An intact collection of the calculated values also demonstrates the
        // transformation when embedded in subsequent work. Do not require the
        // learner to repeat a particular introductory word. If item identities
        // and calculated values overlap, the collection alone is ambiguous.
        if (!bare && !absoluteClaim && (!valueSet || labelSet)) continue;
        assertions.push(valueSet);
      } else if (spec.claim === 'ascending_order') {
        const labelSet = same([...sequence].sort((a, b) => a - b), [...labels].sort((a, b) => a - b));
        const valueSet = same([...sequence].sort((a, b) => a - b), [...magnitudes].sort((a, b) => a - b));
        if (!labelSet && !valueSet) continue;
        // A complete sequence of declared item identities is itself ordered
        // evidence; it need not be introduced by one particular prose verb.
        // Do not reinterpret an explicitly unordered magnitude collection as
        // ordering evidence (especially when value and label sets overlap).
        if (!bare && absoluteClaim && valueSet && !orderClaim && !/[<>]/.test(match[0])) continue;
        const expected = labelSet ? sorted.map(item => item.label) : sorted.map(item => item.value);
        const direction = [...before.matchAll(/\b(?:strongest\s+to\s+weakest|weakest\s+to\s+strongest|ascending|descending|increasing|decreasing|fort\s+au\s+plus\s+faible|faible\s+au\s+plus\s+fort|décroissant|croissant)\b/g)].at(-1)?.[0] || '';
        const proseDescending = /^(?:strongest|descending|decreasing|fort|décroissant)/.test(direction);
        const descending = proseDescending
          || (/>/.test(match[0]) && !/</.test(match[0]));
        // A contradictory prose direction and inequality cannot prove an order.
        if ((direction && proseDescending && /</.test(match[0])) || (direction && !proseDescending && />/.test(match[0]))) {
          assertions.push(false);
          continue;
        }
        assertions.push(same(descending ? [...sequence].reverse() : sequence, expected));
      }
    }
  }
  return assertions.length > 0 && assertions.every(Boolean);
}
