import { pick, pickArray, DEFAULT_LOCALE } from './i18n.js';
import { leakagePhraseSource, leakagePhraseRegExp, normalizeUnicode, stripInternalTrackerLanguage } from './matching.js';
import { findNumericMismatchFeedback, isAnswerConceptId } from './concept-evidence.js';
import { acceptedAlgebraicResultFacts, acceptedSolutionCompletion } from './solution-completion.js';
import { evaluateExactPolynomialRelation } from './learner-math-assessment.js';
import { numericResultAssertionStatus } from './numeric-result-evidence.js';

function buildPreMasteryLeakageCandidates(cart, locale = DEFAULT_LOCALE) {
  const localized = pickArray(cart.guardrails?.leakage_patterns, locale).value;
  const canonical = pickArray(cart.guardrails?.leakage_patterns, DEFAULT_LOCALE).value;
  const candidates = [
    ...(localized || []).map(phrase => ({ phrase, origin: { kind: 'guardrail', locale } })),
    ...(canonical || []).map(phrase => ({ phrase, origin: { kind: 'guardrail', locale: DEFAULT_LOCALE } })),
  ];
  const answer = String(cart.final_answer || '').trim();
  if (/^[A-Za-z]$/.test(answer)) {
    const choiceOrigin = { kind: 'declared_choice', choice_id: answer };
    for (const phrase of [
      `option ${answer}`, `choice ${answer}`, `statement ${answer}`,
      `answer is ${answer}`, `answer ${answer}`, `correct answer is ${answer}`,
      `${answer} is correct`, `${answer} is true`, `only ${answer}`, `letter ${answer}`,
      `réponse ${answer}`, `la réponse est ${answer}`, `bonne réponse est ${answer}`,
      `${answer} est correct`, `${answer} est correcte`, `${answer} est vrai`, `${answer} est vraie`, `seulement ${answer}`,
    ]) candidates.push({ phrase, origin: choiceOrigin });
  }
  const unique = new Map();
  for (const candidate of candidates) {
    const phrase = String(candidate.phrase || '').trim();
    if (phrase.length < 2) continue;
    const key = phrase.toLocaleLowerCase();
    const existing = unique.get(key) || { phrase, origins: [] };
    existing.origins.push(candidate.origin);
    unique.set(key, existing);
  }
  return [...unique.values()].sort((a, b) => b.phrase.length - a.phrase.length);
}

function acceptedDisclosureFacts(cart, session, locale) {
  const facts = acceptedAlgebraicResultFacts(cart, session, locale);
  if (facts.length !== 2) return null;
  const source = facts.find(fact => fact.role === 'source_result');
  const choice = facts.find(fact => fact.role === 'choice_match');
  if (!source || !choice || source.value !== choice.value
    || choice.choice_id !== cart.final_answer
    || source.route_id !== choice.route_id
    || source.turn !== choice.turn
    || source.result_claim_id !== choice.result_claim_id
    || source.result_payload_sha256 !== choice.result_payload_sha256
    || source.result_source_sha256 !== choice.result_source_sha256
    || source.proof_sha256 !== choice.proof_sha256
    || source.contract_sha256 !== choice.contract_sha256
    || source.source_sha256 !== choice.source_sha256
    || !source.relationship_id || !choice.relationship_id
    || source.relationship_id === choice.relationship_id) return null;
  const route = cart.solution_routes?.find(item => item.id === source.route_id);
  if (!Array.isArray(route?.variables) || route.variables.length === 0) return null;
  return { source, choice, route };
}

