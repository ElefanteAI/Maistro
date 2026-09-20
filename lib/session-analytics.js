import { acceptedSolutionCompletion, snapshotSolutionCompletion } from './solution-completion.js';
import { pick, pickArray } from './i18n.js';
import {
  computeConceptsPerTurn,
  computeTutorQuestionRatio,
  idleRatioStatus,
  isDesyncReply,
  maxIdleStreakStatus,
  tutorReplyHasQuestion,
} from './session-metrics.js';

export function createSessionAnalytics() {
  return {
    startedAt: new Date().toISOString(),
    turns: 0,
    productiveTurns: 0,
    idleTurns: 0,
    currentIdleStreak: 0,
    maxIdleStreak: 0,
    lastConceptDelta: 0,
    lastMode: null,
    modeCounts: {},
    completionTurn: null,
    misconceptions: 0,
    tutorUncertainty: 0,
    tutorUncertaintyStreak: 0,
    scaffolds: 0,
    scaffoldMaxTier: 0,
    engagementTriggers: 0,
    desyncEvents: 0,
    leakageRedactions: 0,
    tutorQuestions: 0,
    tutorTurns: 0,
    conceptsAdvancedTotal: 0,
    usageTotals: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 },
    lastTurnFlags: { desync: false, scaffold_level: null },
    pendingTurnFlags: { scaffold_level: null },
    events: [],
  };
}

export function ensureSessionAnalytics(session) {
  if (!session.analytics || typeof session.analytics !== 'object') {
    session.analytics = createSessionAnalytics();
  }
  const a = session.analytics;
  if (!a.modeCounts || typeof a.modeCounts !== 'object') a.modeCounts = {};
  if (!Array.isArray(a.events)) a.events = [];
  if (!a.usageTotals || typeof a.usageTotals !== 'object') {
    a.usageTotals = { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 };
  }
  if (!a.lastTurnFlags || typeof a.lastTurnFlags !== 'object') {
    a.lastTurnFlags = { desync: false, scaffold_level: null };
  }
  if (!a.pendingTurnFlags || typeof a.pendingTurnFlags !== 'object') {
    a.pendingTurnFlags = { scaffold_level: null };
  }
  return a;
}

export function appendInsightEvent(session, event) {
  const a = ensureSessionAnalytics(session);
  const turn = event.turn ?? (a.turns || 0);
  const { turn: _ignored, ...payload } = event;
  a.events.push({ turn, ...payload });
  if (a.events.length > 120) a.events = a.events.slice(-120);
}

export function nextSessionTurn(session) {
  return (ensureSessionAnalytics(session).turns || 0) + 1;
}

export function recordConceptLitInsight(session, conceptId) {
  appendInsightEvent(session, {
    turn: nextSessionTurn(session),
    type: 'concept_lit',
    concept_id: conceptId,
  });
}

export function recordMisconceptionInsight(session, { conceptId, misconceptionKey }) {
  const a = ensureSessionAnalytics(session);
  a.misconceptions++;
  appendInsightEvent(session, {
    turn: nextSessionTurn(session),
    type: 'misconception',
    concept_id: conceptId || null,
    misconception_key: misconceptionKey || null,
  });
}

export function recordScaffoldInsight(session, conceptId, level) {
  const a = ensureSessionAnalytics(session);
  const tier = Math.max(1, Math.min(3, Number(level) || 1));
  a.scaffolds++;
  a.scaffoldMaxTier = Math.max(a.scaffoldMaxTier || 0, tier);
  a.pendingTurnFlags.scaffold_level = tier;
  appendInsightEvent(session, {
    turn: nextSessionTurn(session),
    type: 'scaffold',
    concept_id: conceptId || null,
    scaffold_level: tier,
  });
}

export function recordEngagementInsight(session) {
  const a = ensureSessionAnalytics(session);
  a.engagementTriggers++;
  appendInsightEvent(session, { turn: nextSessionTurn(session), type: 'engagement' });
}

/**
 * Expose only the source-owned numeric outcomes of an already accepted route.
 * This is deliberately not a method-mastery projection: graph states remain
 * literal, and a numeric validator is never shown without its revalidated
 * learner-owned route receipt.
 */
