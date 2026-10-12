import { pick, pickArray, DEFAULT_LOCALE } from './i18n.js';
import { normalizeUnicode, keywordMatch, extractNumericValues } from './matching.js';
import { humanizeConceptId } from './session-progress.js';
import { algebraicEvidenceClaims, expressionEquivalentEvidence, normalizeSpokenOperators } from './algebraic-equivalence.js';
import { evidenceValidationSpecs } from './evidence-validator-registry.js';
import {
  assertionClauses,
  assertionClausesWithNumericContinuations,
  statesExpectedNumericResult,
  numericValueNegatedNear,
  numericValueIsResult,
} from './numeric-result-evidence.js';
import { quantityClaimsEvidence, assessQuantityClaim } from './quantity-claim-evidence.js';
import { quantityComparisonEvidence } from './quantity-comparison-evidence.js';
import { arithmeticRelationEvidence } from './arithmetic-relation-evidence.js';
import { classifyStudentMove } from './student-move-classifier.js';
import { independentEvidenceText } from './evidence-provenance.js';
import { createHash } from 'node:crypto';
import { CARDINAL_WORDS, normalizeNumberWords } from './number-words.js';
import { orderedSourceValues, sourceSumMatches } from './source-collection.js';
import { bindCollectionPartition, partitionAnswerClaims, collectionFingerprint, partitionGroupAliases } from './collection-partition.js';
import { sourceGroupingClaims } from './source-grouping-claims.js';
import { bindArithmeticAnswerReference, contextualScalarCandidate, scalarAnswerFrame } from './task-answer-reference.js';
import { resolveQuantityTaskSubject } from './quantity-task-subject.js';

const normalized = text => normalizeUnicode(String(text || '')).replace(/\s+/g, '');
const numbers = text => (normalizeUnicode(String(text || '')).match(/\d+(?:[.,]\d+)?/g) || []).map(value => Number(value.replace(',', '.')));

const DECLARED_ARITHMETIC_OPERATORS = Object.freeze({ add: '+', subtract: '-', multiply: '*', divide: '/' });

/** Stable typed task rows shared by task binding, evaluators, and response guards.
 * Rows preserve declaration identity; they are not evidence that a learner has
 * supplied any part of the declared result. */
export function typedTeachingDeclarations(node, locale = DEFAULT_LOCALE) {
  const rows = [];
  for (const [specIndex, spec] of evidenceValidationSpecs(node).entries()) {
    if (spec?.type === 'arithmetic_relation') {
      const operator = DECLARED_ARITHMETIC_OPERATORS[spec.operator];
      const operands = spec.operands;
      const result = Number(spec.result);
      const aliases = Array.isArray(spec.context_aliases)
        ? spec.context_aliases.filter(value => typeof value === 'string' && value.trim())
        : [];
      const tolerance = Number(spec.tolerance ?? 0);
      if (!operator || !Array.isArray(operands) || operands.length !== 2
        || operands.some(value => !Number.isFinite(Number(value))) || !Number.isFinite(result)
        || !Number.isFinite(tolerance) || tolerance < 0) continue;
      const sourceOperation = operands.map(value => String(Number(value))).join(operator);
      const comparison = { operator: spec.operator, operands: operands.map(Number), result };
      rows.push({ declarationType: spec.type, specIndex, claimIndex: 0, aliases,
        expected: result, tolerance, comparisonSide: null, sourceOperation,
        contextAliases: aliases, comparison });
      continue;
    }
    if (spec?.type !== 'quantity_comparison' || !['equal', 'not_equal', 'less_than',
      'greater_than', 'less_or_equal', 'greater_or_equal'].includes(spec.relation)) continue;
    const comparison = { relation: spec.relation,
      left: { aliases: spec.left?.aliases, expected: spec.left?.expected },
      right: { aliases: spec.right?.aliases, expected: spec.right?.expected } };
    if (!['left', 'right'].every(side => Array.isArray(comparison[side].aliases)
      && comparison[side].aliases.length > 0
      && comparison[side].aliases.every(value => typeof value === 'string' && value.trim())
      && Number.isFinite(comparison[side].expected))) continue;
    for (const [claimIndex, comparisonSide] of ['left', 'right'].entries()) {
      const side = comparison[comparisonSide];
      rows.push({ declarationType: spec.type, specIndex, claimIndex,
        aliases: [...side.aliases], expected: Number(side.expected), tolerance: 0,
        comparisonSide, sourceOperation: null, contextAliases: [], comparison });
    }
  }
  return rows;
}

/** Read operations from authored mathematics; never execute arbitrary formula text. */
export function sourceOperations(cart, session, activeStepId, locale = DEFAULT_LOCALE) {
  const concept = cart?.concepts?.[activeStepId];
  const formula = pick(concept?.formula_explanation, locale).value || '';
  const known = new Set(numbers(`${pick(cart?.problem_text, locale).value || ''}\n${pick(cart?.diagram?.description, locale).value || ''}`));
  for (const [id, node] of Object.entries(cart?.concepts || {})) {
    if (session?.conceptStates?.[id] !== 'LIT') continue;
    const expected = [node?.numeric_validation?.expected,
      ...evidenceValidationSpecs(node).flatMap(spec => [spec.result, ...(spec.claims || []).map(claim => claim.expected)])];
    for (const value of expected) if (value != null && Number.isFinite(Number(value))) known.add(Number(value));
  }
  const candidates = [];
  for (const line of String(formula).split(/\n+/)) {
    if (!line.includes('=')) continue;
    for (const fragment of line.split('=').slice(0, -1)) {
      const operation = fragment.replace(/^.*?:\s*/, '').trim();
      const canonical = normalized(operation);
      if (!/^[\d.,()+*/\-]+$/.test(canonical) || !/[+*/\-]/.test(canonical)) continue;
      if (!numbers(operation).every(number => known.has(number))) continue;
      candidates.push(operation);
      // A prefix of a flat addition is a genuine smaller task, not another
      // equally difficult chunk. Leave its value for the learner to compute.
      if (/^\d+(?:[.,]\d+)?(?:\+\d+(?:[.,]\d+)?){2,}$/.test(canonical)) {
        candidates.push(canonical.split('+').slice(0, 2).join(' + '));
      }
    }
  }
  candidates.push(...typedTeachingDeclarations(concept, locale)
    .filter(row => row.declarationType === 'arithmetic_relation')
    .map(row => row.sourceOperation));
  // Prefer an authored short operation over repeating a whole expression.
  return [...new Set(candidates)].sort((a, b) => a.length - b.length);
}

function canonicalArithmetic(expression) {
  const value = normalizeUnicode(String(expression || ''))
    .replace(/,(?=\d)/g, '.')
    .replace(/\s+/g, '');
  if (!/^[\d.()+*/-]+$/.test(value)) return '';
  if ((value.match(/\d+(?:\.\d+)?/g) || []).length < 2) return '';
  return /[+*/-]/.test(value) ? value : '';
}

function arithmeticLiterals(expression) {
  return (canonicalArithmetic(expression).match(/\d+(?:\.\d+)?/g) || [])
    .map(Number).sort((a, b) => a - b);
}

function sameLiterals(left, right) {
  const a = arithmeticLiterals(left);
  const b = arithmeticLiterals(right);
  return a.length === b.length && a.every((value, index) => value === b[index]);
}

function flatAdditionTasks(operation) {
  const canonical = canonicalArithmetic(operation);
  if (!/^\d+(?:\.\d+)?(?:\+\d+(?:\.\d+)?){1,}$/.test(canonical)) return [];
  const terms = canonical.split('+');
  const tasks = [];
  for (let start = 0; start < terms.length - 1; start++) {
    for (let end = start + 2; end <= terms.length; end++) tasks.push(terms.slice(start, end).join('+'));
  }
  return tasks;
}

function repeatedAdditionProduct(task, sourceTask) {
  const terms = canonicalArithmetic(sourceTask).split('+');
  if (terms.length < 2 || terms.some(term => term !== terms[0])) return false;
  let candidate = canonicalArithmetic(task);
  while (candidate.startsWith('(') && candidate.endsWith(')')) {
    let depth = 0;
    const wrapsAll = [...candidate].every((char, index) => {
      if (char === '(') depth++;
      if (char === ')') depth--;
      return depth > 0 || index === candidate.length - 1;
    });
    if (!wrapsAll) break;
    candidate = candidate.slice(1, -1);
  }
  candidate = candidate.replace(/\((\d+(?:\.\d+)?)\)/g, '$1');
  return candidate === `${terms.length}*${terms[0]}` || candidate === `${terms[0]}*${terms.length}`;
}

