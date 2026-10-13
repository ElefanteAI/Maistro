import { pickArray, DEFAULT_LOCALE } from './i18n.js';
import { keywordMatch } from './matching.js';
import {
  cascadeDownstreamImplicationsFromHistory,
  conceptHasEvidence,
  downstreamImplicationParentIds,
  isAnswerConceptId,
  messageContradictsCartFinalOption,
  reconcileAnswerStepEvidence,
  studentMatchesFinalAnswer,
} from './concept-evidence.js';
import { adoptedMisconceptionTrigger, isBareMisconceptionClaim, misconceptionPhraseMatches } from './misconception-triggers.js';
import { isShortcutEvidenceKeyword, openingConceptId } from './evidence-hygiene.js';
import { shouldBlockGraphDelta, isExplanationRequest, isPureTopicQuestion, classifyStudentMove } from './student-move-classifier.js';
import { assertionClauses, independentEvidenceText } from './evidence-provenance.js';
import { recordConceptLitInsight, markLegacyLearnerQuestionPending, nextSessionTurn } from './session-analytics.js';
import { directClarificationTopic } from './clarification-routing.js';
import { sourceSubtaskAttempt, answerTaskReceipt, verifiedTaskCalculation } from './recovery-action.js';
import { findRelevantStepAttempt } from './step-attempt.js';
import { evidenceValidationSpecs } from './evidence-validator-registry.js';
import { quantityClaimSequence } from './quantity-claim-evidence.js';
import { quantityAssertionText, assessQuantityClaim } from './quantity-claim-evidence.js';
import { numericResultAssertionStatus } from './numeric-result-evidence.js';
import { requiredNumericContextMatches } from './numeric-mismatch-policy.js';
import { quantityComparisonEvidence } from './quantity-comparison-evidence.js';
import { assessSolutionCompletion, solutionRouteTeachingContext } from './solution-completion.js';
import { explicitCompletedCalculation } from './learner-math-assessment.js';

function answerTaskForMessage(cart, session, message, history, activeStepId, locale, storedReceipt = null) {
  const conceptId = activeStepId
    || Object.entries(session.conceptStates || {}).find(([, state]) => state === 'BLOCKED')?.[0];
  const attempt = sourceSubtaskAttempt(cart, { ...session, history }, conceptId, message, locale);
  const receipt = storedReceipt || answerTaskReceipt(attempt, conceptId, message, history, locale);
  return attempt ? {
    conceptId: attempt.conceptId || conceptId, level: attempt.level, scope: attempt.scope,
    independentMessage: attempt.independentMessage || '',
    dependentMessage: attempt.dependentMessage || '',
    conflictedConceptId: attempt.conflictedConceptId || null,
    ...(attempt.quantityClaim ? { quantityClaim: { ...attempt.quantityClaim } } : {}),
    ...(attempt.quantityAnswers ? { quantityAnswers: attempt.quantityAnswers.map(answer => ({ ...answer })) } : {}),
    calculationEvidence: verifiedTaskCalculation(cart, { ...session, history }, attempt.conceptId || conceptId, message, receipt, locale),
  } : null;
}

function taskEvidenceText(task, conceptId, message) {
  if (task?.conflictedConceptId === conceptId) return '';
  if (!task) return message;
  if (task.level === 'complete' && task.scope === 'active_result' && task.conceptId === conceptId) return task.dependentMessage || message;
  return task.independentMessage || '';
}

// Only the graph's learner-evidence path admits tentative mathematical
// candidates. Shared direct validators and tutor assertions remain strict.
function learnerEvidenceText(node, message, history = [], locale = DEFAULT_LOCALE, cart = null) {
  if (cart?.solution_routes?.some(route => route?.proof_contract === 'expanded_result_and_choice')) {
    message = quantityAssertionText(String(message || ''));
  }
  return independentEvidenceText(node, message, history, locale, { learnerCandidate: true });
}