function verifiedSolutionResults(session, cart, locale) {
  const receipt = acceptedSolutionCompletion(cart, session);
  if (!receipt) return { accepted: false, completion: null, results: [] };
  const route = (cart?.solution_routes || []).find(item => item.id === receipt.route_id);
  const requirements = route?.evidence_requirements;
  if (!Array.isArray(requirements) || !requirements.length) {
    return { accepted: false, completion: null, results: [] };
  }
  const requirementTypes = [...new Set(requirements.map(item => item?.type))];
  const evidenceType = requirementTypes.length === 1 && requirementTypes[0] === 'concept_numeric_result'
    ? 'numeric_results'
    : (requirementTypes.length === 1 && requirementTypes[0] === 'expression_equivalence'
      ? 'algebraic_equivalence'
      : 'declared_route');
  const completion = {
    status: 'verified',
    route_id: receipt.route_id,
    route_label: pick(route?.label, locale).value || pick(route?.label, 'en').value || receipt.route_id,
    evidence_type: evidenceType,
    requirement_count: requirements.length,
  };
  if (evidenceType !== 'numeric_results') {
    return { accepted: true, completion, results: [] };
  }
  const seen = new Set();
  const results = requirements.flatMap(requirement => {
    const conceptId = requirement.concept_id;
    const validation = cart?.concepts?.[conceptId]?.numeric_validation;
    const quantityLabel = pickArray(validation?.required_keywords, locale).value?.[0];
    if (seen.has(conceptId) || !Number.isFinite(Number(validation?.expected)) || !quantityLabel) return [];
    seen.add(conceptId);
    return [{ concept_id: conceptId, quantity_label: quantityLabel }];
  });
  return results.length === requirements.length
    ? { accepted: true, completion, results }
    : { accepted: false, completion: null, results: [] };
}

/** Describe recorded evidence, not inferred ability or learning causality.
 * Existing content-free events retain their turn/concept identity on resume. */