function authorizedLeakageCandidate(candidate, authority) {
  if (!authority) return false;
  if (candidate.origins.some(origin => origin.kind === 'declared_choice'
    && origin.choice_id === authority.choice.choice_id)) return true;
  if (!candidate.origins.some(origin => origin.kind === 'guardrail')) return false;
  const verdict = evaluateExactPolynomialRelation(
    candidate.phrase,
    authority.source.value,
    authority.route.variables,
    { role: 'source_fact', ownership: 'unbound' },
  );
  return verdict?.status === 'supported' && verdict?.relation === 'equivalent';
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
  // Thousands-separated integer form ("14 940"), matching how source booklets and
  // cartridge leakage patterns spell the same value.
  const rounded = Math.round(number);
  if (Number.isInteger(rounded) && Math.abs(rounded) >= 1000) {
    const digits = String(rounded);
    for (const separator of [' ', ',', '\u00a0']) {
      variants.add(digits.replace(/\B(?=(\d{3})+(?!\d))/g, separator));
    }
  }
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

/**
 * Separator-insensitive key for earned-value comparison. Cartridges declare leakage
 * patterns in the source booklet's printed shape ("14 940") while numeric validations
 * store the same value unspaced ("14940"), so the earned-value exemption must treat
 * both spellings as one value. Without this, a value the learner already produced is
 * redacted as if it were unearned.
 */
function looseNumericKey(phrase) {
  return normalizeUnicode(String(phrase || '').toLowerCase()).replace(/[\s\u00a0]/g, '');
}

/** A leakage phrase that leads with a value ("14 940", "1494 hours") rather than a worded statement. */
function isNumericLeakagePhrase(phrase) {
  return /^\s*-?[\d.,\s\u00a0]+\S*\s*$/.test(String(phrase || '').trim())
    || /^\s*-?\d/.test(String(phrase || '').trim());
}

function removeOrphanedPlaceholderSentences(text, locale = DEFAULT_LOCALE) {
  const placeholder = locale === 'fr' ? /\[valeur à calculer\]/iu : /\[value to compute\]/iu;
  const parts = String(text || '').split(/(?<=[.!?])\s+/u);
  if (!parts.some(part => placeholder.test(part))) return text;
  const usable = parts.filter(part => !placeholder.test(part) && /\p{L}/u.test(part));
  // Never leave a numerical sentence with a hole in it. Keep independent teaching
  // clauses (often the next prompt) intact; if the whole reply depended on the
  // hidden value, retain the placeholder so the delivery guard can request recovery.
  return usable.length ? usable.join(' ') : text;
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
  // A verified alternative route earns its numeric results without claiming
  // the canonical methods were mastered. Redaction must not erase those same
  // results from a learner-derived concern merely because graph nodes are unlit.
  const receipt = acceptedSolutionCompletion(cart, session);
  const route = receipt && cart.solution_routes?.find(item => item.id === receipt.route_id);
  const verifiedKeys = new Set();
  for (const requirement of route?.evidence_requirements || []) {
    if (requirement.type !== 'concept_numeric_result') continue;
    const expected = cart.concepts?.[requirement.concept_id]?.numeric_validation?.expected;
    for (const phrase of numericPhraseVariants(expected, locale)) {
      phrases.add(phrase);
      verifiedKeys.add(looseNumericKey(phrase));
    }
  }
  return new Set([...phrases].filter((phrase) => {
    if (verifiedKeys.has(looseNumericKey(phrase))) return true;
    const owner = owners.get(earnedPhraseKey(phrase));
    return !owner || session.conceptStates?.[owner] === 'LIT';
  }));
}

export function redactPreMasteryLeakage(reply, cart, session, locale = DEFAULT_LOCALE,
  { studentMessage = '', includeAcceptedAlgebraicFacts = false } = {}) {
  if (!reply || !cart || !session || session.litCount >= session.totalConcepts) return reply;
  // An exact source-authored correction of a quantity the learner already
  // attempted incorrectly is teaching, not an unearned answer disclosure.
  // The final math/disclosure guard still validates this unchanged text.
  if (studentMessage && Object.entries(cart.concepts || {}).some(([conceptId, concept]) => {
    const correction = pick(concept.numeric_validation?.feedback_if_wrong, locale).value;
    return correction && (correction === reply || stripInternalTrackerLanguage(correction) === reply)
      && (numericResultAssertionStatus(studentMessage, concept, locale) === 'contradicted'
        || findNumericMismatchFeedback(concept, studentMessage, locale,
          { cart, targetId: conceptId, requireOwnedClaim: true }) === correction);
  })) return reply;
  const activeBlockedId = (cart.concept_order || Object.keys(cart.concepts || {}))
    .find(id => session.conceptStates?.[id] === 'BLOCKED');
  if (activeBlockedId && isAnswerConceptId(activeBlockedId)) return reply;
  let redacted = reply;
  const quotedReplacement = locale === 'fr' ? '"l’énoncé à vérifier"' : '"the statement to check"';
  const expressionReplacement = locale === 'fr' ? 'l’expression à vérifier' : 'the expression to check';
  // A redacted *value* keeps its slot readable as "compute this" instead of becoming a
  // noun phrase in a numeric position, which produced broken sentences such as
  // "y = 15 000 − 10(6) = the expression to check litres left."
  const valueReplacement = locale === 'fr' ? '[valeur à calculer]' : '[value to compute]';
  const litExceptions = buildLitConceptLeakageExceptions(cart, session, locale);
  // Disclosure and mastery are different questions. A source-validated number
  // the learner already wrote in a prior turn is no longer hidden, even if the
  // graph has not yet credited its concept. Keep that history out of graph
  // evidence; it only prevents a worked explanation from being mangled.
  for (const [id, concept] of Object.entries(cart.concepts || {})) {
    if (session.conceptStates?.[id] === 'LIT') continue;
    const verifiedEarlier = Array.isArray(session.history) && session.history.some(entry =>
      entry?.role === 'user' && numericResultAssertionStatus(entry.content, concept, locale) === 'verified');
    const verifiedThisTurn = studentMessage
      && numericResultAssertionStatus(studentMessage, concept, locale) === 'verified';
    if (!verifiedEarlier && !verifiedThisTurn) continue;
    for (const variant of numericPhraseVariants(concept.numeric_validation?.expected, locale)) {
      litExceptions.add(variant);
    }
  }
  const earnedKeys = new Set([...litExceptions].map(looseNumericKey));
  // An unearned step's declared expected value is that step's answer, so stating it
  // before mastery is disclosure even when the cartridge never listed it as a leakage
  // pattern. Saved case: s4q06 low-engagement T4 delivered "A = sin⁻¹(0.7585) ≈ 49°"
  // while `applies_inverse_sine` was unearned; "49" appeared only among the answer
  // choices, so it is still withheld. Values labelled on the figure are the learner's
  // own givens and stay visible.
  // Values printed in either the prompt or diagram are learner-visible givens,
  // not hidden step answers. Protect both source planes so later concepts cannot
  // cause ordinary prompt data (for example 10 and 12 in a dataset) to be masked.
  const sourceGivenValues = [
    ...(cart.concept_order || Object.keys(cart.concepts || {})).flatMap(id => cart.concepts?.[id]?.source_collection?.values || []),
  ];
  const givenText = `${pick(cart.problem_text, locale).value || ''} ${pick(cart.diagram?.description, locale).value || ''}`
    .replace(/[\s\u00a0]/g, '');
  const unearnedAnswers = [];
  for (const id of cart.concept_order || Object.keys(cart.concepts || {})) {
    if (session.conceptStates?.[id] === 'LIT') continue;
    const expected = cart.concepts?.[id]?.numeric_validation?.expected;
    for (const variant of numericPhraseVariants(expected, locale)) {
      if (variant.length < 2) continue;
      const declaredSourceGiven = sourceGivenValues.some(value => looseNumericKey(value) === looseNumericKey(variant));
      if (declaredSourceGiven && givenText.includes(variant.replace(/[\s\u00a0]/g, ''))) continue;
      unearnedAnswers.push(variant);
    }
  }
  const candidates = buildPreMasteryLeakageCandidates(cart, locale);
  const sourceAuthority = includeAcceptedAlgebraicFacts
    ? acceptedDisclosureFacts(cart, session, locale)
    : null;
  const authorizedCandidateKeys = new Set(candidates
    .filter(candidate => authorizedLeakageCandidate(candidate, sourceAuthority))
    .map(candidate => candidate.phrase.toLocaleLowerCase()));
  const phrases = [...new Set([...candidates.map(candidate => candidate.phrase), ...unearnedAnswers])]
    .sort((a, b) => b.length - a.length);
  const earnedProtection = protectEarnedPhrases(redacted, litExceptions);
  redacted = earnedProtection.text;

  for (const phrase of phrases) {
    if (litExceptions.has(String(phrase || '').trim())) continue;
    if (authorizedCandidateKeys.has(String(phrase || '').toLocaleLowerCase())) continue;
    // Separator-insensitive exemption: the declared pattern "14 940" and the earned
    // value "14940" are the same value, so masking it would hide earned work.
    if (earnedKeys.has(looseNumericKey(phrase))) continue;
    const source = leakagePhraseSource(phrase);
    const phraseRegex = leakagePhraseRegExp(phrase, 'gi');
    if (!source || !phraseRegex) continue;
    redacted = redacted.replace(new RegExp(`"[^"]*${source}[^"]*"`, 'gi'), quotedReplacement);
    redacted = redacted.replace(new RegExp(`“[^”]*${source}[^”]*”`, 'gi'), quotedReplacement);
    redacted = redacted.replace(
      new RegExp(`\\b(?:statement|option|choice)\\s+[A-Za-z]\\s*[:\\-]?\\s*[^.?!\\n]*${source}[^.?!\\n]*`, 'gi'),
      locale === 'fr' ? 'l’énoncé à vérifier' : 'the statement to check',
    );
    redacted = redacted.replace(
      phraseRegex,
      isNumericLeakagePhrase(phrase) ? valueReplacement : expressionReplacement,
    );
  }
  return removeOrphanedPlaceholderSentences(earnedProtection.restore(redacted), locale);
}
