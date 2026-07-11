function fail(source, message) {
  throw new Error(`${source}: ${message}`);
}

function requireObject(value, source, field) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    fail(source, `${field} must be an object`);
  }
}

function requireNonEmptyStringArray(value, source, field) {
  if (!Array.isArray(value) || value.length === 0) {
    fail(source, `${field} must be a non-empty array`);
  }
  if (value.some(item => typeof item !== 'string' || item.trim() === '')) {
    fail(source, `${field} must contain only non-empty strings`);
  }
}

export function compileCartridge(cartridge, { source = 'cartridge' } = {}) {
  requireObject(cartridge, source, 'cartridge');

  const questionId = String(cartridge.question_id || '').trim();
  if (!questionId) fail(source, 'missing question_id');

  requireObject(cartridge.concepts, source, 'concepts');
  if (!Array.isArray(cartridge.concept_order) || cartridge.concept_order.length === 0) {
    fail(source, 'concept_order must be a non-empty array');
  }

  const conceptIds = Object.keys(cartridge.concepts);
  const orderedIds = new Set();
  for (const conceptId of cartridge.concept_order) {
    if (orderedIds.has(conceptId)) fail(source, `duplicate concept_order entry: ${conceptId}`);
    orderedIds.add(conceptId);
    if (!Object.hasOwn(cartridge.concepts, conceptId)) {
      fail(source, `concept_order references missing concept: ${conceptId}`);
    }
  }

  for (const conceptId of conceptIds) {
    if (!orderedIds.has(conceptId)) {
      fail(source, `concept is unreachable because it is absent from concept_order: ${conceptId}`);
    }
    const concept = cartridge.concepts[conceptId];
    const dependencies = concept?.depends_on;
    if (!Array.isArray(dependencies)) fail(source, `${conceptId}.depends_on must be an array`);
    const seenDependencies = new Set();
    for (const dependencyId of dependencies) {
      if (seenDependencies.has(dependencyId)) {
        fail(source, `${conceptId} has duplicate dependency: ${dependencyId}`);
      }
      seenDependencies.add(dependencyId);
      if (!Object.hasOwn(cartridge.concepts, dependencyId)) {
        fail(source, `${conceptId} depends on missing concept: ${dependencyId}`);
      }
    }

    if (concept.prompt_boundary !== undefined) {
      requireObject(concept.prompt_boundary, source, `${conceptId}.prompt_boundary`);
      const blockedTerms = concept.prompt_boundary.blocked_terms;
      requireObject(blockedTerms, source, `${conceptId}.prompt_boundary.blocked_terms`);
      for (const locale of ['en', 'fr']) {
        requireNonEmptyStringArray(
          blockedTerms[locale],
          source,
          `${conceptId}.prompt_boundary.blocked_terms.${locale}`,
        );
      }
    }
  }

  const visited = new Set();
  const active = new Set();
  const path = [];
  function visit(conceptId) {
    if (active.has(conceptId)) {
      const cycleStart = path.indexOf(conceptId);
      fail(source, `dependency cycle: ${[...path.slice(cycleStart), conceptId].join(' -> ')}`);
    }
    if (visited.has(conceptId)) return;

    active.add(conceptId);
    path.push(conceptId);
    for (const dependencyId of cartridge.concepts[conceptId].depends_on) visit(dependencyId);
    path.pop();
    active.delete(conceptId);
    visited.add(conceptId);
  }

  for (const conceptId of cartridge.concept_order) visit(conceptId);
  return cartridge;
}

export function compileCartridgeBank(entries) {
  if (!Array.isArray(entries)) throw new Error('cartridge bank must be an array');

  const sourcesByQuestionId = new Map();
  return entries.map(({ cartridge, source = 'cartridge' }) => {
    const compiled = compileCartridge(cartridge, { source });
    const questionId = compiled.question_id.trim();
    if (sourcesByQuestionId.has(questionId)) {
      fail(source, `duplicate question_id: ${questionId} (already declared by ${sourcesByQuestionId.get(questionId)})`);
    }
    sourcesByQuestionId.set(questionId, source);
    return compiled;
  });
}