export function buildTutorDebrief(session, cart, locale = 'en') {
  const events = ensureSessionAnalytics(session).events || [];
  const concepts = cart?.concepts || {};
  const label = id => pick(concepts[id]?.description, locale).value || id;
  // These source IDs are event outcomes, not question-specific teaching rules.
  // An unavailable explanation must never become evidence of supplied help.
  const unavailable = events.filter(event => event.type === 'teaching_support'
    && ['completion.open_concern.unresolved', 'recovery.support_exhausted'].includes(event.source_id));
  const difficulties = events.filter(event => event.type === 'misconception' && concepts[event.concept_id]);
  const difficultyIds = [...new Set(difficulties.map(event => event.concept_id))];
  const supports = events.filter(event => !unavailable.includes(event) && ((event.type === 'scaffold'
    && event.concept_id && concepts[event.concept_id])
    || (event.type === 'teaching_support' && event.source_id)));
  const supportLabel = event => {
    if (concepts[event.concept_id]) return label(event.concept_id);
    const routeId = /^solution_routes\.([a-z0-9_]+)\./.exec(event.source_id || '')?.[1];
    const route = cart.solution_routes?.find(item => item.id === routeId);
    return pick(route?.label, locale).value || (locale === 'fr' ? 'Explication fournie' : 'Explanation supplied');
  };
  const demonstrated = Object.entries(session.conceptStates || {})
    .filter(([id, state]) => state === 'LIT' && concepts[id])
    .map(([id]) => {
      const proof = events.find(event => event.type === 'concept_lit' && event.concept_id === id);
      const priorSupport = proof ? supports.filter(event => event.type !== 'misconception'
        && event.concept_id === id && event.turn < proof.turn) : [];
      return { concept_id: id, description: label(id), turn: proof?.turn ?? null,
        support_status: priorSupport.length ? 'evidence_after_logged_support' : 'independence_unassessed' };
    });
  const support = supports.map(event => {
    const subsequent = demonstrated.find(item => item.concept_id === event.concept_id
      && item.turn !== null && item.turn > event.turn);
    return { concept_id: event.concept_id, description: supportLabel(event), source_id: event.source_id || null,
      turn: event.turn, type: event.type, scaffold_level: event.scaffold_level ?? null,
      subsequent_evidence_turn: subsequent?.turn ?? null };
  });
  const supportedIds = [...new Set(support.map(item => item.concept_id).filter(id => concepts[id]))];
  const solutionResults = verifiedSolutionResults(session, cart, locale);
  const unassessed = Object.entries(session.conceptStates || {})
    .filter(([id, state]) => state !== 'LIT' && concepts[id] && !supportedIds.includes(id) && !difficultyIds.includes(id))
    .map(([id]) => ({ concept_id: id, description: label(id) }));
  // A complete accepted route records a solution, but does not make
  // untouched authored methods learner weaknesses. Only logged support has a
  // grounded follow-up in that case.
  //
  // Support that arrives at or after the learner's own evidence does not cast
  // doubt on that evidence. Re-testing a skill the learner already demonstrated
  // unaided would report help that never preceded the work, so a post-support
  // independence check is grounded only when the support came first, or when the
  // concept still has no evidence at all. `support_status` already draws this
  // distinction; follow-up must agree with it rather than flag every touched id.
  const needsIndependenceCheck = id => {
    const shown = demonstrated.find(item => item.concept_id === id);
    if (!shown) return true;
    return shown.support_status === 'evidence_after_logged_support';
  };
  const groundedSupportedIds = [...new Set([...supportedIds.filter(needsIndependenceCheck),
    ...difficultyIds.filter(id => session.conceptStates?.[id] !== 'LIT')])];
  const followUpIds = groundedSupportedIds.length
    ? groundedSupportedIds
    : (solutionResults.accepted ? [] : unassessed.slice(0, 2).map(item => item.concept_id));
  const unresolvedSupport = [
    ...[...new Set([...supportedIds, ...difficultyIds])].filter(id => session.conceptStates?.[id] !== 'LIT')
      .map(id => ({ concept_id: id, description: label(id) })),
    ...unavailable.map(event => ({
      concept_id: event.concept_id || null,
      description: event.source_id === 'completion.open_concern.unresolved'
        ? (locale === 'fr' ? 'Question de l’élève non résolue à la fin' : 'Learner question unresolved at completion')
        : (locale === 'fr' ? 'MAESTRO ne disposait plus d’aide vérifiée' : 'MAESTRO had no further verified help')
          + (concepts[event.concept_id] ? `: ${label(event.concept_id)}` : ''),
      source_id: event.source_id,
      turn: event.turn ?? null,
      reason: 'tutor_support_unavailable',
    })),
  ];
  return {
    demonstrated,
    solution_completion: solutionResults.completion,
    verified_solution_results: solutionResults.results,
    support,
    unassessed,
    unresolved_support: unresolvedSupport,
    follow_up: followUpIds.map(id => ({ concept_id: id, description: label(id),
      reason: supportedIds.includes(id) ? 'check_independent_application_after_support'
        : (difficultyIds.includes(id) ? 'observed_difficulty_needs_check' : 'not_assessed_in_this_lesson') })),
    interpretation_uncertainty_count: ensureSessionAnalytics(session).tutorUncertainty || 0,
    coverage: 'recorded_events_only_not_causal_or_exhaustive',
  };
}