function scopedLearnerEvidence(node, conceptId, message, history, locale, task, cart = null) {
  const projectedMessage = cart?.solution_routes?.some(route => route?.proof_contract === 'expanded_result_and_choice')
    ? quantityAssertionText(String(message || '')) : message;
  if (!String(projectedMessage || '').trim()) return '';
  const scopedTask = projectedMessage === message ? task : null;
  // A concept-specific evidence projection can remove a later result that
  // contradicts an earlier correct formula. Preserve same-turn ownership for
  // numeric results before shortening the learner's work into fragments.
  if (node?.numeric_validation
    && numericResultAssertionStatus(message, node, locale) === 'contradicted') return '';
  const primary = learnerEvidenceText(node, taskEvidenceText(scopedTask, conceptId, projectedMessage), history, locale, cart);
  // Unknown last-question framing cannot erase independently owned, complete
  // typed work. Scalar clause partitioning may split a collection/equation;
  // validate the intact witness before treating that lossy projection as final.
  // An unowned scalar ("unknown" scope) can only preserve typed component work;
  // a numeric_validation concept keeps its one-active-step evidence boundary.
  const unscopedTaskAccepted = scopedTask?.scope === 'unverified'
    || (scopedTask?.scope === 'unknown' && !node.numeric_validation);
  if (unscopedTaskAccepted
    && scopedTask.conflictedConceptId !== conceptId
    && (node.numeric_validation || evidenceValidationSpecs(node).length)
    && !conceptHasEvidence(node, primary, locale)) {
    const whole = assertionClauses(learnerEvidenceText(node, projectedMessage, history, locale, cart), {
      includeQuestions: true, preserveConjunctionSubjects: true,
    }).filter(clause => !isExplanationRequest(clause) && !isPureTopicQuestion(clause)).join('\n');
    const bareScalar = /^\s*[+\-−]?\d+(?:[.,]\d+)?(?:\s*\/\s*\d+)?\s*$/u.test(whole);
    const declaredComponents = evidenceValidationSpecs(node).flatMap(spec =>
      spec.type === 'quantity_claims' ? spec.claims || []
        : spec.type === 'quantity_comparison' ? [spec.left, spec.right] : []);
    const ownsPartialComponent = declaredComponents.some(claim => {
      const assessed = assessQuantityClaim(whole, claim);
      return assessed.found && assessed.valid;
    });
    if (!bareScalar && (conceptHasEvidence(node, whole, locale) || ownsPartialComponent)) return whole;
  }
  if (!node.numeric_validation && evidenceValidationSpecs(node).some(spec => spec.type === 'quantity_claims')
    && scopedTask?.calculationEvidence && scopedTask.conceptId === conceptId && scopedTask.conflictedConceptId !== conceptId) {
    return [primary, scopedTask.calculationEvidence].filter(Boolean).join('; ');
  }
  // An arithmetic subtask answer may carry its own labelled component claim
  // ("... is 15.6. So the mean is 15.6."). The receipt keeps the asked result
  // dependent; only independently owned component assertions become evidence.
  if (!node.numeric_validation && scopedTask?.scope === 'source_subtask' && scopedTask.level === 'partial'
    && scopedTask.conceptId === conceptId && scopedTask.conflictedConceptId !== conceptId
    && !scopedTask.quantityClaim && !scopedTask.quantityAnswers) {
    const whole = learnerEvidenceText(node, projectedMessage, history, locale, cart);
    const declaredComponents = evidenceValidationSpecs(node).flatMap(spec =>
      spec.type === 'quantity_claims' ? spec.claims || []
        : spec.type === 'quantity_comparison' ? [spec.left, spec.right] : []);
    const owned = declaredComponents.filter(claim => {
      const assessed = assessQuantityClaim(whole, claim);
      return assessed.found && assessed.valid;
    });
    if (owned.length) return [primary, ...owned.map(claim => `${claim.aliases[0]} = ${claim.expected}`)]
      .filter(Boolean).join('; ');
  }
  if ((scopedTask?.quantityClaim || scopedTask?.quantityAnswers) && scopedTask.conceptId === conceptId
    && scopedTask.conflictedConceptId !== conceptId) {
    const projected = [];
    for (const answer of scopedTask.quantityAnswers || [{ ...scopedTask.quantityClaim, dependentMessage: scopedTask.dependentMessage }]) {
      const spec = evidenceValidationSpecs(node)[answer.specIndex];
      const claim = spec?.type === 'quantity_claims' ? spec.claims?.[answer.claimIndex]
        : spec?.type === 'quantity_comparison' ? [spec.left, spec.right][answer.claimIndex] : null;
      if (!claim || !answer.dependentMessage) continue;
      // A concise answer gets its label only from the validated original task.
      // Check the actual answer against tutor-copy provenance before projecting
      // that label; this projection is not new learner text or a second ledger.
      const independentAnswer = learnerEvidenceText({ numeric_validation: {
        ...claim, required_keywords: claim.aliases,
      } }, answer.dependentMessage, history, locale, cart);
      if (independentAnswer.trim()) projected.push(`${claim.aliases[0]} = ${independentAnswer}`);
    }
    if (projected.length) return [primary, ...projected].filter(Boolean).join('; ');
  }
  // A copied dependent value must not erase a genuinely new, separately stated
  // calculation. Conflicting claims remain excluded for their own quantity.
  return primary.trim() || scopedTask?.conflictedConceptId === conceptId
    ? primary : learnerEvidenceText(node, scopedTask?.independentMessage || '', history, locale, cart);
}

/** One projection for graph evidence and teaching's missing components. Inputs
 * retain their original task scope and copy provenance before composition. */
export function scopedQuantityComponents(cart, session, conceptId, message = '', locale = DEFAULT_LOCALE,
  { history = session.history || [], answerTask = null } = {}) {
  const node = cart.concepts?.[conceptId];
  if (!node || node.numeric_validation) return [];
  const specs = evidenceValidationSpecs(node).filter(spec => ['quantity_claims', 'quantity_comparison'].includes(spec.type));
  if (!specs.length) return [];
  const records = collectHistoryUserMessages({ ...session, history }, cart, locale, conceptId);
  if (message) records.push({ message, prior: history,
    answerTask: answerTask || answerTaskForMessage(cart, session, message, history, conceptId, locale) });
  const messages = records.filter(record => !shouldBlockGraphDelta(
    classifyStudentMove(record.message, locale).class, {}, record.message, locale,
  )).map(record => scopedLearnerEvidence(node, conceptId, record.message, record.prior, locale, record.answerTask, cart));
  return specs.map(spec => {
    const claims = spec.type === 'quantity_comparison'
      ? { type: 'quantity_claims', claims: [spec.left, spec.right] } : spec;
    return { spec, states: quantityClaimSequence(messages, claims, { node }),
      relationVerified: spec.type !== 'quantity_comparison'
        || quantityComparisonEvidence(messages.join('\n'), spec) };
  });
}

function ensurePendingConceptEvidence(session) {
  if (!session.pendingConceptEvidence || typeof session.pendingConceptEvidence !== 'object') {
    session.pendingConceptEvidence = {};
  }
  return session.pendingConceptEvidence;
}

function conceptHasMisconception(node, message, locale = DEFAULT_LOCALE) {
  const lowerMessage = String(message || '').toLowerCase();
  for (const [wrong, correction] of Object.entries(node?.misconceptions || {})) {
    if (misconceptionPhraseMatches(lowerMessage, wrong, correction, locale, node)) return true;
  }
  return false;
}