function finalTutorQuestion(text) {
  const segments = String(text || '').split(/\r?\n|(?<=[.!?。！？]["”»]?)\s+/u);
  const questions = segments.flatMap(segment => segment.match(/[^?？]*[?？]/gu) || []);
  return questions.at(-1)?.replace(/\*{2,}/g, '').trim() || '';
}

function operationScope(node, operation) {
  const declaredRelation = typedTeachingDeclarations(node).find(row => (
    row.declarationType === 'arithmetic_relation'
    && canonicalArithmetic(operation) === canonicalArithmetic(row.sourceOperation)
    && arithmeticRelationEvidence(`${row.sourceOperation} = ${row.expected}`, {
      type: 'arithmetic_relation', ...row.comparison,
    })
  ));
  if (declaredRelation) return 'active_result';
  const quantityClaims = evidenceValidationSpecs(node)
    .filter(spec => spec?.type === 'quantity_claims')
    .flatMap(spec => spec.claims || []);
  const requiredGroups = node?.numeric_validation?.required_keyword_groups || [];
  if (requiredGroups.length > 0 || node?.requires_choice_letter === true || quantityClaims.length > 1) {
    return 'source_subtask';
  }
  const numericExpected = Number(node?.numeric_validation?.expected);
  const contract = Number.isFinite(numericExpected)
    ? { expected: numericExpected, tolerance: Number(node.numeric_validation.tolerance || 0) }
    : quantityClaims.length === 1
      ? { expected: Number(quantityClaims[0]?.expected), tolerance: Number(quantityClaims[0]?.tolerance || 0) }
      : null;
  const expected = Number(contract?.expected);
  const tolerance = Number(contract?.tolerance);
  if (!Number.isFinite(expected) || !Number.isFinite(tolerance) || tolerance < 0) return 'source_subtask';
  return Number.isFinite(expected) && expressionEquivalentEvidence(String(expected), {
    type: 'expression_equivalence',
    expected: operation.replace(/,(?=\d)/g, '.'),
    tolerance: Math.max(1e-10, tolerance / Math.max(1, Math.abs(expected))),
  }) ? 'active_result' : 'source_subtask';
}

function subtractSourceTerms(source, used) {
  const remaining = [...source];
  for (const term of used) {
    const index = remaining.indexOf(term);
    if (index < 0) return null;
    remaining.splice(index, 1);
  }
  return remaining;
}

function bindSourceArithmetic(cart, session, activeStepId, operation, locale) {
  const sourceTasks = sourceOperations(cart, session, activeStepId, locale)
    .flatMap(source => [source, ...flatAdditionTasks(source)]);
  let sourceOperation = sourceTasks.find((source) => {
    const exact = canonicalArithmetic(operation) === canonicalArithmetic(source);
    const equivalent = expressionEquivalentEvidence(operation, {
      type: 'expression_equivalence', expected: source.replace(/,(?=\d)/g, '.'),
    });
    return exact || (equivalent && (sameLiterals(operation, source)
      || repeatedAdditionProduct(operation, source)));
  });
  const sourceTerms = authoredAdditiveTerms(cart, session, activeStepId, locale);
  const taskTerms = flatAdditiveTerms(operation) || flatAdditiveTerms(sourceOperation);
  const remaining = sourceTerms && taskTerms ? subtractSourceTerms(sourceTerms, taskTerms) : null;
  // A learner may regroup across authored chunks, but cannot invent or reuse
  // entries. Numeric equivalence alone cannot prove collection coverage.
  if (!sourceOperation && remaining) sourceOperation = operation;
  return sourceOperation ? {
    conceptId: activeStepId,
    operation,
    sourceOperation,
    scope: sourceTerms && (!remaining || remaining.length)
      ? 'source_subtask' : operationScope(cart?.concepts?.[activeStepId], operation),
  } : null;
}

function termsOperation(terms) {
  return terms.map((value, index) => index && value >= 0 ? `+${value}` : String(value)).join('');
}

function verifiedTaskTerms(task, source) {
  const witness = String(task?.sourceOperation || '');
  const single = Number.isFinite(task?.expected) && new RegExp(`^${SCALAR}$`, 'u').test(witness)
    && Number(witness.replace(',', '.')) === task.expected;
  const terms = flatAdditiveTerms(witness) || (single ? [task.expected] : null);
  return terms && subtractSourceTerms(source, terms) && expressionEquivalentEvidence(task.operation, {
    type: 'expression_equivalence', expected: task.sourceOperation.replace(/,(?=\d)/g, '.'), tolerance: 1e-10,
  }) ? terms : null;
}

function referencedAdditiveTerms(operation, source, references) {
  const operands = flatAdditiveTerms(operation);
  if (!operands) return null;
  const terms = [];
  for (const operand of operands) {
    const choices = references.get(operand);
    if (choices) {
      if (choices.size !== 1) return null;
      terms.push(...choices.values().next().value);
    } else if (source.includes(operand)) terms.push(operand);
    else return null;
  }
  return subtractSourceTerms(source, terms) ? terms : null;
}

/** Coverage of this calculation only, not a claim about all previous work. */
export function taskSourceCoverage(cart, session, activeStepId, task, locale = DEFAULT_LOCALE) {
  if (task?.conceptId !== activeStepId || task.scope !== 'source_subtask') return null;
  if (task.partitionClaims) {
    const source = orderedSourceValues(cart, cart?.concepts?.[activeStepId]);
    const positions = checkedPartitionPositions(task, source);
    if (!positions?.size) return null;
    return { included: source.filter((_, index) => positions.has(index)),
      outside: source.filter((_, index) => !positions.has(index)) };
  }
  if (task.level !== 'partial') return null;
  const source = authoredAdditiveTerms(cart, session, activeStepId, locale);
  const included = source && verifiedTaskTerms(task, source);
  if (!included) return null;
  return { included, outside: subtractSourceTerms(source, included) };
}

function checkedPartitionPositions(task, source) {
  if (!source || task.sourceCollectionSha256 !== collectionFingerprint(source)
    || !Array.isArray(task.partitionClaims)) return null;
  const positions = new Set();
  for (const group of task.partitionClaims.filter(row => row.valid)) {
    if (!Number.isInteger(group.start) || !Number.isInteger(group.end) || group.start < 0
      || group.end > source.length || group.end <= group.start
      || !sourceSumMatches(source.slice(group.start, group.end), group.result)) return null;
    for (let index = group.start; index < group.end; index++) positions.add(index);
  }
  return positions;
}

/** Preserve a checked task's mathematical witness at the existing turn commit
 * boundary. This is private teaching context, never another mastery authority. */
const receiptTextHash = text => createHash('sha256').update(String(text || '')).digest('hex');

function explicitReceiptEquation(message, operation) {
  return algebraicEvidenceClaims(message, {}, { learnerCandidate: true }).some(claim => (
    claim.fingerprint?.startsWith('equation:')
    && claim.text.split('=').some(side => canonicalArithmetic(side)
      && sameLiterals(side, operation)
      && expressionEquivalentEvidence(side, { type: 'expression_equivalence', expected: operation }))
  ));
}

export function answerTaskReceipt(attempt, conceptId, message, history = [], locale = DEFAULT_LOCALE) {
  if (!attempt) return null;
  const sourceAttempt = attempt.kind === 'source_subtask' && !attempt.quantityClaim && !attempt.quantityAnswers && !attempt.partitionClaims && ['partial', 'complete'].includes(attempt.level);
  const previous = history.filter(entry => entry.role === 'assistant').at(-1);
  const previousTask = frozenTeachingTask(previous);
  const answersTask = previousTask && normalized(previousTask.operation) === normalized(attempt.operation)
    && normalized(previousTask.sourceOperation) === normalized(attempt.sourceOperation);
  const independent = sourceAttempt && typeof message === 'string' && message.trim()
    && independentEvidenceText({ numeric_validation: { expected: Number(attempt.dependentMessage), tolerance: 0 },
      evidence_validations: [{ type: 'expression_equivalence', expected: attempt.operation }] },
    message, history, locale, { learnerCandidate: true }).trim();
  const typedComponent = attempt.kind === 'source_subtask'
    && attempt.quantityClaim?.declarationType === 'quantity_comparison'
    && attempt.level === 'partial' && !attempt.conflictedConceptId;
  const componentIndependent = typedComponent && typeof message === 'string' && message.trim()
    ? independentEvidenceText({ numeric_validation: { expected: attempt.quantityClaim.expected,
      tolerance: attempt.quantityClaim.tolerance || 0 } }, message, history, locale, { learnerCandidate: true }).trim()
    : '';
  const previousTaskIdentity = {
    precedingTutorSha256: receiptTextHash(previous?.content),
    precedingTaskSha256: receiptTextHash(JSON.stringify(previous?.teachingTask ?? null)),
  };
  return {
    conceptId: attempt.conceptId || conceptId, level: attempt.level, scope: attempt.scope,
    independentMessage: attempt.independentMessage || '',
    dependentMessage: attempt.dependentMessage || '',
    conflictedConceptId: attempt.conflictedConceptId || null,
    ...(attempt.quantityClaim ? { quantityClaim: { ...attempt.quantityClaim } } : {}),
    ...(typedComponent ? { quantityComponentWitness: !componentIndependent
      ? { version: 1, excluded: 'unverified_provenance' }
      : { version: 1, origin: 'task_answer', messageSha256: receiptTextHash(message),
        ...previousTaskIdentity, declarationSha256: attempt.quantityClaim.declarationSha256,
        specIndex: attempt.quantityClaim.specIndex, claimIndex: attempt.quantityClaim.claimIndex,
        comparisonSide: attempt.quantityClaim.comparisonSide,
        expected: attempt.quantityClaim.expected, dependentMessage: attempt.dependentMessage } } : {}),
    ...(attempt.quantityAnswers ? { quantityAnswers: attempt.quantityAnswers.map(answer => ({ ...answer })) } : {}),
    ...(attempt.partitionClaims ? { partitionWitness: {
      version: 1, sourceCollectionSha256: attempt.sourceCollectionSha256,
      messageSha256: receiptTextHash(message), precedingTutorSha256: receiptTextHash(previous?.content),
      precedingTaskSha256: receiptTextHash(JSON.stringify(previous?.teachingTask ?? null)),
      groups: attempt.partitionClaims.map(({ start, end, result, valid }) => ({ start, end, result, valid })),
    } } : {}),
    ...(sourceAttempt && (answersTask || explicitReceiptEquation(message, attempt.operation))
      ? { sourceWitness: !independent ? { version: 1, excluded: 'unverified_provenance' } : {
        version: 1, kind: attempt.kind,
        messageSha256: receiptTextHash(message), precedingTutorSha256: receiptTextHash(previous?.content),
        precedingTaskSha256: receiptTextHash(JSON.stringify(previous?.teachingTask ?? null)),
        origin: answersTask ? 'task_answer' : 'independent_equation',
        operation: attempt.operation, sourceOperation: attempt.sourceOperation,
        ...(attempt.composition === true ? { composition: true } : {}),
        ...(Number.isFinite(attempt.expected) ? { expected: attempt.expected } : {}) } } : {}),
  };
}

/** Read-only arithmetic proof from the existing receipt. A component consumer
 * must still match this equation to its authored relationship; matching the
 * result alone is not authority to assign a quantity label. */
export function verifiedTaskCalculation(cart, session, conceptId, message, receipt, locale = DEFAULT_LOCALE) {
  const componentWitness = receipt?.quantityComponentWitness;
  if (componentWitness?.version === 1 && componentWitness.origin === 'task_answer'
    && componentWitness.messageSha256 === receiptTextHash(message)) {
    const previous = session?.history?.filter(entry => entry.role === 'assistant').at(-1);
    if (componentWitness.precedingTutorSha256 !== receiptTextHash(previous?.content)
      || componentWitness.precedingTaskSha256 !== receiptTextHash(JSON.stringify(previous?.teachingTask ?? null))) return '';
    const taskHistory = session.history.slice(0, session.history.lastIndexOf(previous));
    const rebound = bindTutorQuestion(cart, { ...session, history: taskHistory }, conceptId,
      previous?.content || '', locale);
    const frozen = frozenTeachingTask(previous);
    const claim = rebound?.quantityClaim;
    if (!claim || !frozen || JSON.stringify(rebound) !== JSON.stringify(frozen)
      || claim.declarationType !== 'quantity_comparison'
      || claim.declarationSha256 !== componentWitness.declarationSha256
      || claim.specIndex !== componentWitness.specIndex || claim.claimIndex !== componentWitness.claimIndex
      || claim.comparisonSide !== componentWitness.comparisonSide
      || Number(claim.expected) !== Number(componentWitness.expected)
      || receipt?.conceptId !== conceptId || receipt.conflictedConceptId
      || !['partial', 'source_subtask'].includes(receipt.level)
      || !expressionEquivalentEvidence(receipt.dependentMessage, {
        type: 'expression_equivalence', expected: String(claim.expected),
        tolerance: Math.max(1e-10, Number(claim.tolerance || 0) / Math.max(1, Math.abs(claim.expected))),
      })) return '';
    const independent = independentEvidenceText({ numeric_validation: { expected: claim.expected,
      tolerance: claim.tolerance || 0 } }, message, session.history, locale, { learnerCandidate: true }).trim();
    if (!independent) return '';
    const label = claim.aliases.find(alias => keywordMatch(previous.content, alias)) || claim.aliases[0];
    return `${label} = ${receipt.dependentMessage}`;
  }
  const witness = receipt?.sourceWitness;
  const previous = session?.history?.filter(entry => entry.role === 'assistant').at(-1);
  if (receipt?.conceptId !== conceptId || receipt.conflictedConceptId
    || !['partial', 'complete'].includes(receipt.level)
    || witness?.version !== 1 || witness.origin !== 'task_answer'
    || witness.messageSha256 !== receiptTextHash(message)
    || witness.precedingTutorSha256 !== receiptTextHash(previous?.content)
    || witness.precedingTaskSha256 !== receiptTextHash(JSON.stringify(previous?.teachingTask ?? null))) return '';
  const rebound = bindTutorQuestion(cart, { ...session,
    history: session.history.slice(0, session.history.lastIndexOf(previous)) }, conceptId, previous?.content, locale);
  const frozen = frozenTeachingTask(previous);
  if (!rebound || !frozen || rebound.scope === 'unverified' || rebound.conceptId !== conceptId
    || rebound.scope !== frozen.scope || rebound.kind !== frozen.kind
    || normalized(rebound.operation) !== normalized(witness.operation)
    || normalized(rebound.sourceOperation) !== normalized(witness.sourceOperation)
    || normalized(frozen.operation) !== normalized(witness.operation)
    || normalized(frozen.sourceOperation) !== normalized(witness.sourceOperation)
    || !canonicalArithmetic(witness.operation)
    || !expressionEquivalentEvidence(receipt.dependentMessage, {
      type: 'expression_equivalence', expected: witness.operation,
    })) return '';
  return `${witness.operation} = ${receipt.dependentMessage}`;
}

function recordedSourceAttempt(entry, activeStepId, source, previous) {
  const receipt = entry?.answerTask;
  const witness = receipt?.sourceWitness;
  if (receipt?.conceptId !== activeStepId || witness?.version !== 1
    || witness.kind !== 'source_subtask' || !['partial', 'complete'].includes(receipt.level)
    || !['source_subtask', 'active_result'].includes(receipt.scope)
    || receipt.conflictedConceptId
    || witness.messageSha256 !== receiptTextHash(entry.content)
    || witness.precedingTutorSha256 !== receiptTextHash(previous?.content)
    || witness.precedingTaskSha256 !== receiptTextHash(JSON.stringify(previous?.teachingTask ?? null))) return null;
  if (witness.origin === 'task_answer') {
    const task = frozenTeachingTask(previous);
    if (!task || task.scope === 'unverified'
      || normalized(task.operation) !== normalized(witness.operation)
      || normalized(task.sourceOperation) !== normalized(witness.sourceOperation)) return null;
    if (task.sourceSelection && task.sourceSelection.sourceCollectionSha256 !== collectionFingerprint(source)) return null;
  } else if (witness.origin === 'independent_equation') {
    // Independently volunteered work need not answer the preceding question,
    // but its explicit mathematical operation must belong to this message.
    if (!explicitReceiptEquation(entry.content, witness.operation)) return null;
  } else return null;
  const attempt = { ...receipt, ...witness };
  if (!verifiedTaskTerms(attempt, source)
    || !expressionEquivalentEvidence(receipt.dependentMessage, {
      type: 'expression_equivalence', expected: witness.operation, tolerance: 1e-10,
    })) return null;
  return attempt;
}

function partitionSubtaskAttempt(cart, session, activeStepId, binding, message, locale) {
  const previous = session?.history?.filter(entry => entry.role === 'assistant').at(-1);
  const rebound = bindCollectionPartition(cart, activeStepId, previous?.content, locale);
  const values = orderedSourceValues(cart, cart?.concepts?.[activeStepId]);
  if (!rebound || !values || binding.conceptId !== activeStepId || binding.scope !== 'source_subtask'
    || binding.tutorTextSha256 !== rebound.tutorTextSha256
    || normalizedQuestion(binding.question) !== normalizedQuestion(oneVisibleQuestion(previous?.content)?.question)
    || binding.sourceCollectionSha256 !== collectionFingerprint(values)
    || JSON.stringify(binding.groups) !== JSON.stringify(rebound.groups)) return {
    ...binding, kind: 'unverified_task', level: 'none', independentMessage: '', dependentMessage: '',
  };
  const parsed = partitionAnswerClaims(binding, message, locale);
  if (!parsed.claims.length) return { ...binding, kind: 'unverified_task', level: 'none',
    independentMessage: parsed.independentMessage, dependentMessage: '' };
  const partitionClaims = parsed.claims.map(claim => {
    const expected = values.slice(claim.start, claim.end).reduce((sum, value) => sum + value, 0);
    const independent = independentEvidenceText({ numeric_validation: { expected, tolerance: 0,
      required_keywords: { en: [claim.alias], fr: [claim.alias] } } },
      claim.text, session?.history || [], locale).trim();
    const correct = sourceSumMatches(values.slice(claim.start, claim.end), claim.result);
    const assertion = assessQuantityClaim(parsed.assertionText, { aliases: [claim.alias], expected: claim.result, tolerance: 0 });
    const conflicted = assertion.found && !assertion.valid
      || parsed.claims.some(other => other.index === claim.index && other.result !== claim.result);
    const valid = Boolean(independent) && correct && !conflicted;
    return { ...claim, valid, incorrect: !correct || conflicted };
  });
  const wrong = partitionClaims.some(claim => claim.incorrect);
  const partial = partitionClaims.some(claim => claim.valid);
  return { ...binding, kind: wrong ? 'source_subtask_mismatch' : partial ? 'source_subtask' : 'unverified_task',
    level: wrong ? 'misconception' : partial ? 'partial' : 'none', partitionClaims,
    independentMessage: parsed.independentMessage, dependentMessage: '' };
}

function recordedPartitionAttempt(cart, entry, session, activeStepId, previous, locale) {
  const witness = entry.answerTask?.partitionWitness;
  if (entry.answerTask?.conceptId !== activeStepId || witness?.version !== 1
    || witness.messageSha256 !== receiptTextHash(entry.content)
    || witness.precedingTutorSha256 !== receiptTextHash(previous?.content)
    || witness.precedingTaskSha256 !== receiptTextHash(JSON.stringify(previous?.teachingTask ?? null))) return null;
  const binding = frozenTeachingTask(previous)
    || bindTutorQuestion(cart, session, activeStepId, previous?.content, locale);
  if (!binding || binding.sourceCollectionSha256 !== witness.sourceCollectionSha256) return null;
  // Recheck source identity and original copy provenance, never promote the
  // receipt to an independent authority for an edited source/history.
  const attempt = partitionSubtaskAttempt(cart, session, activeStepId, binding, entry.content, locale);
  return JSON.stringify(witness.groups) === JSON.stringify(attempt.partitionClaims?.map(({ start, end, result, valid }) => ({ start, end, result, valid })))
    ? attempt : null;
}

/** Available worked quantities are source witnesses, not graph evidence.
 * Accept only checked equations or answers to an already frozen task. */
function availableAdditiveReferences(cart, session, activeStepId, tutorText, locale, source) {
  const references = new Map();
  let count = 0;
  const history = session?.history || [];
  if (history.length > 30) return null;
  const frames = history.flatMap((entry, index) => {
    if (entry.role !== 'assistant') return [];
    const partition = bindCollectionPartition(cart, activeStepId, entry.content, locale);
    return partition ? [{ ...partition, index }] : [];
  });
  const remember = (value, terms) => {
    if (!Number.isFinite(value) || !terms || !subtractSourceTerms(source, terms)) return;
    const sorted = [...terms].sort((a, b) => a - b);
    const choices = references.get(value) || new Map();
    choices.set(JSON.stringify(sorted), sorted);
    references.set(value, choices);
    count++;
  };
  const readWorked = (text, index) => {
    // A supplied smaller fact can be a later operand without becoming learner
    // proof. Absolute first/last positions are source-defined; relative next
    // groups require an already introduced partition, never a future frame.
    const precedingFrame = frames.filter(frame => frame.index <= index).at(-1);
    const groups = frames.flatMap(frame => frame.groups.filter(group => group.selector !== 'next'))
      .concat(precedingFrame?.groups.filter(group => group.selector === 'next') || []);
    const distinct = new Map(groups.map(group => [`${group.start}:${group.end}`, group]));
    for (const group of distinct.values()) {
      const terms = source.slice(group.start, group.end);
      const expected = terms.reduce((sum, value) => sum + value, 0);
      const assertion = assessQuantityClaim(normalizeNumberWords(text, locale),
        { aliases: partitionGroupAliases(group, locale), expected, tolerance: 0 });
      if (assertion.valid) remember(expected, terms);
    }
    for (const claim of algebraicEvidenceClaims(text, {})) {
      if (!claim.fingerprint?.startsWith('equation:')) continue;
      const sides = claim.text.split('=').map(side => side.trim());
      if (sides.length !== 2) continue;
      const scalar = new RegExp(`^${SCALAR}$`, 'u');
      for (const [operation, result] of [sides, [...sides].reverse()]) {
        if (!canonicalArithmetic(operation) || !scalar.test(result)) continue;
        if (!expressionEquivalentEvidence(result, { type: 'expression_equivalence', expected: operation.replace(/,(?=\d)/g, '.'), tolerance: 1e-10 })) continue;
        const direct = bindSourceArithmetic(cart, session, activeStepId, operation, locale);
        const terms = direct ? verifiedTaskTerms(direct, source) : referencedAdditiveTerms(operation, source, references);
        remember(Number(result.replace(',', '.')), terms);
      }
    }
  };
  for (let index = 0; index < history.length; index++) {
    const entry = history[index];
    if (entry.role === 'assistant') readWorked(entry.content, index);
    else if (entry.role === 'user') {
      const task = frozenTeachingTask(history[index - 1]);
      if (task?.conceptId && task.conceptId !== activeStepId) continue;
      const attempt = entry.answerTask?.partitionWitness
        ? recordedPartitionAttempt(cart, entry, { ...session, history: history.slice(0, index) }, activeStepId, history[index - 1], locale)
        : entry.answerTask?.sourceWitness
        ? recordedSourceAttempt(entry, activeStepId, source, history[index - 1])
        : sourceSubtaskAttempt(cart, { ...session, history: history.slice(0, index) }, activeStepId, entry.content, locale);
      if (attempt?.kind === 'source_subtask') remember(Number(attempt.dependentMessage?.replace(',', '.')), verifiedTaskTerms(attempt, source));
      for (const group of attempt?.partitionClaims || []) {
        if (group.valid) remember(group.result, source.slice(group.start, group.end));
      }
      // A mixed answer can contain another independently chosen calculation.
      // Validate that retained equation before making its subtotal available.
      const additional = attempt?.independentMessage && volunteeredSourceAttempt(cart,
        { ...session, history: history.slice(0, index) }, activeStepId, attempt.independentMessage, locale);
      if (additional?.kind === 'source_subtask') remember(Number(additional.dependentMessage?.replace(',', '.')), verifiedTaskTerms(additional, source));
    }
    if (count > 64) return null;
  }
  readWorked(tutorText, history.length);
  return count <= 64 ? references : null;
}

function bindArithmeticOperation(cart, session, activeStepId, operation, locale, tutorText = '') {
  const direct = bindSourceArithmetic(cart, session, activeStepId, operation, locale);
  const source = authoredAdditiveTerms(cart, session, activeStepId, locale);
  if (!source || !flatAdditiveTerms(operation)) return direct;
  const references = availableAdditiveReferences(cart, session, activeStepId, tutorText, locale, source);
  if (!references?.size) return direct;
  const terms = referencedAdditiveTerms(operation, source, references);
  if (!terms) return flatAdditiveTerms(operation).some(value => references.has(value)) ? null : direct;
  if (direct) {
    const directTerms = verifiedTaskTerms(direct, source);
    if (!directTerms || JSON.stringify([...directTerms].sort((a, b) => a - b)) !== JSON.stringify([...terms].sort((a, b) => a - b))) return null;
    return direct;
  }
  const sourceOperation = termsOperation(terms);
  if (!expressionEquivalentEvidence(operation, { type: 'expression_equivalence', expected: sourceOperation, tolerance: 1e-10 })) return null;
  return { conceptId: activeStepId, operation, sourceOperation, composition: true,
    scope: terms.length === source.length ? operationScope(cart?.concepts?.[activeStepId], operation) : 'source_subtask' };
}

function spokenArithmeticQuestion(question) {
  const value = normalizedQuestion(question);
  // Bind a complete operand list to its requested operation, then let the
  // existing source-composition owner verify each operand's provenance.
  const separator = String.raw`(?:,\s+(?:(?:and|et)\s+)?|\s+(?:and|et)\s+|;\s*)`;
  const sumList = new RegExp(`^(?:what(?: is|['’]s) the (?:sum|total) (?:of|when you add)|quelle est la somme de|quel est le total (?:de|quand tu additionnes)) (${SCALAR}(?:${separator}${SCALAR})+)(?: together| ensemble)?$`, 'u').exec(value);
  if (sumList) return termsOperation(sumList[1].split(new RegExp(separator, 'u')).map(part => Number(part.replace(',', '.'))));
  const prefix = String.raw`(?:what do you get (?:when you|if you)|what is the result (?:when you|if you)|quel résultat obtiens-tu (?:en|si tu))`;
  const patterns = [
    [new RegExp(`^(?:what is|what['’]s|quelle est) (?:the |la )?(?:sum|somme) (?:of|de) (${SCALAR}) (?:and|et) (${SCALAR})$`, 'u'), '+'],
    [new RegExp(`^(?:what is|what['’]s|quel est) (?:the |le )?(?:product|produit) (?:of|de) (${SCALAR}) (?:and|et) (${SCALAR})$`, 'u'), '*'],
    [new RegExp(`^${prefix} (?:add|additionnant|additionnes) (${SCALAR}) (?:and|et) (${SCALAR})$`, 'u'), '+'],
    [new RegExp(`^${prefix} (?:multiply|multipliant|multiplies) (${SCALAR}) (?:and|by|par) (${SCALAR})$`, 'u'), '*'],
    [new RegExp(`^${prefix} (?:divide|divisant|divises) (${SCALAR}) (?:by|par) (${SCALAR})$`, 'u'), '/'],
  ];
  for (const [pattern, operator] of patterns) {
    const match = value.match(pattern);
    if (match) return operator === '+' ? termsOperation([Number(match[1].replace(',', '.')), Number(match[2].replace(',', '.'))]) : `${match[1]}${operator}${match[2]}`;
  }
  return null;
}

function referencedOperationKind(question) {
  const value = normalizedQuestion(question);
  if (/^(?:what (?:is|do you get for)|what['’]s) (?:the )?(?:sum|total) of (?:these|those) (?:values|numbers|terms)$/u.test(value)
    || /^quelle est la somme de ces (?:valeurs|nombres|termes)$/u.test(value)
    || /^if we add (?:these|those) (?:up|together), what do we get$/u.test(value)) return 'addition';
  if (/^(?:what (?:is|do you get for)|what['’]s) (?:the )?result of (?:this|that) (?:calculation|operation)$/u.test(value)
    || /^quel est le résultat de (?:ce calcul|cette opération)$/u.test(value)) return 'arithmetic';
  return null;
}

const SOURCE_COUNT_WORDS = new Map([
  ...CARDINAL_WORDS, ['once', 1], ['twice', 2],
]);
const SOURCE_COUNT = `(?:-?\\d+|${[...SOURCE_COUNT_WORDS.keys()].sort((a, b) => b.length - a.length).join('|')})`;
const SOURCE_VALUE = String.raw`-?\d+(?:[.,]\d+)?`;
const sourceCount = token => SOURCE_COUNT_WORDS.get(token.toLowerCase()) ?? Number(token);

/** Bounded bilingual frequency grammar. All representations retain their
 * source value/count; consumers decide assertion adoption and task scope. */
export function sourceFrequencyClaims(text) {
  const raw = String(text || '').replace(/\*\*/g, '');
  const boundary = String.raw`(?<![\p{L}\d.,+\-])`;
  const end = String.raw`(?![\p{L}\d]|[.,]\d)`;
  const frequency = new RegExp(`${boundary}(${SOURCE_VALUE})s?\\s+(?:appears?|occurs?|appara[îi]t|apparaissent|figure|figurent|se répète)\\s+(${SOURCE_COUNT})(?:\\s+(?:times?|fois)\\b|(?<=once|twice)\\b)${end}`, 'giu');
  const counted = new RegExp(`${boundary}(${SOURCE_COUNT})\\s+(?:(copies of|occurrences of|exemplaires de|occurrences de)\\s+)?(${SOURCE_VALUE})(s)?${end}`, 'giu');
  const claims = [...raw.matchAll(frequency)].map(match => ({
    text: match[0], index: match.index, format: 'frequency',
    value: Number(match[1].replace(',', '.')), count: sourceCount(match[2]),
  }));
  for (const match of raw.matchAll(counted)) {
    // Adjacent digit tokens alone are not a frequency statement. French
    // counted numeral nouns need no plural suffix (e.g. "deux 7").
    if (!match[2] && !match[4] && /^-?\d+$/u.test(match[1])) continue;
    claims.push({ text: match[0], index: match.index, format: 'counted',
      value: Number(match[3].replace(',', '.')), count: sourceCount(match[1]) });
  }
  // "The two 7s appear twice" states one frequency in two overlapping
  // forms, not four source entries. Keep conflicting counts for rejection.
  return claims.filter(claim => claim.format !== 'frequency' || !claims.some(other => (
    other.format === 'counted' && other.value === claim.value && other.count === claim.count
    && other.index <= claim.index && other.index + other.text.length > claim.index
  ))).sort((a, b) => a.index - b.index);
}

function countedValueLists(raw) {
  const claims = sourceFrequencyClaims(raw).filter(claim => claim.format === 'counted');
  const lists = [];
  for (let i = 0; i < claims.length; i += 1) {
    const first = claims[i];
    const prefix = raw.slice(0, first.index).match(/\b(?:we have|nous avons|il y a)\s*:?\s*$/iu);
    if (!prefix) continue;
    const group = [first];
    let end = first.index + first.text.length;
    while (i + 1 < claims.length && /^(?:,\s*(?:(?:and|et)\s+)?|;\s*|\s+(?:and|et)\s+)$/iu.test(raw.slice(end, claims[i + 1].index))) {
      const next = claims[++i];
      group.push(next);
      end = next.index + next.text.length;
    }
    // Never bind an understood prefix of an incomplete/mixed collection.
    if (!/^[ \t]*(?:[.!?？](?!\d)|$|\r?\n(?!\s*[-+*/×÷(=\d,;]))/u.test(raw.slice(end))) continue;
    const size = group.reduce((total, claim) => total + claim.count, 0);
    if (group.some(claim => !Number.isSafeInteger(claim.count) || claim.count < 1)
      || !Number.isSafeInteger(size) || size > 1024) continue;
    const index = first.index - prefix[0].length;
    lists.push({ text: raw.slice(index, end), index, remainder: false,
      values: group.flatMap(claim => Array.from({ length: claim.count }, () => claim.value)) });
  }
  return lists;
}

/** One source-list representation, whether enumerated or written as addition.
 * Preserve duplicate entries and signs; decimal commas are not separators. */
export function explicitValueLists(text) {
  const raw = String(text || '').replace(/\*\*/g, '');
  const number = String.raw`-?\d+(?:[.,]\d+)?`;
  const list = `${number}(?:(?:,\\s+(?:(?:and|et)\\s+)?|;\\s*|\\s+(?:and|et)\\s+)${number})*`;
  const addition = `${number}(?:\\s*[+-]\\s*\\d+(?:[.,]\\d+)?)+`;
  const pattern = new RegExp(String.raw`\b((?:remaining )?(?:values?|numbers?|entr(?:y|ies)|terms?)|(?:valeurs?|nombres?|données?|termes?)(?: restant(?:e)?s?)?)(?: in (?:the |this )(?:data ?set|list)| to (?:that|this|the) (?:sum|total))?\s*(?::|is|are|est|sont|[.!]\s+(?:we have|nous avons))\s*(${addition}|${list})(?=[ \t]*(?:[.!?？](?!\d)|$|\r?\n(?!\s*[-+*/×÷(=\d,;])))`, 'giu');
  const lists = [...raw.matchAll(pattern)].map(match => ({
    text: match[0], index: match.index,
    remainder: /remaining|restant/iu.test(match[1]),
    values: flatAdditiveTerms(match[2])
      || [...match[2].matchAll(new RegExp(number, 'gu'))].map(token => Number(token[0].replace(',', '.'))),
  }));
  return [...lists, ...countedValueLists(raw)].sort((a, b) => a.index - b.index);
}

function bindSourceCollection(cart, session, activeStepId, terms, locale) {
  const source = authoredAdditiveTerms(cart, session, activeStepId, locale);
  if (!source || !terms?.length || !subtractSourceTerms(source, terms)) return null;
  const operation = termsOperation(terms);
  // A singleton is still a source-selected quantity, not invented arithmetic.
  return { conceptId: activeStepId, operation, sourceOperation: operation,
    ...(terms.length === 1 ? { kind: 'quantity', expected: terms[0], tolerance: 0 } : {}),
    scope: terms.length === source.length ? operationScope(cart?.concepts?.[activeStepId], operation) : 'source_subtask' };
}

function namedSourceCollection(cart, session, activeStepId, question, locale) {
  const value = normalizedQuestion(question);
  const selector = value.match(/^(?:what is the sum of the|quelle est la somme des) (.+)$/u)?.[1];
  if (!selector) return null;
  const source = authoredAdditiveTerms(cart, session, activeStepId, locale);
  if (!source) return null;
  const named = selector.match(new RegExp(`^(${SCALAR})${locale === 'fr' ? '' : 's'}$`, 'u'));
  const singleFrequency = /^(?:(?:values|numbers) that (?:appear|occur) only once|(?:valeurs|nombres) qui (?:apparaissent|figurent) une seule fois)$/u.test(selector);
  const terms = named ? source.filter(term => term === Number(named[1].replace(',', '.')))
    : singleFrequency ? source.filter(term => source.filter(other => other === term).length === 1) : null;
  return bindSourceCollection(cart, session, activeStepId, terms, locale);
}

function adoptsReferencedOperation(tutorText, question, operation) {
  const text = String(tutorText).replace(/\*\*/g, '');
  const questionAt = text.lastIndexOf(question);
  if (questionAt < 0) return false;
  const body = text.slice(0, questionAt);
  const operationAt = body.lastIndexOf(operation);
  if (operationAt < 0 || !/^[\s.!:]*$/u.test(body.slice(operationAt + operation.length))) return false;
  const prefix = body.slice(0, operationAt).split(/\r?\n|(?<=[.!?])\s+/u).at(-1).trim();
  if (!prefix) return true;
  // A reported or abandoned calculation is not a task. Limit references to
  // direct instructional framing; explicit questions retain their usual path.
  return /^(?:(?:so|now|then|donc|alors)[, ]+)?(?:add\b|calculate\b|combine\b|use\b|group\b|start with\b|begin with\b|take (?:every|all|these|those|this)\b|we (?:are |['’]re )?adding\b|we['’]re adding\b|let(?: us|['’]s) (?:add|use|group)\b|commençons par\b|additionnons\b|ajoutons\b|prenons\b|regroupons\b|nous additionnons\b)/iu.test(prefix);
}

/** Bind explicit arithmetic in the question, or a closed reference to the
 * single operation in this reply's explanation. Never search earlier turns. */
export function bindSourceSubtask(cart, session, activeStepId, tutorText, locale = DEFAULT_LOCALE) {
  const question = finalTutorQuestion(tutorText);
  if (!question || (String(tutorText).match(/[?？]/gu) || []).length !== 1) return null;
  const collection = namedSourceCollection(cart, session, activeStepId, question, locale);
  if (collection) return collection;
  // A blank RHS is a requested calculation, not an asserted incomplete
  // equality. Normalize only its question marker; earlier equalities remain
  // visible and cannot be discarded to extract a convenient arithmetic suffix.
  const calculationQuestion = question.replace(/(?<![<>=!])=\s*[?？]\s*$/u, '?');
  const spoken = spokenArithmeticQuestion(calculationQuestion);
  if (spoken) return bindArithmeticOperation(cart, session, activeStepId, spoken, locale, tutorText);
  const claims = algebraicEvidenceClaims(calculationQuestion, {}, { learnerCandidate: true });
  const expressions = claims.filter(claim => claim.fingerprint?.startsWith('expression:') && canonicalArithmetic(claim.text));
  if (expressions.length === 1) return bindArithmeticOperation(cart, session, activeStepId, expressions[0].text.trim(), locale, tutorText);
  if (claims.length) return null;
  const kind = referencedOperationKind(question);
  if (!kind) return null;
  const lists = explicitValueLists(tutorText);
  if (lists.length) {
    if (kind !== 'addition' || lists.length !== 1
      || numericValueNegatedNear(String(tutorText).replace(/\*\*/g, ''), lists[0].index)) return null;
    const raw = String(tutorText).replace(/\*\*/g, '');
    const questionAt = raw.lastIndexOf(question);
    const listEnd = lists[0].index + lists[0].text.length;
    // A closed reference immediately following an explicit list belongs to
    // that list. Earlier worked facts do not make its operands ambiguous;
    // an intervening calculation or a second list still does.
    if (questionAt < listEnd || !/^[\s.!:]*$/u.test(raw.slice(listEnd, questionAt))) return null;
    return bindSourceCollection(cart, session, activeStepId, lists[0].values, locale);
  }
  // Include all mathematical claims: an equation with a supplied answer or a
  // second calculation makes this reference unsuitable for independent work.
  const explained = algebraicEvidenceClaims(tutorText, {}, { learnerCandidate: true });
  if (explained.length !== 1 || !explained[0].fingerprint?.startsWith('expression:')) return null;
  const operation = explained[0].text.trim();
  if (!canonicalArithmetic(operation) || (kind === 'addition' && !flatAdditiveTerms(operation))) return null;
  if (!adoptsReferencedOperation(tutorText, question, operation)) return null;
  return bindArithmeticOperation(cart, session, activeStepId, operation, locale, tutorText);
}

function oneVisibleQuestion(tutorText) {
  const text = String(tutorText || '').trim();
  if (!text) return null;
  const count = (text.match(/[?？]/gu) || []).length;
  return { text, count, question: count === 1 ? finalTutorQuestion(text) : text };
}

function normalizedQuestion(text) {
  return normalizeUnicode(String(text || '')).replace(/\*{2,}/g, '')
    .toLowerCase().replace(/\s+/g, ' ').replace(/[?？]\s*$/u, '').trim();
}

function declarativeLabelAliases(values) {
  const blocked = /\b(?:is|are|equals?|gives?|got|add|adds|divided|est|sont|égale?s?|donne|obtiens?)\b/iu;
  return [...new Set((values || []).map(value => normalizeUnicode(String(value || ''))
    .toLowerCase().replace(/\s+/g, ' ').replace(/^(?:the|le|la|les)\s+/u, '').trim())
    .filter(value => value && value.split(' ').length <= 4
      && /^[\p{L}_][\p{L}\p{M}_'’ -]*$/u.test(value) && !blocked.test(value)))];
}

function declaredScalar(node, locale) {
  const quantityClaims = evidenceValidationSpecs(node)
    .filter(spec => spec?.type === 'quantity_claims')
    .flatMap(spec => spec.claims || []);
  if (quantityClaims.length > 1) return null;
  const contracts = [];
  const numericExpected = Number(node?.numeric_validation?.expected);
  const numericTolerance = Number(node?.numeric_validation?.tolerance || 0);
  if (Number.isFinite(numericExpected) && Number.isFinite(numericTolerance) && numericTolerance >= 0) {
    contracts.push({
      expected: numericExpected,
      tolerance: numericTolerance,
      aliases: pickArray(node.numeric_validation.required_keywords, locale).value || [],
    });
  }
  if (quantityClaims.length === 1) {
    const expected = Number(quantityClaims[0]?.expected);
    const tolerance = Number(quantityClaims[0]?.tolerance || 0);
    if (!Number.isFinite(expected) || !Number.isFinite(tolerance) || tolerance < 0) return null;
    contracts.push({ expected, tolerance, aliases: quantityClaims[0].aliases || [] });
  }
  if (!contracts.length) return null;
  const first = contracts[0];
  if (contracts.some(contract => Math.abs(contract.expected - first.expected)
    > 1e-10 * Math.max(1, Math.abs(first.expected)))) return null;
  return {
    expected: first.expected,
    tolerance: Math.min(...contracts.map(contract => contract.tolerance)),
    aliases: declarativeLabelAliases(contracts.flatMap(contract => contract.aliases)),
  };
}

function flatAdditiveTerms(operation) {
  const value = normalizeUnicode(String(operation || ''))
    .replace(/,(?=\d)/g, '.')
    .replace(/\s+/g, '');
  const number = String.raw`(?:\d+(?:\.\d+)?|\.\d+)`;
  if (!new RegExp(`^[+-]?${number}(?:[+-]${number})+$`, 'u').test(value)) return null;
  const terms = value.match(new RegExp(`[+-]?${number}`, 'gu'))?.map(Number) || [];
  return terms.length > 1 && terms.every(Number.isFinite) ? terms : null;
}

/** Return the one source-authored additive term multiset that proves the
 * declared scalar. Generated prefix tasks and ambiguous decompositions carry
 * no whole-collection authority. */
export function authoredAdditiveTerms(cart, session, activeStepId, locale = DEFAULT_LOCALE) {
  if (cart?.concepts?.[activeStepId]?.source_collection !== undefined) {
    return orderedSourceValues(cart, cart.concepts[activeStepId]);
  }
  const scalar = declaredScalar(cart?.concepts?.[activeStepId], locale);
  if (!scalar) return null;
  const formula = pick(cart?.concepts?.[activeStepId]?.formula_explanation, locale).value || '';
  const equations = String(formula).split(/\n+/).flatMap((line) => {
    const sides = line.split('=');
    if (sides.length !== 2) return [];
    const operation = sides[0].replace(/^.*?:\s*/, '').trim();
    const terms = flatAdditiveTerms(operation);
    const result = Number(normalizeUnicode(sides[1]).trim().replace(',', '.'));
    if (!terms || !Number.isFinite(result)) return [];
    const total = terms.reduce((sum, term) => sum + term, 0);
    if (Math.abs(total - result) > 1e-10 * Math.max(1, Math.abs(result))) return [];
    return [{ operation, terms, result }];
  });
  if (!equations.length || equations.length > 16) return null;

  const sourceKeys = new Set(sourceOperations(cart, session, activeStepId, locale)
    .filter(operation => flatAdditiveTerms(operation))
    .map(operation => normalized(operation)));
  const sourceLeaves = equations.filter(equation => sourceKeys.has(normalized(equation.operation)));
  const targetEquations = equations.filter(equation => (
    Math.abs(equation.result - scalar.expected) <= scalar.tolerance
  ));
  const matches = new Map();
  for (const equation of targetEquations) {
    const choices = equation.terms.map(term => sourceLeaves.filter(leaf => (
      leaf !== equation && Math.abs(leaf.result - term) <= 1e-10 * Math.max(1, Math.abs(term))
    )));
    const fullyLinked = choices.every(group => group.length > 0);
    let terms = equation.terms;
    if (fullyLinked) {
      const expanded = [];
      let ambiguous = false;
      for (const group of choices) {
        const alternatives = new Map(group.map((leaf) => {
          const sorted = [...leaf.terms].sort((left, right) => left - right);
          return [JSON.stringify(sorted), sorted];
        }));
        if (alternatives.size !== 1) {
          ambiguous = true;
          break;
        }
        expanded.push(...[...alternatives.values()][0]);
      }
      if (ambiguous) continue;
      terms = expanded;
    } else if (!sourceKeys.has(normalized(equation.operation))) {
      continue;
    }
    const sorted = [...terms].sort((left, right) => left - right);
    matches.set(JSON.stringify(sorted), sorted);
    if (matches.size > 1) return null;
  }
  return matches.size === 1 ? [...matches.values()][0] : null;
}

function exactRecoveryQuestion(node, tutorText, locale) {
  const scaffold = pick(node?.recovery_scaffold, locale).value;
  return Boolean(scaffold && normalizedQuestion(tutorText) === normalizedQuestion(scaffold));
}

function genericLabelQuestion(question, aliases, locale) {
  const value = normalizedQuestion(question);
  for (const alias of aliases) {
    const candidates = locale === 'fr' ? [
      `quel est ${alias}`, `quel est le ${alias}`, `quelle est ${alias}`, `quelle est la ${alias}`,
      `quelle est la valeur de ${alias}`, `quelle est la valeur du ${alias}`,
      `quelle est la valeur de la ${alias}`,
    ] : [`what is ${alias}`, `what is the ${alias}`, `what is the value of ${alias}`, `what is the value of the ${alias}`];
    if (candidates.includes(value)) return true;
  }
  return false;
}

function genericWholeSumQuestion(question, scalar, locale) {
  const aliases = new Set(scalar.aliases);
  let value = normalizedQuestion(question);
  // Normalize only the request verb; the closed whole-collection object below
  // still rejects subset qualifiers and any additional mathematical task.
  if (locale === 'fr' && (aliases.has('somme') || aliases.has('total'))) {
    value = value.replace(/^peux-tu additionner (?=toutes les )/u,
      `quelle est ${aliases.has('somme') ? 'la somme' : 'le total'} de `);
  } else if (aliases.has('sum') || aliases.has('total')) {
    value = value.replace(/^(?:can you (?:help me (?:with that )?by adding(?: up)?|add(?: up)?)|what (?:sum|total) do you get when you add) (?=all )/u,
      `what is the ${aliases.has('sum') ? 'sum' : 'total'} of `);
  }
  // A closed whole-collection noun phrase permits ordinary wording, but no
  // subset or count filter can inherit the whole target. A source-collection
  // locative is allowed only as a complete phrase, never an arbitrary suffix.
  const match = locale === 'fr'
    ? value.match(/^quelle? est (?:le |la )?(total|somme) (?:de toutes les |des )(?:valeurs|nombres|données)(?: (?:listées|données|donnés))?(?: (?:de la série|de l['’]ensemble|du jeu) de données)?$/u)
    : value.match(/^what is (?:the )?(total|sum) of (?:all (?:the )?|the |these )?(?:(?:listed|given|data) )?(?:values|numbers|data)(?: in (?:the |this )(?:data ?set|list))?$/u);
  return Boolean(match && aliases.has(match[1]));
}

function referencedWholeSumQuestion(tutorText, question, scalar, locale) {
  const value = normalizedQuestion(question);
  const reference = locale === 'fr' ? /^peux-tu m['’]aider avec ce calcul$/u
    : /^can you help me with (?:that|this) calculation$/u;
  if (!reference.test(value)) return false;
  const raw = String(tutorText).replace(/\*\*/g, '');
  const at = raw.lastIndexOf(question);
  if (at < 0) return false;
  const statement = raw.slice(0, at).trim().split(/\r?\n|(?<=[.!?])\s+/u).filter(Boolean).at(-1) || '';
  // The nearest explicit task, not a remote goal or any number in history.
  // Optional purpose names one topic; the actual collection remains closed.
  const match = normalizedQuestion(statement).match(locale === 'fr'
    ? /^(?:maintenant, )?(?:pour calculer (?:le|la) [\p{L}]+, )?nous devons trouver ((?:le total|la somme) .+)[.!]$/u
    : /^(?:now, )?(?:to calculate the [\p{L}]+, )?we need to find (the (?:sum|total) .+)[.!]$/u);
  return Boolean(match && genericWholeSumQuestion(`${locale === 'fr' ? 'Quelle est' : 'What is'} ${match[1]}?`, scalar, locale));
}

/** Classify exactly one visible tutor question using only source-verified math,
 * an authored recovery question, or the closed scalar-label grammar above. */
export function resolveSourceGrouping(cart, session, activeStepId, tutorText, locale = DEFAULT_LOCALE, currentMessage = '') {
  const evidenceSession = projectCurrentTaskEvidence(cart, session, activeStepId, currentMessage, locale);
  return sourceGroupingClaims(cart, activeStepId, tutorText, evidenceSession?.history || [], (content, history) => {
    const question = oneVisibleQuestion(content);
    if (!question || question.count !== 1) return null;
    const groupReference = bindArithmeticAnswerReference(content, question.question, true);
    const historicalSession = { ...session, history };
    const operation = bindSourceSubtask(cart, historicalSession, activeStepId, content, locale);
    const source = authoredAdditiveTerms(cart, historicalSession, activeStepId, locale);
    const explicit = Boolean(spokenArithmeticQuestion(question.question)
      || algebraicEvidenceClaims(question.question, {}, { learnerCandidate: true })
        .some(claim => claim.fingerprint?.startsWith('expression:') && canonicalArithmetic(claim.text)));
    return { question: question.question, groupReference, explicit, values: operation && source ? verifiedTaskTerms(operation, source) : null };
  }, locale);
}

function typedArithmeticTaskOwners(cart, session, tutorText, locale) {
  const owners = [];
  for (const [conceptId, node] of Object.entries(cart?.concepts || {})) {
    for (const declaration of typedTeachingDeclarations(node, locale)
      .filter(row => row.declarationType === 'arithmetic_relation')) {
      const binding = bindSourceSubtask(cart, session, conceptId, tutorText, locale);
      if (!binding || canonicalArithmetic(binding.sourceOperation) !== canonicalArithmetic(declaration.sourceOperation)
        || !arithmeticRelationEvidence(`${declaration.sourceOperation} = ${declaration.expected}`, {
          type: 'arithmetic_relation', ...declaration.comparison,
        })) continue;
      owners.push({ ...binding, conceptId, typedDeclaration: declaration });
    }
  }
  return owners;
}

function typedComparisonTaskOwners(cart, tutorText, locale) {
  const visible = oneVisibleQuestion(tutorText);
  if (!visible || visible.count !== 1 || !visible.question) return [];
  const owners = [];
  for (const [conceptId, node] of Object.entries(cart?.concepts || {})) {
    const rows = typedTeachingDeclarations(node, locale).filter(row => row.declarationType === 'quantity_comparison');
    const grouped = new Map();
    for (const row of rows) grouped.set(row.specIndex, [...(grouped.get(row.specIndex) || []), row]);
    for (const comparisonRows of grouped.values()) {
      const comparison = comparisonRows[0]?.comparison;
      const claims = comparisonRows.map(row => ({ aliases: row.aliases, expected: row.expected, tolerance: row.tolerance }));
      const taskCart = { ...cart, concepts: { ...cart.concepts,
        [conceptId]: { evidence_validations: [{ type: 'quantity_claims', claims }] } } };
      const selected = resolveQuantityTaskSubject(taskCart, conceptId, visible.question, locale);
      if (selected?.length !== 1 || !comparison) continue;
      const claimIndex = selected[0].claimIndex;
      const row = comparisonRows.find(item => item.claimIndex === claimIndex);
      if (!row || selected[0].expected !== row.expected || selected[0].tolerance !== row.tolerance) continue;
      const bothSidesNamed = ['left', 'right'].every(side => comparison[side].aliases.some(alias => keywordMatch(tutorText, alias)));
      // The task must explicitly frame the two declared quantities as a
      // comparison. Plugging the authored values into the existing relation
      // checker checks that framing without treating the task as learner work.
      const context = bothSidesNamed && quantityComparisonEvidence(
        `${comparison.left.aliases[0]} = ${comparison.left.expected}; ${comparison.right.aliases[0]} = ${comparison.right.expected}; ${tutorText}`,
        { type: 'quantity_comparison', ...comparison },
      );
      if (!context) continue;
      const declaration = { ...row, declarationSha256: createHash('sha256')
        .update(JSON.stringify(comparison)).digest('hex') };
      owners.push({ conceptId, kind: 'quantity', scope: 'source_subtask', question: visible.question,
        expected: row.expected, tolerance: row.tolerance, quantityClaim: declaration });
    }
  }
  return owners;
}

export function bindTutorQuestion(cart, session, activeStepId, tutorText, locale = DEFAULT_LOCALE) {
  const visible = oneVisibleQuestion(tutorText);
  if (!visible) return null;
  const unverified = () => ({
    conceptId: activeStepId, kind: 'unverified', scope: 'unverified', question: visible.question,
  });
  if (visible.count !== 1 || !visible.question) return unverified();
  const typedArithmeticOwners = typedArithmeticTaskOwners(cart, session, tutorText, locale);
  if (typedArithmeticOwners.length === 1) return typedArithmeticOwners[0];
  if (typedArithmeticOwners.length > 1) return unverified();
  const typedComparisonOwners = typedComparisonTaskOwners(cart, tutorText, locale);
  if (typedComparisonOwners.length === 1) return typedComparisonOwners[0];
  if (typedComparisonOwners.length > 1) return unverified();
  const grouping = resolveSourceGrouping(cart, session, activeStepId, tutorText, locale);
  if (grouping && !grouping.ok) return unverified();
  if (grouping?.task) {
    const selected = bindSourceCollection(cart, session, activeStepId, grouping.task.values, locale);
    return selected ? { ...selected, kind: selected.kind || 'operation', question: visible.question,
      sourceSelection: grouping.task } : unverified();
  }
  const partition = bindCollectionPartition(cart, activeStepId, tutorText, locale);
  if (partition) return { ...partition, question: visible.question };
  const operation = bindSourceSubtask(cart, session, activeStepId, tutorText, locale);
  if (operation) {
    const answerReference = bindArithmeticAnswerReference(tutorText, visible.question);
    return { ...operation, kind: operation.kind || 'operation', question: visible.question,
      ...(answerReference ? { answerReference } : {}) };
  }
  if (referencedOperationKind(visible.question)
    && algebraicEvidenceClaims(tutorText, {}, { learnerCandidate: true }).length) return unverified();
  const node = cart?.concepts?.[activeStepId];
  const components = resolveQuantityTaskSubject(cart, activeStepId, visible.question, locale);
  if (components?.length) return {
    conceptId: activeStepId, kind: components.length === 1 ? 'quantity' : 'quantities', scope: 'source_subtask',
    question: visible.question,
    ...(components.length === 1 ? { expected: components[0].expected, tolerance: components[0].tolerance,
      quantityClaim: components[0] } : { quantityClaims: components }),
  };
  const scalar = declaredScalar(node, locale);
  if (!scalar) return unverified();
  const verified = exactRecoveryQuestion(node, tutorText, locale)
    || genericLabelQuestion(visible.question, scalar.aliases, locale)
    || genericWholeSumQuestion(visible.question, scalar, locale)
    || referencedWholeSumQuestion(tutorText, visible.question, scalar, locale);
  if (!verified) return unverified();
  return {
    conceptId: activeStepId,
    kind: 'quantity',
    expected: scalar.expected,
    tolerance: scalar.tolerance,
    scope: operationScope(node, String(scalar.expected)),
    question: visible.question,
  };
}

function projectCurrentTaskEvidence(cart, session, activeStepId, currentMessage, locale) {
  let evidenceSession = session;
  if (String(currentMessage).trim() && session?.history?.at(-1)?.role === 'assistant') {
    // Delivery precedes history commit. Project the same private receipt the
    // commit path will retain, including copy exclusions, without mutating it.
    const attempt = sourceSubtaskAttempt(cart, session, activeStepId, currentMessage, locale);
    const answerTask = answerTaskReceipt(attempt, activeStepId, currentMessage, session.history, locale);
    if (answerTask?.sourceWitness || answerTask?.partitionWitness) evidenceSession = { ...session,
      history: [...session.history, { role: 'user', content: currentMessage, answerTask }] };
  }
  return evidenceSession;
}

export function hasGroundedOperation(text, cart, session, activeStepId, locale = DEFAULT_LOCALE, currentMessage = '') {
  const evidenceSession = projectCurrentTaskEvidence(cart, session, activeStepId, currentMessage, locale);
  return Boolean(bindSourceSubtask(cart, evidenceSession, activeStepId, text, locale));
}

const SCALAR = String.raw`-?(?:\d+(?:[.,]\d+)?|[.,]\d+)`;

function conciseScalarCandidate(message) {
  const clauses = assertionClauses(message, { includeQuestions: true });
  if (clauses.length !== 1) return null;
  // Bare and qualified answers share framing; a subject still requires its
  // task resolver. Whole-result assertions remain independent concept claims.
  const frame = scalarAnswerFrame(clauses[0]);
  return frame && !frame.subject ? frame.value : null;
}

/** A counted collection names the already verified task, not a whole-result
 * alias. Keep multiplicity and every asserted result; mismatches stay ungraded. */
function countedTaskCandidate(clause, binding, source) {
  if (!source || !binding?.sourceOperation) return null;
  const groups = sourceFrequencyClaims(clause);
  if (groups.length !== 1 || groups[0].format !== 'counted') return null;
  const group = groups[0];
  const prefix = clause.slice(0, group.index).trim();
  if (!/^(?:the|les)?$/iu.test(prefix)) return null;
  const tail = clause.slice(group.index + group.text.length).trim();
  const result = tail.match(new RegExp(`^(?:add(?:s)?\\s+(?:up\\s+)?to|sum\\s+to|make|font|donnent|=)\\s*(${SCALAR})[.!]?$`, 'iu'));
  if (!result || !Number.isInteger(group.count) || group.count < 1 || group.count > source.length) return null;
  const terms = Array(group.count).fill(group.value);
  const expectedTerms = verifiedTaskTerms(binding, source);
  if (!expectedTerms || terms.length !== expectedTerms.length
    || !subtractSourceTerms(expectedTerms, terms)) return null;
  return result[1];
}

function equationScalarCandidate(message, operation) {
  const raw = normalizeUnicode(String(message || '')).replace(/[.!?？]\s*$/u, '').trim();
  if (!/^[\s\d.,()+\-*/=×·÷−–—]+$/u.test(raw)) return null;
  const claims = algebraicEvidenceClaims(raw, {}, { learnerCandidate: true })
    .filter(claim => claim.fingerprint?.startsWith('equation:'));
  if (claims.length !== 1) return null;
  const sides = claims[0].text.split('=').map(side => side.trim());
  if (sides.length !== 2) return null;
  const scalar = new RegExp(`^${SCALAR}$`, 'u');
  for (const [taskSide, answerSide] of [[sides[0], sides[1]], [sides[1], sides[0]]]) {
    if (!scalar.test(answerSide)) continue;
    if (expressionEquivalentEvidence(taskSide, {
      type: 'expression_equivalence', expected: operation.replace(/,(?=\d)/g, '.'),
    })) return answerSide;
  }
  return null;
}

function frozenTeachingTask(entry) {
  const task = entry?.teachingTask;
  if (!task || typeof task.conceptId !== 'string') return null;
  // Keep the declared kind even when corrupted so validation can refuse it;
  // silently rebinding from text would bypass frozen ownership.
  if (task.kind === 'partition' || task.kind === 'quantities') return { ...task };
  if (task.scope === 'unverified') return { ...task, kind: 'unverified' };
  if (task.kind === 'quantity' && Number.isFinite(task.expected)
    && ['source_subtask', 'active_result'].includes(task.scope)) return { ...task };
  const operation = String(task.operation || '').trim();
  const sourceOperation = String(task.sourceOperation || '').trim();
  if (!canonicalArithmetic(operation) || !canonicalArithmetic(sourceOperation)) return null;
  if (!['source_subtask', 'active_result'].includes(task.scope)) return null;
  return { ...task, conceptId: task.conceptId, operation, sourceOperation, scope: task.scope };
}

function independentTaskClause(cart, clause, locale) {
  const mathematicalClaims = algebraicEvidenceClaims(clause, {}, { learnerCandidate: true });
  if (mathematicalClaims.some(claim => /[=+*/^]|\d\s*-\s*\d/.test(claim.text))) return true;
  const values = extractNumericValues(clause);
  if (!values.length) return true;
  for (const node of Object.values(cart?.concepts || {})) {
    const aliases = [...new Set([locale, 'en', 'fr'].flatMap(language => (
      pickArray(node.numeric_validation?.required_keywords, language).value || []
    )))];
    const declarations = evidenceValidationSpecs(node).filter(spec => spec.type === 'quantity_claims')
      .flatMap(spec => spec.claims || []);
    for (const labelAliases of [aliases, ...declarations.map(claim => claim.aliases || [])]) {
      const labels = labelAliases.filter(alias => /^[\p{L}\s_]+$/u.test(alias)
        && !/^(?:answer|result|value|réponse|résultat|valeur)$/iu.test(alias));
      if (labels.length && values.some(expected => assessQuantityClaim(clause,
        { aliases: labels, expected, tolerance: 0 }).found)) return true;
    }
    // Preserve already-authored verbal mathematical evidence, including the
    // nonnumeric concept validators. Numeric-only/generic answer phrases do
    // not make a dependent result into an independently labelled claim.
    if ([locale, 'en', 'fr'].flatMap(language => pickArray(node.evidence_keywords, language).value || []).some(keyword => (
      /\p{L}/u.test(keyword) && /\d/.test(keyword)
      && !/^(?:got|equals?|answer|result|obtiens|égale|réponse|résultat)\b/iu.test(keyword)
      && keywordMatch(clause, keyword)
    ))) return true;
  }
  return false;
}

/** A learner can choose a source-valid calculation without being asked for it.
 * Reuse the same arithmetic/source witness as asked tasks; this creates no
 * new graph validator and does not endorse the rest of a mixed message. */
function volunteeredSourceAttempt(cart, session, activeStepId, message, locale) {
  const narrated = narratedSourceAttempt(cart, session, activeStepId, message, locale);
  if (narrated) return narrated;
  const clauses = assertionClauses(message, { includeQuestions: true });
  const candidates = clauses.flatMap((clause, index) => (
    algebraicEvidenceClaims(clause, {}, { learnerCandidate: true })
      .filter(claim => claim.fingerprint?.startsWith('equation:'))
      .map(claim => ({ ...claim, index }))
  ));
  if (candidates.length !== 1) return null;
  const claim = candidates[0];
  const sides = claim.text.split('=').map(side => side.trim());
  if (sides.length !== 2) return null;
  const numeric = new RegExp(`^${SCALAR}$`, 'u');
  const orientation = [sides, [...sides].reverse()].find(([operation, result]) => canonicalArithmetic(operation) && numeric.test(result));
  if (!orientation) return null;
  const [operation, result] = orientation;
  const task = bindArithmeticOperation(cart, session, activeStepId, operation, locale);
  if (!task) return null;
  const scalar = declaredScalar(cart?.concepts?.[activeStepId], locale);
  const wholeClaim = scalar && assessQuantityClaim(message, scalar);
  if (wholeClaim?.found && !wholeClaim.valid) return null;
  const rest = clauses.filter((_, index) => index !== claim.index).join('; ');
  const proofNode = { numeric_validation: { expected: Number(result.replace(',', '.')), tolerance: 0 },
    evidence_validations: [{ type: 'expression_equivalence', expected: operation }] };
  if (!independentEvidenceText(proofNode, claim.text, session?.history || [], locale, { learnerCandidate: true }).trim()) {
    return { ...task, level: 'none', kind: 'unverified_task', independentMessage: rest };
  }
  const correct = expressionEquivalentEvidence(result, {
    type: 'expression_equivalence', expected: operation.replace(/,(?=\d)/g, '.'), tolerance: 1e-10,
  });
  return { ...task, level: correct ? (task.scope === 'active_result' ? 'complete' : 'partial') : 'misconception',
    kind: correct ? 'source_subtask' : 'source_subtask_mismatch',
    dependentMessage: result,
    // Retain a new complete derivation if a previously supplied bare result
    // would otherwise mask it. Partial work cannot prove a coincident target.
    independentMessage: task.scope === 'active_result' && correct ? message : rest };
}

/** Parse closed arithmetic narration without deciding its truth or source.
 * Continuations inherit only the immediately preceding explicit result. */
function narratedCalculations(message) {
  const clauses = assertionClauses(message, { includeQuestions: true });
  const chains = [];
  let chain = null;
  for (let index = 0; index < clauses.length; index++) {
    const raw = clauses[index].replace(/[.!?？]$/, '').trim();
    const claim = raw.match(new RegExp(`^(.+?)(?:\\s*=\\s*|\\s+(?:is|est|makes?|gives?|font|donne(?:nt)?|equals?|égale(?:nt)?)\\s+)(${SCALAR})$`, 'iu'));
    if (!claim) { chain = null; continue; }
    const lhs = claim[1];
    const symbolic = normalizeSpokenOperators(normalizeUnicode(lhs.toLowerCase()));
    const continuation = symbolic.match(new RegExp(`^([+*/-])\\s*(${SCALAR})$`, 'u'));
    const group = sourceFrequencyClaims(lhs).find(row => row.format === 'counted'
      && row.index === 0 && row.text.length === lhs.length);
    const operation = group && Number.isSafeInteger(group.count) && group.count > 0 && group.count <= 1024
      ? termsOperation(Array.from({ length: group.count }, () => group.value))
      : canonicalArithmetic(symbolic);
    if (continuation && chain) {
      chain.steps.push({ index, result: claim[2],
        operation: `${chain.steps.at(-1).result}${continuation[1]}${continuation[2]}`,
        continuation: { operator: continuation[1], operand: continuation[2] } });
    } else if (operation) {
      chain = { steps: [{ index, result: claim[2], operation }] };
      chains.push(chain);
    } else chain = null;
  }
  return { clauses, chains };
}

function narratedSourceAttempt(cart, session, activeStepId, message, locale) {
  const parsed = narratedCalculations(message);
  if (!parsed.chains.length) return null;
  // Separate equations form one calculation only when each new line uses
  // the preceding result. Competing answers to the same task stay ambiguous.
  if (parsed.chains.some((chain, index) => index > 0
    && !arithmeticLiterals(chain.steps[0].operation).includes(
      Number(parsed.chains[index - 1].steps.at(-1).result.replace(',', '.'))))) return null;
  const steps = parsed.chains.flatMap(chain => chain.steps);
  const owned = new Set(steps.map(step => step.index));
  const rest = parsed.clauses.filter((_, index) => !owned.has(index)).join('; ');
  const scalar = declaredScalar(cart?.concepts?.[activeStepId], locale);
  const whole = scalar && assessQuantityClaim(message, scalar);
  if (whole?.found && !whole.valid) return {
    conceptId: activeStepId, scope: 'active_result', level: 'misconception',
    kind: 'source_subtask_conflict', conflictedConceptId: activeStepId, independentMessage: rest,
  };
  // Do not bind a parsed prefix when a numeric continuation is unresolved.
  if (rest && /\d/.test(rest)) return null;
  let task;
  const checkedWork = [];
  for (const step of steps) {
    let expanded = step.continuation
      ? `${/[*/]/u.test(step.continuation.operator) ? `(${task.sourceOperation})` : task.sourceOperation}${step.continuation.operator}${step.continuation.operand}` : step.operation;
    const terms = step.continuation && flatAdditiveTerms(task.sourceOperation);
    if (terms && /[+-]/u.test(step.continuation.operator)) {
      const operand = Number(step.continuation.operand.replace(',', '.'));
      expanded = termsOperation([...terms, step.continuation.operator === '-' ? -operand : operand]);
    }
    // Earlier checked results can supply operands in a later explicit line,
    // just as worked tutor facts can. They never become authority merely by
    // appearing in the text: binding verifies source membership/multiplicity.
    const verified = step.continuation
      ? bindSourceArithmetic(cart, session, activeStepId, expanded, locale)
      : bindArithmeticOperation(cart, session, activeStepId, expanded, locale, checkedWork.join('\n'));
    if (!verified) return null;
    task = { ...verified, operation: step.operation };
    if (!expressionEquivalentEvidence(step.result, {
      type: 'expression_equivalence', expected: step.operation.replace(/,(?=\d)/g, '.'), tolerance: 1e-10,
    })) return { ...task, level: 'misconception', kind: 'source_subtask_mismatch',
      dependentMessage: step.result, independentMessage: rest };
    checkedWork.push(`${expanded}=${step.result}`);
  }
  const last = steps.at(-1);
  // Normalize both sides of the provenance comparison with this same closed
  // grammar. Copying a supplied explanation is not a new calculation.
  const history = (session?.history || []).map(entry => {
    if (entry.role !== 'assistant') return entry;
    const prior = narratedCalculations(entry.content);
    const equations = prior.chains.flatMap(chain => chain.steps
      .filter(step => !/[?？]/u.test(prior.clauses[step.index]))
      .map(step => `${step.operation}=${step.result}`));
    return { ...entry, content: [entry.content, ...equations].join('; ') };
  });
  const proof = `${last.operation}=${last.result}`;
  const proofNode = { numeric_validation: { expected: Number(last.result.replace(',', '.')), tolerance: 0 },
    evidence_validations: [{ type: 'expression_equivalence', expected: last.operation }] };
  if (!independentEvidenceText(proofNode, proof, history, locale, { learnerCandidate: true }).trim()) {
    return { ...task, level: 'none', kind: 'unverified_task', independentMessage: rest };
  }
  return { ...task, level: task.scope === 'active_result' ? 'complete' : 'partial', kind: 'source_subtask',
    dependentMessage: last.result,
    independentMessage: task.scope === 'active_result' ? `${proof}; ${rest}` : rest };
}

/** Validate the requested task, while retaining separately stated mathematical
 * work. An unresolved task never turns its dependent number into whole evidence. */
export function sourceSubtaskAttempt(cart, session, activeStepId, message, locale = DEFAULT_LOCALE) {
  const raw = String(message || '').trim();
  const lastTutor = (session?.history || []).filter(entry => entry.role === 'assistant').at(-1);
  const taskSession = { ...session, history: (session?.history || []).slice(0, (session?.history || []).lastIndexOf(lastTutor)) };
  const recordedBinding = frozenTeachingTask(lastTutor);
  let binding = recordedBinding
    || bindTutorQuestion(cart, taskSession, activeStepId, lastTutor?.content || '', locale);
  if (binding?.kind === 'partition') return partitionSubtaskAttempt(cart, session, activeStepId, binding, raw, locale);
  if (lastTutor?.teachingTask && binding && binding.scope !== 'unverified') {
    // A frozen component owner must still match both the visible task and the
    // source declaration. Do not let edited history or a changed cartridge
    // reinterpret an old bare answer as a new quantity.
    const rebound = bindTutorQuestion(cart, taskSession, binding.conceptId, lastTutor?.content || '', locale);
    // Older arithmetic-only receipts omit display metadata. Accept that closed
    // shape only when the current source independently rebuilds the same task;
    // a grouped/quantity task has additional ownership that cannot be omitted.
    const legacyOperation = Object.keys(binding).every(key =>
      ['conceptId', 'operation', 'sourceOperation', 'scope'].includes(key));
    const comparable = legacyOperation
      ? { ...binding, kind: 'operation', question: rebound?.question } : binding;
    if (!rebound || JSON.stringify(rebound) !== JSON.stringify(comparable)) binding = {
      conceptId: binding.conceptId, scope: 'unverified', kind: 'unverified', question: binding.question,
    };
  }
  if (activeStepId && binding?.conceptId && binding.conceptId !== activeStepId
    && binding.scope === 'unverified') {
    // A prior task remains usable only when its frozen ownership rebinds to
    // current source. An unverified prior question must not hide evidence for
    // the current active step or swallow a wrong active-step answer.
    return volunteeredSourceAttempt(cart, session, activeStepId, raw, locale);
  }
  if (!binding) return volunteeredSourceAttempt(cart, session, activeStepId, raw, locale);
  if (binding.kind === 'quantities') {
    // Only a complete, unlabelled ordered tuple inherits the task's order.
    // Labelled/partial reasoning stays with the existing quantity validators.
    // Comma decimals require an explicit conjunction or semicolon separator.
    const scalar = String.raw`[+-]?(?:\d+(?:[.,]\d+)?|\.\d+)`;
    const tuple = normalizeUnicode(raw).trim().replace(/[.!]$/, '')
      .replace(/\s+(?:respectively|respectivement)$/iu, '');
    const separator = String.raw`(?:\s+(?:and|et)\s+|\s*;\s*|,\s+(?:(?:and|et)\s+)?)`;
    const tuplePattern = new RegExp(`^${scalar}(?:${separator}${scalar})+$`, 'iu');
    if (!tuplePattern.test(tuple)) return null;
    const values = tuple.split(new RegExp(separator, 'iu'));
    if (values.length !== binding.quantityClaims.length) return {
      ...binding, level: 'none', kind: 'unverified_task', independentMessage: '',
    };
    const quantityAnswers = binding.quantityClaims.map((claim, index) => ({
      ...claim, dependentMessage: values[index],
    }));
    const correct = quantityAnswers.every(answer => Math.abs(Number(answer.dependentMessage.replace(',', '.'))
      - answer.expected) <= answer.tolerance);
    return { ...binding, quantityAnswers, level: correct ? 'partial' : 'misconception',
      kind: correct ? 'source_subtask' : 'source_subtask_mismatch', independentMessage: '' };
  }
  const narrated = narratedSourceAttempt(cart, session, activeStepId, raw, locale);
  if (narrated) return narrated;
  const dependent = [];
  const independent = [];
  let unresolved = false;
  let clarificationRequest = false;
  const source = authoredAdditiveTerms(cart, session, activeStepId, locale);
  const numericAliases = Object.values(cart?.concepts || {}).flatMap(node => [
    ...pickArray(node?.numeric_validation?.required_keywords, locale).value,
    ...pickArray(node?.numeric_validation?.required_keywords, DEFAULT_LOCALE).value,
    ...evidenceValidationSpecs(node).flatMap(spec => spec.type === 'quantity_claims'
      ? spec.claims.flatMap(claim => claim.aliases || []) : []),
  ]);
  const originalClauses = new Set(assertionClauses(raw, { includeQuestions: true }));
  for (const clause of assertionClausesWithNumericContinuations(
    raw,
    [...new Set(numericAliases)],
    { includeQuestions: true },
  )) {
    if (!originalClauses.has(clause)) {
      const owners = Object.values(cart?.concepts || {}).filter(node => (
        node?.numeric_validation
        && statesExpectedNumericResult(clause, node, locale)
      ));
      if (owners.length && !owners.some(node => numericValueIsResult(
        clause, node, locale, { requireFullChain: true },
      ))) {
        unresolved = true;
        continue;
      }
    }
    // A question about an operation is not an assertion of its operands or
    // result. Use the same support intent as delivery, at clause granularity
    // so separately stated work remains eligible for the existing validators.
    if (classifyStudentMove(clause, locale).meta?.explanation_request) {
      clarificationRequest = true;
      continue;
    }
    const explicitCandidate = conciseScalarCandidate(clause)
      || contextualScalarCandidate(cart, binding, clause, locale)
      || (binding.operation ? equationScalarCandidate(clause, binding.operation) : null)
      || countedTaskCandidate(clause, binding, source);
    if (explicitCandidate) dependent.push(explicitCandidate);
    else if (independentTaskClause(cart, clause, locale)) independent.push(clause);
    else unresolved = true;
  }
  const independentMessage = independent.join('; ');
  const volunteered = independentMessage && volunteeredSourceAttempt(cart, session, activeStepId, independentMessage, locale);
  if (volunteered && (!dependent.length || binding.scope === 'unverified')) return {
    ...volunteered, ...(clarificationRequest ? { clarificationRequest } : {}),
  };
  if (unresolved) {
    // A complete, independently source-verified equation remains useful even
    // when surrounding narration cannot be interpreted. The existing volunteer
    // path checks copies and explicit whole-result conflicts; it does not turn
    // unknown prose or a bare number into proof.
    const explicitWork = volunteeredSourceAttempt(cart, session, activeStepId, raw, locale);
    if (explicitWork?.kind === 'source_subtask') return explicitWork;
    return { ...binding, level: 'none', kind: 'unverified_task', independentMessage, clarificationRequest };
  }
  if (!dependent.length) return clarificationRequest ? {
    ...binding, level: 'none',
    kind: binding.scope === 'unverified' ? 'unverified_task' : 'task_clarification',
    independentMessage, clarificationRequest,
  } : null;
  if (binding.scope === 'unverified' || new Set(dependent.map(value => Number(value.replace(',', '.')))).size !== 1) return {
    ...binding, level: 'none', kind: 'unverified_task', independentMessage,
  };
  const candidate = dependent[0].replace(/[.!?？]$/, '');
  const correct = binding.kind === 'quantity'
    ? Math.abs(Number(candidate.replace(',', '.')) - binding.expected) <= (binding.tolerance || 0)
    : expressionEquivalentEvidence(candidate, {
      type: 'expression_equivalence', expected: binding.operation.replace(/,(?=\d)/g, '.'),
    });
  const scalar = declaredScalar(cart?.concepts?.[binding.conceptId], locale);
  const claim = scalar && independentMessage ? assessQuantityClaim(independentMessage, scalar) : null;
  if (binding.scope === 'active_result' && claim?.found && !claim.valid) return {
    ...binding, level: 'misconception', kind: 'source_subtask_conflict',
    independentMessage, conflictedConceptId: binding.conceptId,
  };
  return {
    ...binding,
    level: correct ? (binding.scope === 'active_result' ? 'complete' : 'partial') : 'misconception',
    kind: correct ? 'source_subtask' : 'source_subtask_mismatch',
    dependentMessage: candidate,
    independentMessage,
  };
}

/** Project item identity from verified asked operations, never from a subtotal.
 * This is guard context, not new mastery evidence. Missing/ambiguous history
 * and overlapping groups carry no inferred remainder authority. */
export function verifiedAdditiveRemainder(cart, session, activeStepId, currentMessage = '', locale = DEFAULT_LOCALE) {
  const source = authoredAdditiveTerms(cart, session, activeStepId, locale);
  if (!source) return null;
  const history = [...(session?.history || [])];
  if (history.length >= 30) return null; // history may have been trimmed
  if (String(currentMessage).trim()) {
    if (history.at(-1)?.role === 'assistant') history.push({ role: 'user', content: currentMessage });
    else if (history.at(-1)?.role !== 'user' || history.at(-1).content !== currentMessage) return null;
  }
  let remaining = [...source];
  const used = [];
  const partitionPositions = new Set();
  for (let index = 0; index < history.length; index++) {
    const entry = history[index];
    if (entry.role !== 'user') continue;
    const previous = history[index - 1];
    if (previous?.role !== 'assistant') return null;
    const task = frozenTeachingTask(previous);
    if (task?.conceptId && task.conceptId !== activeStepId) continue;
    const prefix = history.slice(0, index);
    const attempt = entry.answerTask?.partitionWitness
      ? recordedPartitionAttempt(cart, entry, { ...session, history: prefix }, activeStepId, previous, locale)
      : entry.answerTask?.sourceWitness
      ? recordedSourceAttempt(entry, activeStepId, source, previous)
      : sourceSubtaskAttempt(cart, { ...session, history: prefix }, activeStepId, entry.content, locale);
    if ((entry.answerTask?.sourceWitness || entry.answerTask?.partitionWitness) && !attempt) return null;
    if (attempt?.partitionClaims) {
      const positions = checkedPartitionPositions(attempt, source);
      if (!positions) return null;
      // Positional groups have exact occurrence identity. Do not invent that
      // identity for earlier unpositioned, possibly overlapping arithmetic.
      if (used.length !== partitionPositions.size) return null;
      for (const group of attempt.partitionClaims.filter(row => row.incorrect)) {
        for (let position = group.start; position < group.end; position++) partitionPositions.delete(position);
      }
      for (const position of positions) partitionPositions.add(position);
      used.splice(0, used.length, ...source.filter((_, position) => partitionPositions.has(position)));
      remaining = source.filter((_, position) => !partitionPositions.has(position));
      continue;
    }
    if (attempt?.clarificationRequest || !extractNumericValues(entry.content).length) continue;
    if ((!task && attempt?.kind !== 'source_subtask') || attempt?.kind === 'unverified_task') return null;
    if (attempt?.kind !== 'source_subtask') continue;
    if (attempt.level !== 'partial') return null;
    const terms = verifiedTaskTerms(attempt, source);
    if (!terms) return null;
    const node = { numeric_validation: { expected: Number(attempt.dependentMessage?.replace(',', '.')), tolerance: 0 } };
    if (prefix.some(row => row.role === 'assistant' && statesExpectedNumericResult(row.content, node, locale))) return null;
    // Composition reuses a prior subtotal; it does not consume its source
    // occurrences twice. Nested witnesses have an unambiguous union. Partial
    // overlap without containment remains ambiguous and fails closed.
    if (used.length && terms.some(term => used.includes(term)) && !attempt.composition) return null;
    if (attempt.composition && subtractSourceTerms(used, terms)) continue;
    if (attempt.composition && subtractSourceTerms(terms, used)) {
      remaining = subtractSourceTerms(source, terms);
      used.splice(0, used.length, ...terms);
      if (!remaining) return null;
      continue;
    }
    if (terms.some(term => used.includes(term))) return null;
    remaining = subtractSourceTerms(remaining, terms);
    if (!remaining) return null;
    used.push(...terms);
  }
  return used.length ? { used, remaining } : null;
}

export function teachingOperation(cart, session, activeStepId, locale = DEFAULT_LOCALE) {
  const operations = sourceOperations(cart, session, activeStepId, locale);
  const lastTutor = (session?.history || []).filter(entry => entry.role === 'assistant').at(-1)?.content || '';
  // Continue the operation the learner is asking about. Changing to unrelated
  // operands is not remediation when the preceding subtask was not understood.
  return bindSourceSubtask(cart, session, activeStepId, lastTutor, locale)?.operation || operations[0] || '';
}

/**
 * True when the learner has ALREADY produced the correct result for `operation`.
 *
 * Recovery re-asks the bound operation with fresh wording. That is correct while
 * the learner is stuck, but on s4q17 the learner answered "90 − 70.45 = 19.55"
 * and was then asked the identical subtraction four more times (turns 8–11):
 * every variant was new *text*, so the text-similarity repeat guard never fired,
 * while the learner had demonstrably done the work. Re-demanding demonstrated
 * work is the failure this predicate prevents.
 *
 * Evaluates the arithmetic rather than matching strings, so it transfers to any
 * question whose scaffolds bind a two-operand operation.
 */
export function studentAnsweredOperation(session, operation) {
  const expr = String(operation || '').replace(/\*\*/g, '').trim();
  if (!expr) return false;
  const m = expr.match(/(-?\d+(?:[.,]\d+)?)\s*([+\-−–—*×/÷])\s*(-?\d+(?:[.,]\d+)?)/);
  if (!m) return false;
  const a = Number(String(m[1]).replace(',', '.'));
  const b = Number(String(m[3]).replace(',', '.'));
  if (!Number.isFinite(a) || !Number.isFinite(b)) return false;
  const op = m[2];
  const expected = op === '+' ? a + b
    : (op === '*' || op === '×') ? a * b
      : (op === '/' || op === '÷') ? (b === 0 ? NaN : a / b)
        : a - b;
  if (!Number.isFinite(expected)) return false;

  const tolerance = Math.max(0.01, Math.abs(expected) * 0.001);
  for (const entry of (session?.history || [])) {
    if (entry?.role !== 'user') continue;
    const values = String(entry.content || '').match(/-?\d+(?:[.,]\d+)?/g) || [];
    for (const raw of values) {
      const value = Number(String(raw).replace(',', '.'));
      if (!Number.isFinite(value)) continue;
      // Ignore restatements of the operands themselves; require the RESULT.
      if (Math.abs(value - a) < 1e-9 || Math.abs(value - b) < 1e-9) continue;
      if (Math.abs(value - expected) <= tolerance) return true;
    }
  }
  return false;
}

export function buildSmallerOperationReply(cart, session, activeStepId, locale = DEFAULT_LOCALE) {
  const concept = cart?.concepts?.[activeStepId];
  if (!concept) return '';
  const assistantTurns = (session?.history || [])
    .filter(entry => entry?.role === 'assistant')
    .map(entry => normalized(entry.content).toLowerCase());
  const usedTutorText = assistantTurns.join('\n');
  // Keep the subtask the learner is actually stuck on. The shared focus guard
  // (`unfocused_active_step_prompt`) requires this same bound operation, so
  // switching to fresh operands purely to avoid repetition builds a reply that
  // can never pass, leaving finalContractFallback no legal option and
  // collapsing the turn into a contained 503.
  const bound = teachingOperation(cart, session, activeStepId, locale);
  // Do not re-demand an operation the learner has already completed correctly.
  // Prefer the next unanswered source operation; if every one is done, this route
  // has nothing legitimate left to ask and must defer to escalation rather than
  // loop on demonstrated work.
  const candidates = sourceOperations(cart, session, activeStepId, locale);
  let operation = bound && !studentAnsweredOperation(session, bound) ? bound : '';
  if (!operation) {
    operation = candidates.find(line => !studentAnsweredOperation(session, line)
      && !usedTutorText.includes(normalized(line).toLowerCase())) || '';
  }
  if (!operation && bound && !studentAnsweredOperation(session, bound)) operation = bound;
  if (!operation) return '';

  const label = humanizeConceptId(activeStepId, locale);
  const isSumStep = /(?:sum|total|add|somme|addition)/i.test(String(activeStepId || ''));
  const variants = locale === 'fr'
    ? [
      [
        `Travaillons cette étape ensemble : **${label}**.`,
        isSumStep ? 'Additionner signifie réunir les quantités; commençons par une petite partie.' : 'Commençons par une petite partie du calcul.',
        `Quel résultat obtiens-tu pour **${operation}**?`,
      ],
      [
        `Toujours la même étape : **${label}**.`,
        'Ralentissons et ne faisons que ce seul morceau.',
        `Prends seulement **${operation}** — quel est ce résultat?`,
      ],
      [
        `Restons sur **${label}**.`,
        'Essaie en comptant : partons du premier nombre, puis ajoutons le second du couple.',
        `Combien fait **${operation}**?`,
      ],
      [
        `Un plus petit calcul pour **${label}**.`,
        'Utilise seulement ces deux valeurs; on continuera ensuite.',
        `Écris le résultat de **${operation}** — quel est-il?`,
      ],
    ]
    : [
      [
        `Let's work through this step together: **${label}**.`,
        isSumStep ? 'Adding means combining the amounts; let’s start with one smaller calculation.' : 'Let’s start with one smaller calculation.',
        `What do you get for **${operation}**?`,
      ],
      [
        `Same checkpoint: **${label}**.`,
        'Let’s slow down and do only this first pair.',
        `Take just **${operation}** — what is that result?`,
      ],
      [
        `Still on **${label}**.`,
        'Try it as counting on: start at the first number, then add the second one from the pair.',
        `How much is **${operation}**?`,
      ],
      [
        `One smaller calculation for **${label}**.`,
        'Use the two values on their own, then we will build up from there.',
        `Write the result of **${operation}** — what is it?`,
      ],
    ];
  // Stable operation, changed representation. Repeating an identical sentence is
  // rejected as an ineffective repeat, so select the first framing this session
  // has not already emitted rather than clamping on the last one.
  const unused = variants.find(variant => !usedTutorText.includes(normalized(variant.at(-1)).toLowerCase()));
  return (unused || variants[variants.length - 1]).join('\n\n');
}