export function buildSessionAnalytics(session, {
  cart = null,
  locale = 'en',
  activeConcept = { id: null, description: null },
  litCount = 0,
  pendingEvidenceCount = 0,
  totalConcepts = 0,
} = {}) {
  const a = ensureSessionAnalytics(session);
  const total = Number(totalConcepts) || 0;
  const lit = Number(litCount) || 0;
  const turns = a.turns || 0;
  const idle = a.idleTurns || 0;
  const route = cart ? acceptedSolutionCompletion(cart, session) : null;

  return {
    ...(cart?.concepts ? { tutor_debrief: buildTutorDebrief(session, cart, locale) } : {}),
    ...(route ? { solution: {
      completed: true,
      route_id: route.route_id,
      completion_turn: a.completionTurn,
      unassessed_concepts: Object.keys(session.conceptStates || {}).filter(id => session.conceptStates[id] !== 'LIT'),
    } } : {}),
    started_at: a.startedAt,
    elapsed_seconds: Math.max(0, Math.round((Date.now() - Date.parse(a.startedAt)) / 1000)),
    mastery: {
      evidence_scope: 'recorded_progress_not_verified_conceptual_understanding',
      lit,
      total,
      percent: total ? Math.round((lit / total) * 100) : 0,
      completed: total > 0 && lit >= total,
      completion_turn: route && lit < total ? null : a.completionTurn,
      active_concept_id: route ? null : activeConcept.id || null,
      active_concept_description: route ? null : activeConcept.description || null,
      pending_evidence_count: route ? 0 : Number(pendingEvidenceCount) || 0,
      last_concept_delta: a.lastConceptDelta || 0,
    },
    turns: {
      student: turns,
      productive: a.productiveTurns || 0,
      idle,
      idle_ratio: turns ? Number((idle / turns).toFixed(3)) : 0,
      current_idle_streak: a.currentIdleStreak || 0,
      max_idle_streak: a.maxIdleStreak || 0,
      turns_per_lit_concept: lit ? Number((turns / lit).toFixed(2)) : null,
    },
    modes: {
      current: a.lastMode,
      counts: { ...a.modeCounts },
    },
    interventions: {
      misconceptions: a.misconceptions || 0,
      tutor_uncertainty: a.tutorUncertainty || 0,
      tutor_uncertainty_streak: a.tutorUncertaintyStreak || 0,
      scaffolds: a.scaffolds || 0,
      scaffold_max_tier: a.scaffoldMaxTier || 0,
      engagement_triggers: a.engagementTriggers || 0,
    },
    quality: {
      concepts_per_turn: computeConceptsPerTurn(lit, turns),
      tutor_question_ratio: computeTutorQuestionRatio(a.tutorQuestions, a.tutorTurns),
      desync_events: a.desyncEvents || 0,
      leakage_redactions: a.leakageRedactions || 0,
      idle_ratio_status: idleRatioStatus(turns ? idle / turns : 0),
      max_idle_streak_status: maxIdleStreakStatus(a.maxIdleStreak || 0),
    },
    usage_totals: { ...a.usageTotals },
    last_turn_flags: { ...a.lastTurnFlags },
  };
}

function sanitizeInsightEvent(event = {}) {
  const allowed = [
    'turn',
    'type',
    'concept_id',
    'mode',
    'delta',
    'scaffold_level',
    'misconception_key',
    'source_id',
  ];
  const safe = {};
  for (const key of allowed) {
    if (event[key] !== undefined) safe[key] = event[key];
  }
  return safe;
}

function summarizeConceptStates(conceptStates = {}) {
  const counts = { LIT: 0, BLOCKED: 0, UNLIT: 0 };
  for (const state of Object.values(conceptStates || {})) {
    if (counts[state] == null) counts[state] = 0;
    counts[state]++;
  }
  return counts;
}

export function buildSessionInsightSnapshot(session, {
  sessionId,
  cartridgeId,
  cart = null,
  completionCart = null,
  locale = 'en',
  studentId = null,
  studentLabel = null,
  source = 'session_export',
  version = null,
  timestamp = new Date().toISOString(),
  activeConcept = { id: null, description: null },
  pendingEvidenceCount = 0,
  totalConcepts = null,
} = {}) {
  const conceptStates = { ...(session?.conceptStates || {}) };
  const total = totalConcepts ?? session?.totalConcepts ?? Object.keys(conceptStates).length;
  const lit = Number(session?.litCount) || 0;
  const analytics = buildSessionAnalytics(session, {
    cart: completionCart || cart,
    locale,
    activeConcept,
    litCount: lit,
    pendingEvidenceCount,
    totalConcepts: total,
  });
  const completed = analytics.mastery.completed === true;
  const solutionCompletion = acceptedSolutionCompletion(completionCart || cart, session);

  return {
    schema: 'maestro-session-insight-v1',
    session_id: sessionId,
    cartridge_id: cartridgeId,
    student_id: studentId || null,
    student_label: studentLabel || null,
    source,
    exported_at: timestamp,
    completed_at: completed || solutionCompletion ? timestamp : null,
    session_complete: completed || Boolean(solutionCompletion),
    ...(solutionCompletion ? { solution_completion: snapshotSolutionCompletion(completionCart || cart, session) } : {}),
    meta: {
      locale,
      ...(version ? { version } : {}),
      ...(cart?.level ? { level: cart.level } : {}),
      ...(cart?.question_title ? { cartridge_title: cart.question_title } : {}),
      ...(cart?.concept_tag ? { concept_tag: cart.concept_tag } : {}),
    },
    analytics,
    concept_states: conceptStates,
    concept_states_summary: summarizeConceptStates(conceptStates),
    mastery_summary: {
      lit,
      total,
      percent: analytics.mastery.percent,
      completed,
      completion_turn: analytics.mastery.completion_turn,
    },
    modes_summary: { ...analytics.modes.counts },
    events: (ensureSessionAnalytics(session).events || []).map(sanitizeInsightEvent),
  };
}