// Keep adopted-claim ownership aligned with the tutor guard without importing
// that guard back into the evaluator (the guard already depends on this module).
// Attribution and negation apply to each occurrence, so a correction of one
// claim cannot hide a later adoption, and an old quoted idea is not adopted.
function conceptHasAdoptedMisconception(node, message, locale = DEFAULT_LOCALE) {
  return Object.entries(node?.misconceptions || {}).some(([wrong, correction]) => (
    adoptedMisconceptionTrigger(message, wrong, correction, locale, node)
  ));
}

function conceptDependsOn(cart, conceptId, ancestorId, seen = new Set()) {
  if (conceptId === ancestorId) return true;
  if (seen.has(conceptId)) return false;
  seen.add(conceptId);
  const deps = cart.concepts?.[conceptId]?.depends_on || [];
  return deps.some(dep => conceptDependsOn(cart, dep, ancestorId, seen));
}

function evidenceKeywordsForConcept(node, locale = DEFAULT_LOCALE) {
  const localized = pickArray(node?.evidence_keywords, locale).value;
  const enList = pickArray(node?.evidence_keywords, 'en').value;
  return Array.from(new Set([...(localized || []), ...(enList || [])]));
}

function conceptHasNonShortcutEvidence(
  node,
  conceptId,
  message,
  locale = DEFAULT_LOCALE,
  cart = null,
  options = {},
) {
  message = learnerEvidenceText(node, message, [], locale, cart);
  if (cart && isAnswerConceptId(conceptId) && node?.requires_choice_letter !== true && studentMatchesFinalAnswer(cart, message, locale)) {
    return true;
  }

  if (!conceptHasEvidence(node, message, locale, {
    cart,
    conceptId,
    allowBareActiveNumeric: options.allowBareActiveNumeric === true,
  })) {
    return false;
  }

  const keywords = evidenceKeywordsForConcept(node, locale);
  const matchedKeywords = keywords.filter((kw) => keywordMatch(message, kw));
  if (!matchedKeywords.length) {
    return true;
  }

  return matchedKeywords.some((kw) => !isShortcutEvidenceKeyword(conceptId, kw, cart));
}

function lightConcept(session, id, sourceTurn = null) {
  if (session.conceptStates[id] === 'LIT') return false;
  session.conceptStates[id] = 'LIT';
  session.litCount++;
  delete ensurePendingConceptEvidence(session)[id];
  if (session.blockedIdleStreaks) session.blockedIdleStreaks[id] = 0;
  recordConceptLitInsight(session, id, { sourceTurn });
  return true;
}

function unlockEligibleConcepts(session, cart) {
  let anyChanged = false;
  let cascaded = true;
  while (cascaded) {
    cascaded = false;
    for (const [id, node] of Object.entries(cart.concepts)) {
      if (session.conceptStates[id] !== 'UNLIT') continue;
      const deps = Array.isArray(node.depends_on) ? node.depends_on : [];
      const allDepsMet = deps.every(d => session.conceptStates[d] === 'LIT');
      if (allDepsMet) {
        session.conceptStates[id] = 'BLOCKED';
        cascaded = true;
        anyChanged = true;
      }
    }
  }
  return anyChanged;
}

function applyPendingConceptEvidence(session, cart, graphDelta, sourceTurns = new Map()) {
  const pending = ensurePendingConceptEvidence(session);
  let anyLit = false;
  let progress = true;
  while (progress) {
    progress = false;
    if (unlockEligibleConcepts(session, cart)) progress = true;
    for (const id of cart.concept_order || Object.keys(cart.concepts)) {
      if (session.conceptStates[id] !== 'BLOCKED' || !pending[id]) continue;
      const from = session.conceptStates[id];
      if (lightConcept(session, id, sourceTurns.get(id) ?? null)) {
        anyLit = true;
        progress = true;
        graphDelta.push({ concept_id: id, from, to: 'LIT', source: 'pending_evidence' });
      }
    }
  }
  return anyLit;
}

/**
 * FC-05 opening-gate cascade.
 *
 * When a learner supplies concrete evidence for a concept downstream of the
 * cartridge's opening comprehension gate, that gate is orientation and must not
 * stay BLOCKED — otherwise correct work is never credited and the tutor keeps
 * asking the opening question (S3Q02 pilot lessons: 10 uncredited turns).
 *
 * The gate is resolved structurally via `openingConceptId()` (first entry in
 * `concept_order` with no `depends_on`). A previous implementation matched only
 * the literal name `understands_goal`, so the eight cartridges whose gate is a
 * comprehension gate under a different name could never cascade: s3q02/s3q12
 * `understands_strategy`, s3q06 `understands_proportional_sampling`, s3q13
 * `understands_weighted_average`, s3q15 `understands_situation`, s4q02
 * `understands_correlation_strength`, s4q03 `understands_perfect_square`,
 * s4q04 `understands_increasing`.
 *
 * BOUNDARY — two independent conditions, both required:
 *  1. The gate is a comprehension gate (`understands_*`). This deliberately
 *     EXCLUDES s4q18 `sets_up_jnp_sine_ratio`, which is a real mathematical
 *     setup step and must be earned by the learner, never inherited.
 *  2. The gate declares no validator or mathematical capability of its own.
 *
 * `evidence_keywords` is NOT part of the boundary: every shipped gate declares
 * them as an alternative route to light itself, and the original cascade always
 * co-existed with them. Treating keywords as "owns math" would silently disable
 * the cascade bank-wide, including the previously working `understands_goal`
 * path, and would wrongly credit genuine first steps such as the provenance
 * fixtures' `setup` concept.
 */
function isOrientationComprehensionGate(conceptId, node) {
  if (!node || !/^understands_/.test(String(conceptId))) return false;
  return !node.evidence_validations && !node.mathematical_capability;
}

