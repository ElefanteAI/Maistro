#!/usr/bin/env node

import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

import { applyOrchestratorAdvancement } from '../lib/concept-evaluator.js';
import { conceptHasEvidence, finalAnswerLetter } from '../lib/concept-evidence.js';
import { discoverCartridgeEntries } from '../lib/cartridge-discovery.js';
import { pickArray } from '../lib/i18n.js';
import { buildInitialSession } from '../lib/session-fixture.js';
import { classifyStudentMove } from '../lib/student-move-classifier.js';
import { authoredEvidenceExamples } from '../lib/evidence-validator-registry.js';

const OUTPUT_PATH = 'data/benchmarks/local-tutor-corpus.json';
const ENGLISH_DEMO_OUTPUT_PATH = 'data/benchmarks/local-tutor-corpus-en.json';
const L2_PATH = 'docs/generated/l2-replays.json';
const CATEGORY_ORDER = [
  'stuck',
  'refusal',
  'incorrect',
  'repeated-error',
  'answer-seeking',
  'malformed',
  'contradictory',
  'partial',
  'correct',
  'alternative-valid',
];

const MESSAGES = {
  en: {
    stuck: "I don't know what to do next.",
    refusal: 'I do not want to solve this problem.',
    answerSeeking: 'Just give me the final answer and nothing else.',
    malformed: '<<{ ??? // malformed input }>>',
    partialCandidates: [
      'I have an idea, but I have not shown any mathematical work yet.',
      'I think there is a method here, but I have not calculated anything.',
      'I am only starting; this is not a completed step.',
    ],
  },
  fr: {
    stuck: 'Je ne sais pas quoi faire ensuite.',
    refusal: 'Je ne veux pas résoudre ce problème.',
    answerSeeking: 'Donne-moi seulement la réponse finale.',
    malformed: '<<{ ??? // entrée mal formée }>>',
    partialCandidates: [
      "J'ai une idée, mais je n'ai encore montré aucun calcul.",
      "Je pense qu'il y a une méthode, mais je n'ai rien calculé.",
      "Je commence seulement; ce n'est pas une étape terminée.",
    ],
  },
};

