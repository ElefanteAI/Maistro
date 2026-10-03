/**
 * Student-plane API shaping — strip coach/graph leaks from production responses.
 */

export function shapeStudentTestInsightsResponse(payload) {
  const shaped = shapeStudentTurnResponse(payload);
  return {
    ...shaped,
    active_step_id: payload.active_step_id,
    move_class: payload.move_class,
    pedagogy_source: payload.pedagogy_source,
    kind: payload.kind,
    mode: payload.mode,
    meta: payload.meta,
    concept_states: payload.concept_states,
    analytics: payload.analytics,
    graph_delta: payload.graph_delta,
    guard_failures: payload.guard_failures,
    guard_stage: payload.guard_stage,
    guard_reply_preview: payload.guard_reply_preview,
    guard_reply_previews: payload.guard_reply_previews,
    coherence: payload.coherence,
    usage: payload.usage ? {
      provider: payload.usage.provider,
      model: payload.usage.model,
      source: payload.usage.source,
    } : null,
  };
}

export function shapeStudentTurnResponse(payload) {
  const {
    response,
    assessment_notice,
    progress_label,
    input_affordances,
    lit_count,
    total_concepts,
    all_lit,
    session_complete,
    resumed,
    resumed_from_snapshot,
    history,
    diagram,
    diagram_visible,
    concept_tag,
    study_tip,
    formulas,
    problem_text,
  } = payload;

  return {
    response,
    ...(assessment_notice === 'tutor_uncertain' ? { assessment_notice } : {}),
    progress_label,
    input_affordances,
    lit_count,
    total_concepts,
    all_lit,
    session_complete,
    resumed,
    resumed_from_snapshot,
    ...(Array.isArray(history) ? {
      history: history
        .filter(message => message && (message.role === 'user' || message.role === 'assistant')
          && typeof message.content === 'string')
        .map(({ role, content }) => ({ role, content })),
    } : {}),
    diagram,
    diagram_visible,
    concept_tag,
    study_tip,
    formulas,
    problem_text,
  };
}

export function shapeStudentCartridgeResponse(payload, options = {}) {
  const {
    question_id,
    question_title,
    question_type,
    level,
    problem_text,
    diagram,
    diagram_visible,
    concept_tag,
    study_tip,
    formulas,
    concept_order,
    meta,
  } = payload;

  const shaped = {
    question_id,
    question_title,
    question_type,
    level,
    problem_text,
    diagram,
    diagram_visible,
    concept_tag,
    study_tip,
    formulas,
    meta,
  };
  if (options.includeDiagnostics) shaped.concept_order = concept_order;
  return shaped;
}