function applyConcreteEvidenceToOpeningGoal(session, cart, graphDelta, sourceTurns = new Map()) {
  const pending = ensurePendingConceptEvidence(session);
  const openingId = openingConceptId(cart);
  if (!openingId) return false;
  if (!isOrientationComprehensionGate(openingId, cart.concepts?.[openingId])) return false;
  if (session.conceptStates[openingId] !== 'BLOCKED') return false;
  // This is an orientation gate, so any independently validated downstream
  // mathematical work establishes that the learner has selected and applied a
  // viable strategy. Some authored graphs express the first descendant through
  // `evidence_implications` rather than a direct `depends_on` edge.
  const hasChildEvidence = Object.keys(pending).some(childId => childId !== openingId);
  if (!hasChildEvidence) return false;
  const from = session.conceptStates[openingId];
  const candidates = [...new Set(Object.entries(pending)
    .filter(([childId, value]) => childId !== openingId && value === true && sourceTurns.has(childId))
    .map(([childId]) => sourceTurns.get(childId))
    .filter(turn => Number.isInteger(turn) && turn > 0))];
  const sourceTurn = candidates.length === 1 ? candidates[0] : null;
  if (!lightConcept(session, openingId, sourceTurn)) return false;
  graphDelta.push({ concept_id: openingId, from, to: 'LIT', source: 'opening_goal_cascade' });
  return true;
}

/**
 * Read-only proposal pass — never mutates session.
 */
export function proposeConceptDeltas(cart, session, message, locale = DEFAULT_LOCALE, flags = {}) {
  const proposals = [];
  if (!flags.allowSupportEvidence
    && (isExplanationRequest(message) || directClarificationTopic(cart, message, locale))) return proposals;
  const blockPositive = Boolean(flags.epistemicHold)
    || shouldBlockGraphDelta(flags.moveClass, flags, flags.message, flags.locale);
  const snapshot = { ...session.conceptStates };
  const skipDownstreamImplications = Boolean(flags.skipDownstreamImplications);
  const evidenceHistory = flags.evidenceHistory || session.history;
  const answerTask = flags.answerTask || answerTaskForMessage(
    cart, session, message, evidenceHistory, flags.activeStepId, locale,
  );
  const implicationParents = skipDownstreamImplications ? [] : (cart.evidence_implications || []).flatMap(entry => {
    const childId = entry.child || entry.childId;
    const child = cart.concepts?.[childId];
    if (!child) return [];
    const independent = scopedLearnerEvidence(child, childId, message, evidenceHistory, locale, answerTask, cart);
    return downstreamImplicationParentIds({ ...cart, evidence_implications: [entry] }, session, independent, locale);
  });

  for (const parentId of implicationParents) {
    if (snapshot[parentId] !== 'BLOCKED') continue;
    proposals.push({
      concept_id: parentId,
      from: snapshot[parentId],
      to: 'LIT',
      source: 'downstream_implication',
    });
  }

  for (const [id, node] of Object.entries(cart.concepts || {})) {
    if (snapshot[id] === 'LIT') continue;
    // A task projection may retain a considered option while omitting the
    // learner's final choice. Whole-turn adoption outranks that lossy view,
    // including when the evidence would only be stored for later use.
    if (isAnswerConceptId(id) && messageContradictsCartFinalOption(cart, message, locale)) continue;
    const independent = scopedLearnerEvidence(node, id, message, evidenceHistory, locale, answerTask, cart);
    if (!independent.trim()) continue;
    const openingId = openingConceptId(cart);
    const openingOrientationTurn = flags.activeStepId === openingId
      && isOrientationComprehensionGate(openingId, cart.concepts?.[openingId]);
    // `sourceSubtaskAttempt` may conservatively mark the opening prompt as
    // unverified. At an orientation gate that scope must not discard separately
    // validated concrete work from the same learner turn; provenance has already
    // removed supplied tutor assertions concept by concept.
    const evidenceCandidate = openingOrientationTurn
      ? learnerEvidenceText(node, message, evidenceHistory, locale, cart)
      : independent;
    const correctAnswerEvidence = isAnswerConceptId(id) && studentMatchesFinalAnswer(cart, evidenceCandidate, locale);
    const currentEvidence = conceptHasNonShortcutEvidence(node, id, evidenceCandidate, locale, cart, {
      allowBareActiveNumeric: id === flags.activeStepId,
    });
    const composedEvidence = !currentEvidence && !flags.skipQuantityComposition
      && scopedQuantityComponents(cart, session, id, message, locale, { history: evidenceHistory, answerTask })
        .some(({ states, relationVerified }) => relationVerified && states.length > 1 && states.every(state => state === 'verified'));
    const hasEvidence = currentEvidence || composedEvidence;
    const hasMisconception = conceptHasMisconception(node, message, locale);
    // Existing misconception entries can describe a valid-but-incomplete form,
    // so complete structural evidence still wins in that case. For a numeric
    // target, however, a separately valid value cannot cancel another adopted
    // wrong owner/result in the same message. The occurrence-aware check keeps
    // quoted, negated, and explicitly corrected prior ideas eligible.
    const adoptedMisconceptionBlocksEvidence = node?.misconception_policy?.adopted_blocks_evidence === true
      || Boolean(node?.numeric_validation);
    if (!correctAnswerEvidence && hasMisconception
      && (!hasEvidence || isBareMisconceptionClaim(node, message, locale)
        || (adoptedMisconceptionBlocksEvidence && conceptHasAdoptedMisconception(node, message, locale)))) continue;
    if (!hasEvidence) continue;

    if (snapshot[id] === 'BLOCKED') {
      proposals.push({
        concept_id: id,
        from: snapshot[id],
        to: 'LIT',
        source: composedEvidence ? 'quantity_components' : 'keyword',
        evidenceText: evidenceCandidate,
      });
    } else if (snapshot[id] === 'UNLIT') {
      proposals.push({
        concept_id: id,
        from: snapshot[id],
        to: 'PENDING',
        source: 'keyword_deferred',
        evidenceText: evidenceCandidate,
      });
    }
  }

  if (blockPositive) {
    return proposals.filter(p => p.to !== 'LIT');
  }
  return proposals;
}