export function recordSessionTurn(session, {
  completed,
  conceptDelta,
  leakageRedacted,
  mode,
  usage,
  visibleReply,
  moveClass = null,
  acknowledgementSupported = false,
}) {
  const a = ensureSessionAnalytics(session);
  const delta = Math.max(0, Number(conceptDelta) || 0);
  const modeKey = mode || 'unknown';
  const allLit = completed === true;
  const productiveMove = ['productive', 'guided_step', 'answer_pick'].includes(moveClass);
  const idleMove = moveClass === 'idle' || moveClass === 'distress' || moveClass === 'quit';
  a.turns++;
  a.lastConceptDelta = delta;
  a.lastMode = modeKey;
  if (modeKey === 'interpretation_clarification') {
    a.tutorUncertainty = (a.tutorUncertainty || 0) + 1;
    a.tutorUncertaintyStreak = (a.tutorUncertaintyStreak || 0) + 1;
    appendInsightEvent(session, { type: 'tutor_uncertainty', delta: 0 });
  } else a.tutorUncertaintyStreak = 0;
  a.modeCounts[modeKey] = (a.modeCounts[modeKey] || 0) + 1;
  a.lastTurnFlags = {
    desync: false,
    scaffold_level: a.pendingTurnFlags?.scaffold_level ?? null,
  };
  a.pendingTurnFlags = { scaffold_level: null };

  if (delta > 0) {
    a.productiveTurns++;
    a.currentIdleStreak = 0;
    a.conceptsAdvancedTotal = (a.conceptsAdvancedTotal || 0) + delta;
    appendInsightEvent(session, { type: 'concept_progress', delta });
  } else if (productiveMove) {
    a.productiveTurns++;
    a.currentIdleStreak = 0;
  } else if (idleMove || !moveClass) {
    a.idleTurns++;
    a.currentIdleStreak++;
    a.maxIdleStreak = Math.max(a.maxIdleStreak || 0, a.currentIdleStreak);
  } else {
    a.productiveTurns++;
    a.currentIdleStreak = 0;
  }

  if (visibleReply) {
    a.tutorTurns++;
    if (tutorReplyHasQuestion(visibleReply)) a.tutorQuestions++;
  }

  if (leakageRedacted) {
    a.leakageRedactions++;
    appendInsightEvent(session, { type: 'leakage_redaction' });
  }

  if (isDesyncReply(visibleReply, delta, allLit, acknowledgementSupported)) {
    a.desyncEvents++;
    a.lastTurnFlags.desync = true;
    appendInsightEvent(session, { type: 'desync', delta });
  }

  if (usage && typeof usage === 'object') {
    a.usageTotals.prompt_tokens += Number(usage.prompt_tokens) || 0;
    a.usageTotals.completion_tokens += Number(usage.completion_tokens) || 0;
    a.usageTotals.total_tokens += Number(usage.total_tokens) || 0;
  }

  appendInsightEvent(session, { type: 'mode', mode: modeKey, delta });

  if (completed && a.completionTurn == null) {
    a.completionTurn = a.turns;
  }
}
