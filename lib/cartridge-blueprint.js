import { compileCartridge } from './cartridge-compiler.js';
import { conceptHasEvidence } from './concept-evidence.js';
import { leakagePhraseMatch } from './matching.js';

const NEGATIVE_SAMPLES = {
  en: 'The weather is pleasant today.',
  fr: 'La météo est agréable aujourd’hui.',
};

function required(value, field) {
  if (value === undefined || value === null) throw new Error(`blueprint: missing ${field}`);
  return value;
}

function localized(value, field) {
  required(value, field);
  if (typeof value?.en !== 'string' || typeof value?.fr !== 'string') {
    throw new Error(`blueprint: ${field} requires en and fr strings`);
  }
  return value;
}

function localizedArrays(value, field) {
  required(value, field);
  if (!Array.isArray(value?.en) || !Array.isArray(value?.fr)) {
    throw new Error(`blueprint: ${field} requires en and fr arrays`);
  }
  return value;
}

export function buildCartridgeFromBlueprint(blueprint, { source = 'blueprint' } = {}) {
  if (!blueprint || typeof blueprint !== 'object' || Array.isArray(blueprint)) {
    throw new Error('blueprint must be an object');
  }
  if (blueprint.blueprint_version !== 1) throw new Error('blueprint: blueprint_version must be 1');
  if (!Array.isArray(blueprint.steps) || blueprint.steps.length === 0) {
    throw new Error('blueprint: steps must be a non-empty array');
  }

  const concepts = {};
  const conceptOrder = [];
  blueprint.steps.forEach((step, index) => {
    const id = String(required(step.id, `steps[${index}].id`)).trim();
    if (!/^[a-z][a-z0-9_]*$/.test(id)) throw new Error(`blueprint: invalid step id: ${id}`);
    if (concepts[id]) throw new Error(`blueprint: duplicate step id: ${id}`);
    const dependsOn = step.depends_on === undefined
      ? (index === 0 ? [] : [blueprint.steps[index - 1].id])
      : step.depends_on;
    concepts[id] = {
      description: localized(step.description, `steps[${index}].description`),
      evidence_keywords: localizedArrays(step.evidence, `steps[${index}].evidence`),
      depends_on: dependsOn,
      state: dependsOn.length === 0 ? 'BLOCKED' : 'UNLIT',
      formula_explanation: localized(step.explanation, `steps[${index}].explanation`),
      ...(step.evidence_validations ? { evidence_validations: step.evidence_validations } : {}),
      ...(step.source_collection ? { source_collection: step.source_collection } : {}),
      ...(step.numeric_validation ? { numeric_validation: step.numeric_validation } : {}),
      ...(step.validation_pattern ? { validation_pattern: step.validation_pattern } : {}),
      ...(step.misconceptions ? { misconceptions: step.misconceptions } : {}),
      ...(step.recovery_scaffold ? { recovery_scaffold: step.recovery_scaffold } : {}),
      ...(step.prompt_boundary ? { prompt_boundary: step.prompt_boundary } : {}),
      ...(step.requires_choice_letter === true ? { requires_choice_letter: true } : {}),
    };
    conceptOrder.push(id);
  });

  for (const [index, conceptId] of conceptOrder.entries()) {
    const concept = concepts[conceptId];
    for (const dependencyId of concept.depends_on) {
      const dependencyIndex = conceptOrder.indexOf(dependencyId);
      if (dependencyIndex < 0) throw new Error(`blueprint: ${conceptId} depends on missing step ${dependencyId}`);
      if (dependencyIndex >= index) throw new Error(`blueprint: ${conceptId} must depend only on earlier steps`);
    }
    const hasDeclarativeEvidence = Boolean(
      concept.evidence_validations?.length
      || concept.numeric_validation
      || concept.validation_pattern,
    );
    if (!hasDeclarativeEvidence && index < conceptOrder.length - 1 && !concept.recovery_scaffold) {
      throw new Error(`blueprint: language/manual step ${conceptId} requires recovery_scaffold`);
    }
    if (!hasDeclarativeEvidence) {
      for (const locale of ['en', 'fr']) {
        if (concept.evidence_keywords[locale].length < 2) {
          throw new Error(`blueprint: language/manual step ${conceptId} requires at least two ${locale} evidence forms`);
        }
      }
    }
  }

  const cartridge = {
    cartridge_version: blueprint.cartridge_version || '6.1.0',
    question_id: String(required(blueprint.question_id, 'question_id')),
    question_type: String(required(blueprint.question_type, 'question_type')),
    question_title: localized(blueprint.title, 'title'),
    problem_text: localized(blueprint.problem, 'problem'),
    strategy_overview: localized(blueprint.strategy, 'strategy'),
    final_answer: String(required(blueprint.final_answer, 'final_answer')),
    solution_path: required(blueprint.solution_path, 'solution_path').map((item, index) =>
      localized(item, `solution_path[${index}]`)),
    global_config: blueprint.global_config || { locale: 'quebec' },
    conversation_anchors: {
      intro_hook: localized(blueprint.intro_hook, 'intro_hook'),
      ...(blueprint.conversation_anchors || {}),
    },
    guardrails: {
      leakage_patterns: localizedArrays(blueprint.leakage_patterns, 'leakage_patterns'),
      ...(blueprint.guardrails || {}),
    },
    concept_order: conceptOrder,
    concepts,
    diagram: blueprint.diagram ?? null,
    diagram_visible: blueprint.diagram_visible ?? Boolean(blueprint.diagram),
    ...(blueprint.concept_tag ? { concept_tag: blueprint.concept_tag } : {}),
    ...(blueprint.study_tip ? { study_tip: blueprint.study_tip } : {}),
    ...(blueprint.final_reflection ? { final_reflection: blueprint.final_reflection } : {}),
    ...(blueprint.evidence_implications ? { evidence_implications: blueprint.evidence_implications } : {}),
    ...(blueprint.source_provenance ? { source_provenance: blueprint.source_provenance } : {}),
  };

  const compiled = compileCartridge(cartridge, { source, strict: true });
  for (const locale of ['en', 'fr']) {
    const intro = compiled.conversation_anchors.intro_hook[locale];
    for (const protectedPhrase of compiled.guardrails.leakage_patterns[locale]) {
      if (leakagePhraseMatch(intro, protectedPhrase)) {
        throw new Error(`${source}: intro_hook.${locale} leaks protected phrase: ${protectedPhrase}`);
      }
    }
  }
  for (const conceptId of compiled.concept_order) {
    const concept = compiled.concepts[conceptId];
    for (const locale of ['en', 'fr']) {
      const samples = concept.evidence_keywords[locale];
      const executable = samples.some(sample => conceptHasEvidence(
        concept,
        String(sample),
        locale,
        { cart: compiled, conceptId },
      ));
      if (!executable) {
        throw new Error(`${source}: ${conceptId} has no executable ${locale} evidence sample`);
      }
      if (conceptHasEvidence(concept, NEGATIVE_SAMPLES[locale], locale, { cart: compiled, conceptId })) {
        throw new Error(`${source}: ${conceptId} accepts unrelated ${locale} evidence`);
      }
    }
  }
  return compiled;
}