export function resolveConflicts(proposals, { activeStepId, cart, message, locale = DEFAULT_LOCALE, judgments = null } = {}) {
  const resolved = [];
  const litIds = new Set();

  for (const proposal of proposals) {
    const id = proposal.concept_id;
    const node = cart.concepts?.[id];
    if (!node) continue;

    if (isAnswerConceptId(id) && messageContradictsCartFinalOption(cart, message, locale)) continue;

    const correctAnswerEvidence = isAnswerConceptId(id) && studentMatchesFinalAnswer(cart, message, locale);
    const proposalEvidence = proposal.evidenceText || message;
    const hasEvidence = conceptHasNonShortcutEvidence(node, id, proposalEvidence, locale, cart);
    const openingId = openingConceptId(cart);
    const activeIsOrientationGate = activeStepId === openingId
      && isOrientationComprehensionGate(activeStepId, cart.concepts?.[activeStepId]);
    // The opening orientation gate must not suppress independently demonstrated
    // concrete work in the same turn. This is the inverse of the existing
    // cascade: the concrete child may light immediately, then pending evidence
    // continues through the declared DAG. Real mathematical active steps retain
    // the one-active-step conflict boundary.
    // Typed declarations may compose in the same turn (dependency-ordered
    // reconciliation); a bare numeric_validation match on an unrelated future
    // concept is not typed work and keeps the boundary.
    const ownsVerifiedTypedWork = (hasEvidence || proposal.source === 'quantity_components')
      && evidenceValidationSpecs(node).some(spec => ['quantity_claims', 'quantity_comparison'].includes(spec.type));
    if (proposal.to === 'LIT' && activeStepId && id !== activeStepId
      && proposal.source !== 'downstream_implication' && !activeIsOrientationGate
      && !ownsVerifiedTypedWork) {
      continue;
    }
    if (proposal.to === 'LIT' && id === activeStepId && !correctAnswerEvidence && conceptHasMisconception(node, message, locale) && !hasEvidence) {
      continue;
    }

    if (proposal.to === 'LIT') {
      if (litIds.has(id)) continue;
      litIds.add(id);
      resolved.push(proposal);
      continue;
    }

    if (proposal.to === 'PENDING') {
      resolved.push(proposal);
    }
  }

  if (judgments) {
    for (const [id, judgment] of Object.entries(judgments)) {
      if (!judgment?.demonstrated || litIds.has(id)) continue;
      const node = cart.concepts?.[id];
      if (!node) continue;
      if (isAnswerConceptId(id) && messageContradictsCartFinalOption(cart, message, locale)) continue;
      const from = proposals.find(p => p.concept_id === id)?.from;
      if (!from || from === 'LIT') continue;
      const correctAnswerEvidence = isAnswerConceptId(id) && studentMatchesFinalAnswer(cart, message, locale);
      if (!correctAnswerEvidence && conceptHasMisconception(node, message, locale)) continue;
      const requiresEvidence = node?.llm_judge_requires_evidence === true || id === 'cancels_common_factors';
      if (requiresEvidence && !conceptHasNonShortcutEvidence(node, id, message, locale, cart)) continue;
      litIds.add(id);
      resolved.push({ concept_id: id, from, to: 'LIT', source: 'llm_judge' });
    }
  }

  return resolved;
}

/**
 * Apply resolved proposals and return graph_delta audit trail.
 */
export function applyConceptDeltas(session, cart, proposals, locale = DEFAULT_LOCALE) {
  const graphDelta = [];
  let anyChanged = false;
  const pending = ensurePendingConceptEvidence(session);
  const sourceTurns = new Map();

  for (const proposal of proposals) {
    const { concept_id: id, from, to, source, source_turn: sourceTurn } = proposal;
    if (session.conceptStates[id] !== from) continue;

    if (to === 'PENDING' && session.conceptStates[id] === 'UNLIT') {
      pending[id] = true;
      if (Number.isInteger(sourceTurn) && sourceTurn > 0) sourceTurns.set(id, sourceTurn);
      anyChanged = true;
      graphDelta.push({ concept_id: id, from, to: 'PENDING', source });
      continue;
    }

    if (to === 'LIT' && session.conceptStates[id] === 'BLOCKED') {
      if (lightConcept(session, id, sourceTurn)) {
        anyChanged = true;
        graphDelta.push({ concept_id: id, from, to: 'LIT', source });
      }
    } else if (to === 'LIT' && session.conceptStates[id] === 'UNLIT') {
      pending[id] = true;
      anyChanged = true;
      graphDelta.push({ concept_id: id, from, to: 'PENDING', source });
    }
  }

  if (applyConcreteEvidenceToOpeningGoal(session, cart, graphDelta, sourceTurns)) anyChanged = true;
  if (applyPendingConceptEvidence(session, cart, graphDelta, sourceTurns)) anyChanged = true;

  return { anyChanged, graphDelta };
}