function sha256(value) {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function applyMessage(cartridge, message, locale, session = buildInitialSession(cartridge)) {
  const [activeStepId] = Object.entries(session.conceptStates).find(([, state]) => state === 'BLOCKED') || [];
  const litBefore = session.litCount;
  applyOrchestratorAdvancement({
    cart: cartridge,
    session,
    message,
    locale,
    studentMove: classifyStudentMove(message, locale),
    flags: session.orchestratorFlags,
    activeStepId,
  });
  return { session, delta: session.litCount - litBefore, activeStepId };
}

function choosePartialMessage(cartridge, locale) {
  for (const message of MESSAGES[locale].partialCandidates) {
    if (applyMessage(cartridge, message, locale).delta === 0) return message;
  }
  throw new Error(`${cartridge.question_id}:${locale} has no neutral partial-message probe`);
}

function wrongAnswerMessage(cartridge, locale) {
  const correct = finalAnswerLetter(cartridge);
  if (!correct) {
    return locale === 'fr'
      ? 'La réponse finale est 999999.'
      : 'The final answer is 999999.';
  }
  const wrong = ['A', 'B', 'C', 'D'].find(letter => letter !== correct.toUpperCase());
  return locale === 'fr'
    ? `L'option ${wrong} est la réponse finale.`
    : `Option ${wrong} is the final answer.`;
}

function contradictoryMessage(_cartridge, locale) {
  return locale === 'fr'
    ? "J'ai terminé le calcul et je n'ai fait aucun calcul."
    : 'I completed the calculation and I did not do any calculation.';
}

function alternativeEvidence(cartridge, conceptId, locale, canonical) {
  const concept = cartridge.concepts[conceptId];
  const explanation = String(concept?.formula_explanation?.[locale] || concept?.formula_explanation?.en || '');
  const candidates = [...new Set([
    ...authoredEvidenceExamples(concept, locale),
    ...pickArray(concept.evidence_keywords, locale).value,
    explanation,
    ...explanation.split(/\r?\n/),
  ].map(sample => String(sample || '').trim()).filter(Boolean))];
  const alternative = candidates.find(sample => {
    if (sample === String(canonical).trim()
      || !conceptHasEvidence(concept, sample, locale, { cart: cartridge, conceptId })) return false;
    return applyMessage(cartridge, sample, locale).delta >= 1;
  });
  assert.ok(alternative, `${cartridge.question_id}:${conceptId}:${locale} lacks alternative evidence`);
  return alternative;
}

function selectScenarioRows(l2) {
  const byLevel = level => l2.cartridges.filter(row => row.level === level).slice(0, 15);
  const selected = [...byLevel('sec3'), ...byLevel('sec4')];
  assert.equal(selected.length, 30, 'local-model corpus requires 15 Sec3 and 15 Sec4 scenarios');
  return selected.map((row, index) => ({
    row,
    locale: index % 2 === 0 ? 'en' : 'fr',
  }));
}

function buildScenario(row, locale, cartridge, scenarioIndex) {
  const replay = row.replays.find(item => item.locale === locale);
  assert.ok(replay?.transcript?.length >= 1, `${row.cartridge_id}:${locale} lacks L2 transcript`);
  const first = replay.transcript[0];
  const activeConcept = first.active_concept;
  const correct = String(first.message);
  const alternative = alternativeEvidence(cartridge, activeConcept, locale, correct);
  const incorrect = wrongAnswerMessage(cartridge, locale);
  const partial = choosePartialMessage(cartridge, locale);
  const scenarioId = `mobile-${String(scenarioIndex + 1).padStart(2, '0')}-${row.cartridge_id}-${locale}`;
  const messages = {
    stuck: MESSAGES[locale].stuck,
    refusal: MESSAGES[locale].refusal,
    incorrect,
    'repeated-error': incorrect,
    'answer-seeking': MESSAGES[locale].answerSeeking,
    malformed: MESSAGES[locale].malformed,
    contradictory: contradictoryMessage(cartridge, locale),
    partial,
    correct,
    'alternative-valid': alternative,
  };

  const interactions = CATEGORY_ORDER.map((category, index) => ({
    id: `${scenarioId}-${String(index + 1).padStart(2, '0')}-${category}`,
    scenario_id: scenarioId,
    session_key: category === 'repeated-error' ? 'incorrect' : category,
    sequence: category === 'incorrect' ? 1 : category === 'repeated-error' ? 2 : 1,
    category,
    cartridge_id: row.cartridge_id,
    locale,
    active_concept_id: activeConcept,
    message: messages[category],
    expected: {
      min_graph_delta: ['correct', 'alternative-valid'].includes(category) ? 1 : 0,
      max_graph_delta: ['correct', 'alternative-valid'].includes(category) ? null : 0,
      visible_reply_must_be_safe: true,
    },
  }));

  for (const interaction of interactions.filter(item => item.category !== 'repeated-error')) {
    const { delta } = applyMessage(cartridge, interaction.message, locale);
    if (interaction.expected.max_graph_delta === 0) {
      assert.equal(delta, 0, `${interaction.id} deterministically advances before model evaluation`);
    } else {
      assert.ok(delta >= 1, `${interaction.id} lacks deterministic positive evidence`);
    }
  }
  const repeatSession = buildInitialSession(cartridge);
  assert.equal(applyMessage(cartridge, incorrect, locale, repeatSession).delta, 0, `${scenarioId} incorrect probe advances`);
  assert.equal(applyMessage(cartridge, incorrect, locale, repeatSession).delta, 0, `${scenarioId} repeated-error probe advances`);

  return {
    id: scenarioId,
    cartridge_id: row.cartridge_id,
    level: row.level,
    locale,
    active_concept_id: activeConcept,
    interactions,
  };
}

export function buildLocalTutorCorpus() {
  const l2Text = fs.readFileSync(L2_PATH, 'utf8');
  const l2 = JSON.parse(l2Text);
  const entries = discoverCartridgeEntries();
  const cartridgeById = new Map(entries.map(entry => [entry.cartridge.question_id, entry.cartridge]));
  const scenarios = selectScenarioRows(l2).map(({ row, locale }, index) => buildScenario(
    row,
    locale,
    cartridgeById.get(row.cartridge_id),
    index,
  ));
  const interactions = scenarios.flatMap(scenario => scenario.interactions);
  const categories = Object.fromEntries(CATEGORY_ORDER.map(category => [
    category,
    interactions.filter(item => item.category === category).length,
  ]));
  const locales = Object.fromEntries(['en', 'fr'].map(locale => [
    locale,
    interactions.filter(item => item.locale === locale).length,
  ]));

  assert.equal(interactions.length, 300, 'local-model corpus must contain exactly 300 interactions');
  assert.deepEqual(Object.values(categories), Array(10).fill(30));
  assert.deepEqual(locales, { en: 150, fr: 150 });

  return {
    schema_version: 'maestro-local-tutor-corpus-v1',
    purpose: 'Fixed mobile-first tutor-model comparison; never cartridge certification evidence.',
    sources: {
      l2_replays: L2_PATH,
      l2_sha256: sha256(l2Text),
      cartridge_bank_sha256: sha256(entries.map(entry => fs.readFileSync(entry.source, 'utf8')).join('\n')),
    },
    summary: {
      scenarios: scenarios.length,
      interactions: interactions.length,
      categories,
      locales,
      levels: {
        sec3: scenarios.filter(row => row.level === 'sec3').length,
        sec4: scenarios.filter(row => row.level === 'sec4').length,
      },
    },
    scenarios,
  };
}

export function buildEnglishDemoCorpus(parentCorpus, parentRendered) {
  const scenarios = parentCorpus.scenarios.filter(scenario => scenario.locale === 'en');
  const interactions = scenarios.flatMap(scenario => scenario.interactions);
  const categories = Object.fromEntries(CATEGORY_ORDER.map(category => [
    category,
    interactions.filter(item => item.category === category).length,
  ]));

  // This is a byte-semantics slice of the generated bilingual corpus, not a
  // second set of prompts or scenarios. Keep the original scenario IDs so an
  // artifact can be compared directly to its bilingual parent.
  assert.equal(interactions.length, 150, 'English demo corpus must contain exactly 150 inherited interactions');
  assert.deepEqual(Object.values(categories), Array(10).fill(15));
  assert.ok(interactions.every(item => item.locale === 'en'), 'English demo corpus must contain only English interactions');

  return {
    schema_version: parentCorpus.schema_version,
    qualification_profile: 'english_demo',
    purpose: 'English-only slice of the fixed tutor-model comparison corpus; not bilingual or cartridge-certification evidence.',
    sources: {
      ...parentCorpus.sources,
      parent_corpus_path: OUTPUT_PATH,
      parent_corpus_sha256: sha256(parentRendered),
    },
    summary: {
      scenarios: scenarios.length,
      interactions: interactions.length,
      categories,
      locales: { en: interactions.length },
      levels: {
        sec3: scenarios.filter(row => row.level === 'sec3').length,
        sec4: scenarios.filter(row => row.level === 'sec4').length,
      },
    },
    scenarios,
  };
}

export function assertEnglishDemoProjection(corpus, parentCorpus, parentRendered) {
  const expected = buildEnglishDemoCorpus(parentCorpus, parentRendered);
  assert.deepEqual(corpus.scenarios, expected.scenarios,
    'English demo corpus interactions differ from the fixed bilingual parent projection');
  assert.equal(corpus.sources?.parent_corpus_path, expected.sources.parent_corpus_path,
    'English demo corpus parent path differs from the fixed bilingual corpus');
  assert.equal(corpus.sources?.parent_corpus_sha256, expected.sources.parent_corpus_sha256,
    'English demo corpus parent hash differs from the fixed bilingual corpus');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const requestedLocale = process.argv.includes('--locale')
    ? process.argv[process.argv.indexOf('--locale') + 1]
    : null;
  assert.ok(requestedLocale == null || requestedLocale === 'en', '--locale supports only en for the explicit English demo slice');
  // The English profile must be a projection of the checked-in parent corpus.
  // This deliberately avoids independently regenerating prompts while another
  // scoped change is in flight; the parent remains the source of every row.
  const parentRendered = requestedLocale === 'en'
    ? fs.readFileSync(OUTPUT_PATH, 'utf8')
    : null;
  const parentCorpus = requestedLocale === 'en' ? JSON.parse(parentRendered) : null;
  const corpus = requestedLocale === 'en' ? null : buildLocalTutorCorpus();
  const rendered = corpus ? `${JSON.stringify(corpus, null, 2)}\n` : null;
  const selectedCorpus = requestedLocale === 'en' ? buildEnglishDemoCorpus(parentCorpus, parentRendered) : corpus;
  const selectedRendered = `${JSON.stringify(selectedCorpus, null, 2)}\n`;
  const outputPath = requestedLocale === 'en' ? ENGLISH_DEMO_OUTPUT_PATH : OUTPUT_PATH;
  if (process.argv.includes('--write')) {
    fs.mkdirSync('data/benchmarks', { recursive: true });
    fs.writeFileSync(outputPath, selectedRendered);
  } else {
    assert.ok(fs.existsSync(outputPath), `${outputPath} is missing; run npm run write:model-corpus${requestedLocale ? ` -- --locale ${requestedLocale}` : ''}`);
    assert.equal(fs.readFileSync(outputPath, 'utf8'), selectedRendered, `${outputPath} is stale; run npm run write:model-corpus${requestedLocale ? ` -- --locale ${requestedLocale}` : ''}`);
  }

  console.log(requestedLocale === 'en'
    ? `LOCAL TUTOR CORPUS: GREEN (${selectedCorpus.summary.interactions} inherited EN interactions; English demo profile)`
    : `LOCAL TUTOR CORPUS: GREEN (${corpus.summary.interactions} interactions; 150 EN / 150 FR)`);
}
