import { pick, pickArray, DEFAULT_LOCALE } from './i18n.js';
import { leakagePhraseSource, leakagePhraseRegExp, normalizeUnicode } from './matching.js';
import { isAnswerConceptId } from './concept-evidence.js';

function buildPreMasteryLeakagePhrases(cart, locale = DEFAULT_LOCALE) {
  const localized = pickArray(cart.guardrails?.leakage_patterns, locale).value;
  const canonical = pickArray(cart.guardrails?.leakage_patterns, DEFAULT_LOCALE).value;
  const phrases = [...(localized || []), ...(canonical || [])];
  const answer = String(cart.final_answer || '').trim();
  if (/^[A-Za-z]$/.test(answer)) {
    phrases.push(`option ${answer}`, `choice ${answer}`, `statement ${answer}`);
    phrases.push(`answer is ${answer}`, `answer ${answer}`, `correct answer is ${answer}`);
    phrases.push(`${answer} is correct`, `${answer} is true`, `only ${answer}`, `letter ${answer}`);
    phrases.push(`réponse ${answer}`, `la réponse est ${answer}`, `bonne réponse est ${answer}`);
    phrases.push(`${answer} est correct`, `${answer} est correcte`, `${answer} est vrai`, `${answer} est vraie`, `seulement ${answer}`);
  }
  return Array.from(new Set(phrases.map(p => String(p || '').trim()).filter(p => p.length >= 2)))
    .sort((a, b) => b.length - a.length);
}

function numericPhraseVariants(value, locale = DEFAULT_LOCALE) {
  const number = Number(value);
  if (!Number.isFinite(number)) return [];
  const variants = new Set([
    String(number),
    number.toFixed(2),
    number.toFixed(1),
    String(Math.round(number)),
  ]);
  if (locale === 'fr') {
    for (const variant of [...variants]) variants.add(variant.replace('.', ','));
  }
  return [...variants];
}

function isUsefulEarnedPhrase(phrase) {
  const text = String(phrase || '').trim();
  if (text.length < 2) return false;
  if (/^[a-d]$/i.test(text)) return false;
  return /[0-9]/.test(text) && /[xX²^+\-−*/=()]/.test(text);
}

function addEarnedPhrase(phrases, phrase) {
  const text = String(phrase || '').trim();
  if (isUsefulEarnedPhrase(text)) phrases.add(text);
}

function addFormulaSnippets(phrases, formula) {
  const lines = String(formula || '').split(/\n+/).map(line => line.trim()).filter(Boolean);
  for (const line of lines) {
    addEarnedPhrase(phrases, line);
    for (const part of line.split('=').slice(1)) addEarnedPhrase(phrases, part);
  }
}

function earnedPhraseKey(phrase) {
  return normalizeUnicode(String(phrase || '').toLowerCase())
    .replace(/\s+/g, ' ')
    .trim();
}

function directEvidenceOwners(cart, locale = DEFAULT_LOCALE) {
  const owners = new Map();
  for (const id of cart?.concept_order || Object.keys(cart?.concepts || {})) {
    if (isAnswerConceptId(id)) continue;
    const concept = cart.concepts?.[id];
    if (!concept) continue;
    const directPhrases = new Set();
    for (const loc of [locale, DEFAULT_LOCALE]) {
      for (const phrase of pickArray(concept.evidence_keywords, loc).value || []) {
        directPhrases.add(String(phrase || '').trim());
      }
      for (const phrase of numericPhraseVariants(concept.numeric_validation?.expected, loc)) {
        directPhrases.add(phrase);
      }
    }
    for (const phrase of directPhrases) {
      const key = earnedPhraseKey(phrase);
      if (key) owners.set(key, id);
    }
  }
  return owners;
}

function protectEarnedPhrases(reply, phrases) {
  let protectedReply = String(reply || '');
  const protectedValues = [];
  const ordered = [...phrases]
    .map(phrase => String(phrase || '').trim())
    .filter(Boolean)
    .sort((a, b) => b.length - a.length);

  for (const phrase of ordered) {
    const regex = leakagePhraseRegExp(phrase, 'gi');
    if (!regex) continue;
    protectedReply = protectedReply.replace(regex, (match) => {
      const token = `__MAESTRO_EARNED_${protectedValues.length}__`;
      protectedValues.push({ token, value: match });
      return token;
    });
  }

  return {
    text: protectedReply,
    restore(text) {
      let restored = String(text || '');
      for (const { token, value } of protectedValues) {
        restored = restored.replaceAll(token, value);
      }
      return restored;
    },
  };
}

export function buildLitConceptLeakageExceptions(cart, session, locale = DEFAULT_LOCALE) {
  if (!cart?.concepts || !session?.conceptStates) return new Set();
  const phrases = new Set();
  const owners = directEvidenceOwners(cart, locale);
  for (const [id, state] of Object.entries(session.conceptStates)) {
    if (state !== 'LIT') continue;
    const concept = cart.concepts[id];
    if (!concept) continue;

    const expected = concept.numeric_validation?.expected;
    for (const phrase of numericPhraseVariants(expected, locale)) {
      if (phrase.length >= 2) phrases.add(phrase);
    }

    for (const loc of [locale, DEFAULT_LOCALE]) {
      for (const phrase of pickArray(concept.evidence_keywords, loc).value || []) {
        addEarnedPhrase(phrases, phrase);
      }
      addFormulaSnippets(phrases, pick(concept.formula_explanation, loc).value);
    }
  }
  return new Set([...phrases].filter((phrase) => {
    const owner = owners.get(earnedPhraseKey(phrase));
    return !owner || session.conceptStates?.[owner] === 'LIT';
  }));
}

export function redactPreMasteryLeakage(reply, cart, session, locale = DEFAULT_LOCALE) {
  if (!reply || !cart || !session || session.litCount >= session.totalConcepts) return reply;
  const activeBlockedId = (cart.concept_order || Object.keys(cart.concepts || {}))
    .find(id => session.conceptStates?.[id] === 'BLOCKED');
  if (activeBlockedId && isAnswerConceptId(activeBlockedId)) return reply;
  let redacted = reply;
  const quotedReplacement = locale === 'fr' ? '"l’énoncé à vérifier"' : '"the statement to check"';
  const inlineReplacement = locale === 'fr' ? 'l’expression à vérifier' : 'the expression to check';
  const litExceptions = buildLitConceptLeakageExceptions(cart, session, locale);
  const earnedProtection = protectEarnedPhrases(redacted, litExceptions);
  redacted = earnedProtection.text;

  for (const phrase of buildPreMasteryLeakagePhrases(cart, locale)) {
    if (litExceptions.has(String(phrase || '').trim())) continue;
    const source = leakagePhraseSource(phrase);
    const phraseRegex = leakagePhraseRegExp(phrase, 'gi');
    if (!source || !phraseRegex) continue;
    redacted = redacted.replace(new RegExp(`"[^"]*${source}[^"]*"`, 'gi'), quotedReplacement);
    redacted = redacted.replace(new RegExp(`“[^”]*${source}[^”]*”`, 'gi'), quotedReplacement);
    redacted = redacted.replace(
      new RegExp(`\\b(?:statement|option|choice)\\s+[A-Za-z]\\s*[:\\-]?\\s*[^.?!\\n]*${source}[^.?!\\n]*`, 'gi'),
      locale === 'fr' ? 'l’énoncé à vérifier' : 'the statement to check',
    );
    redacted = redacted.replace(phraseRegex, inlineReplacement);
  }
  return earnedProtection.restore(redacted);
}