function collectHistoryUserMessages(session, cart, locale, activeStepId) {
  const messages = [];
  const prior = [];
  for (const entry of session?.history || []) {
    if (entry?.role === 'user') {
      const submission = cart?.problem_contract ? explicitCompletedCalculation(entry) : null;
      const content = cart?.problem_contract
        ? String(submission?.value || '').trim()
        : String(entry.content || '').trim();
      const lastTutor = prior.filter(item => item.role === 'assistant').at(-1);
      const recoveredTask = answerTaskForMessage(cart, session, content, prior, activeStepId, locale, entry.answerTask);
      // Legacy history lacks the original task owner. A matching number must
      // not acquire a new meaning just because today's active concept changed.
      const unownedScalar = !lastTutor?.teachingTask
        && (recoveredTask || /^\s*[+-]?\d+(?:[.,]\d+)?[.!?]?\s*$/.test(content));
      if (content && !isExplanationRequest(content)) messages.push({
        message: content,
        prior: cart?.problem_contract
          ? prior.map(item => {
            if (item?.role !== 'user') return item;
            const { completed_calculation: _submission, ...safeEntry } = item;
            return { ...safeEntry, content: explicitCompletedCalculation(item)?.value || '' };
          })
          : [...prior],
        sourceTurn: Number.isInteger(entry.turn) && entry.turn > 0 && entry.turn <= Number(session.analytics?.turns || 0) ? entry.turn : null,
        answerTask: entry.answerTask?.quantityClaim || entry.answerTask?.quantityAnswers || entry.answerTask?.sourceWitness ? recoveredTask : entry.answerTask || (unownedScalar
          ? { conceptId: null, level: 'unverified', scope: 'unknown', independentMessage: recoveredTask?.independentMessage || '' } : recoveredTask),
      });
    }
    prior.push(entry);
  }
  return messages;
}

function applyHistoryImplicationCascade(cart, session, historyMessages, locale, graphDelta) {
  let anyChanged = false;
  let progress = true;
  while (progress) {
    progress = false;
    if (unlockEligibleConcepts(session, cart)) progress = true;

    const parentOrigins = (cart.evidence_implications || []).flatMap(entry => {
      const childId = entry.child || entry.childId;
      const child = cart.concepts?.[childId];
      if (!child) return [];
      const independentMessages = historyMessages.map(({ message, prior, answerTask }) => (
        scopedLearnerEvidence(child, childId, message, prior, locale, answerTask, cart)
      ));
      const parents = cascadeDownstreamImplicationsFromHistory(
        { ...cart, evidence_implications: [entry] }, session, independentMessages, locale,
      );
      return parents.map(parentId => {
        const evidenceOrigins = independentMessages.flatMap((message, index) => conceptHasEvidence(child, message, locale)
          ? [historyMessages[index]?.sourceTurn ?? null] : []);
        const sourceTurns = new Set(evidenceOrigins.filter(turn => Number.isInteger(turn) && turn > 0));
        const hasUnknownOrigin = evidenceOrigins.some(turn => !Number.isInteger(turn) || turn < 1);
        return { parentId, sourceTurn: evidenceOrigins.length > 0 && !hasUnknownOrigin && sourceTurns.size === 1
          ? [...sourceTurns][0] : null };
      });
    });
    for (const { parentId, sourceTurn } of parentOrigins) {
      if (session.conceptStates[parentId] !== 'BLOCKED') continue;
      const from = session.conceptStates[parentId];
      if (lightConcept(session, parentId, sourceTurn)) {
        anyChanged = true;
        progress = true;
        graphDelta.push({
          concept_id: parentId,
          from,
          to: 'LIT',
          source: 'downstream_implication',
        });
      }
    }

    if (applyPendingConceptEvidence(session, cart, graphDelta)) {
      anyChanged = true;
      progress = true;
    }
  }
  return anyChanged;
}

/**
 * Re-scan prior user turns so idle/stuck paths do not regress past completed work.
 */
export function reconcileHistoryEvidence(cart, session, locale = DEFAULT_LOCALE, options = {}) {
  const graphDelta = [];
  let anyChanged = false;
  const { activeStepId = null, judgments = null } = options;
  const historyMessages = collectHistoryUserMessages(session, cart, locale, activeStepId)
    .filter(({ message }) => !directClarificationTopic(cart, message, locale));

  for (const { message: historyMessage, prior, answerTask, sourceTurn } of historyMessages) {
    const [activeId] = activeStepId
      ? [activeStepId]
      : [Object.entries(session.conceptStates || {}).find(([, s]) => s === 'BLOCKED')?.[0]];
    const proposals = proposeConceptDeltas(cart, session, historyMessage, locale, {
      moveClass: 'productive',
      message: historyMessage,
      locale,
      skipDownstreamImplications: true,
      skipQuantityComposition: true,
      activeStepId: activeId,
      evidenceHistory: prior,
      answerTask,
    });
    const resolved = resolveConflicts(proposals, {
      activeStepId: activeId,
      cart,
      message: historyMessage,
      locale,
      judgments,
    });
    const sourceBound = sourceTurn === null ? resolved : resolved.map(proposal => proposal.source === 'quantity_components' ? proposal : ({ ...proposal, source_turn: sourceTurn }));
    const result = applyConceptDeltas(session, cart, sourceBound, locale);
    anyChanged = anyChanged || result.anyChanged;
    graphDelta.push(...(result.graphDelta || []));
  }

  // Compose only after the chronological scan: an earlier partial prefix must
  // not become mastery before a later independently stated conflict is seen.
  // Reuse the same task/copy-scoped projection as current-turn advancement.
  const componentId = activeStepId
    || Object.entries(session.conceptStates || {}).find(([, state]) => state === 'BLOCKED')?.[0];
  if (componentId && session.conceptStates[componentId] === 'BLOCKED'
    && scopedQuantityComponents(cart, session, componentId, '', locale, {
      history: cart?.problem_contract
        ? (session.history || []).map(entry => {
          if (entry?.role !== 'user') return entry;
          const { completed_calculation: _submission, ...safeEntry } = entry;
          return { ...safeEntry, content: explicitCompletedCalculation(entry)?.value || '' };
        })
        : session.history,
    })
      .some(({ states }) => states.length > 1 && states.every(state => state === 'verified'))) {
    const resolved = resolveConflicts([{
      concept_id: componentId, from: 'BLOCKED', to: 'LIT', source: 'quantity_components',
    }], { activeStepId: componentId, cart, message: '', locale, judgments });
    const result = applyConceptDeltas(session, cart, resolved, locale);
    anyChanged = anyChanged || result.anyChanged;
    graphDelta.push(...(result.graphDelta || []));
  }

  if (applyHistoryImplicationCascade(cart, session, historyMessages, locale, graphDelta)) {
    anyChanged = true;
  }

  return { anyChanged, graphDelta };
}

