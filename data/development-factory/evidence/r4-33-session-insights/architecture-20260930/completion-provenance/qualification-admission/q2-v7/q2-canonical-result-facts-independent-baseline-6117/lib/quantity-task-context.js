import { createHash } from 'node:crypto';

import { orderedSourceValues, sourceCollectionError } from './source-collection.js';

function collectionFingerprint(values) {
  return createHash('sha256').update(JSON.stringify(values)).digest('hex');
}

/**
 * Validate the optional source referent attached to a quantity claim.
 * The context is deliberately a reference only; it does not establish a
 * result or infer a source from any prose or arithmetic.
 */
export function quantityTaskContextError(cart, claim) {
  if (claim?.task_context === undefined) return null;

  const context = claim.task_context;
  if (!context || typeof context !== 'object' || Array.isArray(context)) {
    return 'task_context must be an object';
  }
  const unknownField = Object.keys(context).find(key => !['source_concept', 'view'].includes(key));
  if (unknownField) return `task_context contains unknown field: ${unknownField}`;
  if (typeof context.source_concept !== 'string' || context.source_concept.trim() === '') {
    return 'task_context.source_concept must be a non-empty string';
  }
  if (context.view !== 'whole_ordered_collection') {
    return 'task_context.view must be "whole_ordered_collection"';
  }

  const conceptId = context.source_concept.trim();
  const sourceConcept = cart?.concepts?.[conceptId];
  if (!sourceConcept || typeof sourceConcept !== 'object' || Array.isArray(sourceConcept)) {
    return `task_context.source_concept references missing concept: ${conceptId}`;
  }
  const sourceIssue = sourceCollectionError(cart, sourceConcept);
  if (sourceIssue) return `task_context source concept ${conceptId}: ${sourceIssue}`;
  if (!Array.isArray(sourceConcept.source_collection?.values)) {
    return `task_context source concept ${conceptId} must declare source_collection`;
  }
  if (!orderedSourceValues(cart, sourceConcept)) {
    return `task_context source concept ${conceptId} has no valid ordered source collection`;
  }
  return null;
}

export function resolveQuantityTaskContext(cart, claim) {
  if (quantityTaskContextError(cart, claim)) return null;
  if (claim?.task_context === undefined) return null;
  const context = claim.task_context;
  const source_concept = context.source_concept.trim();
  const sourceConcept = cart.concepts[source_concept];
  const values = orderedSourceValues(cart, sourceConcept);
  if (!values) return null;
  return {
    source_concept,
    view: context.view,
    sourceCollectionSha256: collectionFingerprint(values),
    sourceDeclarationSha256: createHash('sha256').update(JSON.stringify({
      declaration: sourceConcept.source_collection,
      text: sourceConcept.source_collection.source_field.split('.').reduce((value, key) => value?.[key], cart),
    })).digest('hex'),
  };
}