/**
 * Single advancement entry — replaces scattered advanceConcepts calls on orchestrator path.
 */
export function applyOrchestratorAdvancement({
  cart,
  session,
  message,
  completedCalculation = null,
  mathAssessment = null,
  learnerAction = null,
  locale = DEFAULT_LOCALE,
  studentMove = { class: 'productive' },
  flags = {},
  activeStepId = null,
  judgments = null,
  questionTurnDisposition = null,
  turnRequestId = null,
} = {}) {
  const orchFlags = flags;
  const workMessage = cart?.problem_contract ? String(completedCalculation || '') : message;
  const workHistory = cart?.problem_contract
    ? (session.history || []).map(entry => {
      if (entry?.role !== 'user') return entry;
      const { completed_calculation: _submission, ...safeEntry } = entry;
      return { ...safeEntry, content: explicitCompletedCalculation(entry)?.value || '' };
    })
    : session.history;
  const effectiveStudentMove = cart?.problem_contract && learnerAction === 'work' && workMessage.trim()
    ? { ...studentMove, class: 'productive' } : studentMove;
  const currentSourceTurn = nextSessionTurn(session);
  const relevantAttempt = findRelevantStepAttempt(cart, session, workMessage, locale, activeStepId);
  const unrelatedAttemptAfterActiveStep = relevantAttempt?.conceptId !== activeStepId
    && relevantAttempt?.attempt?.kind === 'numeric_mismatch'
    && !requiredNumericContextMatches(relevantAttempt.node, workMessage)
    && Boolean(activeStepId && conceptHasEvidence(cart?.concepts?.[activeStepId], workMessage, locale, {
      cart, conceptId: activeStepId,
    }));
  if (relevantAttempt?.attempt?.level === 'misconception'
    && !unrelatedAttemptAfterActiveStep) {
    markLegacyLearnerQuestionPending(session, true, questionTurnDisposition,
      { turn: currentSourceTurn, requestId: turnRequestId, message });
  }
  const solutionCompletion = assessSolutionCompletion(cart, session, message, locale, { completedCalculation: cart?.problem_contract ? completedCalculation : null });
  const solutionRoute = solutionCompletion ? null
    : solutionRouteTeachingContext(cart, session, workMessage, locale, mathAssessment);
  // A declared complete route is independent of concept mastery, not a reason
  // to skip concept assessment. Continue through the normal source-owned
  // evidence validators so correct intermediate work can be reported even
  // when the same turn also completes a valid solution route. The active-step
  // and provenance guards below still prevent a route's final value from
  // granting an unrelated method concept.
  const routeOwnsCurrentWork = solutionRoute?.requirements?.some(requirement => requirement.status === 'verified');
  const routeMetadata = solutionCompletion ? { solutionCompletion } : (routeOwnsCurrentWork ? {
    solutionRouteId: solutionRoute.route_id,
    solutionRouteNextRequiredForm: solutionRoute.next_required_form,
  } : {});
  const answerTask = answerTaskForMessage(cart, session, workMessage, workHistory, activeStepId, locale);

  if (orchFlags.epistemicHold) {
    const stepId = activeStepId
      || Object.entries(session.conceptStates || {}).find(([, s]) => s === 'BLOCKED')?.[0];
    const node = stepId ? cart.concepts?.[stepId] : null;
    const productivePick = effectiveStudentMove.class === 'productive' || effectiveStudentMove.class === 'answer_pick';
    const independent = node
      ? scopedLearnerEvidence(node, stepId, workMessage, workHistory, locale, answerTask, cart) : '';
    if (productivePick && stepId && node && conceptHasNonShortcutEvidence(node, stepId, independent, locale, cart)) {
      orchFlags.epistemicHold = false;
    } else {
      return { anyChanged: false, graphDelta: [] };
    }
  }

  const historyResult = reconcileHistoryEvidence(cart, session, locale, { activeStepId, judgments });
  const directTopic = directClarificationTopic(cart, message, locale);
  const explanationRequest = isExplanationRequest(message);
  const supportRequest = explanationRequest || directTopic;
  let supportEvidenceOverrides = false;
  if (supportRequest) {
    const hasAffirmativeClause = assertionClauses(message, { preserveConjunctionSubjects: true })
      .some(clause => !isExplanationRequest(clause));
    // A leading definition/explanation request merely mentions any expression
    // embedded in it. A mixed turn must contain a separate affirmative clause
    // before it can preserve demonstrated work while asking for help.
    if (explanationRequest && !hasAffirmativeClause && !workMessage.trim()) return historyResult;
    const supportStepId = activeStepId
      || Object.entries(session.conceptStates || {}).find(([, state]) => state === 'BLOCKED')?.[0];
    const supportNode = supportStepId ? cart.concepts?.[supportStepId] : null;
    const supportEvidence = supportNode
      ? scopedLearnerEvidence(supportNode, supportStepId, workMessage, workHistory, locale, answerTaskForMessage(
        cart, session, workMessage, workHistory, supportStepId, locale,
      ), cart) : '';
    const routedEvidenceNode = relevantAttempt?.node;
    const validatedWorkBesideQuestion = Boolean(
      relevantAttempt
      && relevantAttempt.conceptId !== supportStepId
      && relevantAttempt.attempt?.level === 'complete'
      && routedEvidenceNode
      && (evidenceValidationSpecs(routedEvidenceNode).length > 0 || routedEvidenceNode.numeric_validation),
    );
    // Asking for help still controls the teaching response, but it must not erase
    // independently demonstrated work in that same turn. The last asked graph
    // step is not the only possible evidence owner: a mixed turn may contain a
    // complete, source-validated derivation for another concept before asking a
    // question about its method. Preserve that work, but never let a keyword-only
    // match or a bare question override this gate.
    supportEvidenceOverrides = Boolean((supportNode && conceptHasNonShortcutEvidence(
      supportNode, supportStepId, supportEvidence, locale, cart,
      { allowBareActiveNumeric: true },
    )) || validatedWorkBesideQuestion);
    if (!supportEvidenceOverrides) return historyResult;
  }

  let evidenceOverridesBlockedMove = supportEvidenceOverrides;
  if (shouldBlockGraphDelta(effectiveStudentMove.class, orchFlags, workMessage, locale)) {
    if (['quit', 'injection', 'epistemic_challenge'].includes(effectiveStudentMove.class)) {
      return historyResult;
    }
    const [activeId] = activeStepId
      ? [activeStepId]
      : [Object.entries(session.conceptStates || {}).find(([, s]) => s === 'BLOCKED')?.[0]];
    const node = activeId ? cart.concepts?.[activeId] : null;
    const hasActiveEvidence = activeId && node
      ? conceptHasEvidence(node, scopedLearnerEvidence(node, activeId, workMessage, workHistory, locale, answerTask, cart), locale, { cart, conceptId: activeId })
      : false;
    if (!hasActiveEvidence) return historyResult;
    evidenceOverridesBlockedMove = true;
  }

  const moveFlags = {
    ...orchFlags,
    moveClass: evidenceOverridesBlockedMove ? 'productive' : effectiveStudentMove.class,
    allowSupportEvidence: supportEvidenceOverrides,
    message: workMessage,
    locale,
    activeStepId,
    answerTask,
  };
  const proposals = proposeConceptDeltas(cart, session, workMessage, locale, { ...moveFlags, evidenceHistory: workHistory });
  // A source-validated wrong result owns the turn. Preserve any other valid
  // evidence, but never light the concept whose result was contradicted.
  const misconceptionId = relevantAttempt?.conceptId;
  const misconceptionNode = misconceptionId ? cart.concepts?.[misconceptionId] : null;
  const independentlyValidTransformation = relevantAttempt?.attempt?.kind === 'factor_product_mismatch'
    && evidenceValidationSpecs(misconceptionNode).some(spec => spec.type === 'expression_equivalence')
    && conceptHasNonShortcutEvidence(misconceptionNode, misconceptionId,
      scopedLearnerEvidence(misconceptionNode, misconceptionId, workMessage, workHistory, locale, answerTask, cart),
      locale, cart);
  const correctedFinalChoice = isAnswerConceptId(misconceptionId)
    && studentMatchesFinalAnswer(cart, message, locale)
    && !messageContradictsCartFinalOption(cart, message, locale)
    && !session.history?.some(entry => entry?.role === 'assistant'
      && studentMatchesFinalAnswer(cart, entry.content, locale));
  if (relevantAttempt?.attempt?.level === 'misconception' && misconceptionId
    && !independentlyValidTransformation && !correctedFinalChoice) {
    for (let index = proposals.length - 1; index >= 0; index -= 1) {
      if (proposals[index].concept_id === relevantAttempt.conceptId) proposals.splice(index, 1);
    }
  }
  // A correct final result can also prove the immediately active final-work step,
  // but only when that step's own evidence contract validates the learner's
  // independent result. This closes the saved S3Q02 loop without allowing a bare
  // option letter to skip the polynomial collection.
  const answerReconciliation = reconcileAnswerStepEvidence({ cart, message, session, locale });
  if (answerReconciliation.kind === 'confirm'
    && answerReconciliation.prerequisiteId === activeStepId
    && session.conceptStates?.[activeStepId] === 'BLOCKED') {
    const prerequisite = cart.concepts?.[activeStepId];
    const independent = prerequisite
      ? scopedLearnerEvidence(prerequisite, activeStepId, workMessage, workHistory, locale, answerTask, cart)
      : '';
    if (prerequisite && conceptHasNonShortcutEvidence(
      prerequisite, activeStepId, independent, locale, cart, { allowBareActiveNumeric: true },
    )) {
      if (!proposals.some(proposal => proposal.concept_id === activeStepId && proposal.to === 'LIT')) {
        proposals.push({ concept_id: activeStepId, from: 'BLOCKED', to: 'LIT', source: 'answer_reconciliation' });
      }
      if (answerReconciliation.answerId
        && !proposals.some(proposal => proposal.concept_id === answerReconciliation.answerId)) {
        proposals.push({
          concept_id: answerReconciliation.answerId,
          from: session.conceptStates[answerReconciliation.answerId],
          to: session.conceptStates[answerReconciliation.answerId] === 'BLOCKED' ? 'LIT' : 'PENDING',
          source: 'answer_reconciliation',
        });
      }
    }
  }
  const [activeId] = activeStepId
    ? [activeStepId]
    : [Object.entries(session.conceptStates || {}).find(([, s]) => s === 'BLOCKED')?.[0]];
  const resolved = resolveConflicts(proposals, {
    activeStepId: activeId,
    cart,
    message,
    locale,
    judgments,
  });

  if (process.env.MAESTRO_EVAL_SHADOW === 'on') {
    console.debug('[MAESTRO_EVAL_SHADOW] propose', proposals.length, 'resolved', resolved.length);
  }

  const currentBound = resolved.map(proposal => proposal.source === 'quantity_components' ? proposal : ({ ...proposal, source_turn: currentSourceTurn }));
  const currentResult = applyConceptDeltas(session, cart, currentBound, locale);
  return {
    anyChanged: historyResult.anyChanged || currentResult.anyChanged,
    graphDelta: [...historyResult.graphDelta, ...currentResult.graphDelta],
    ...routeMetadata,
  };
}
