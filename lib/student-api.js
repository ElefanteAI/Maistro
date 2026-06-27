/**
 * Student-plane API shaping — strip coach/graph leaks from production responses.
 */

export function shapeStudentTestInsightsResponse(payload) {
  const shaped = shapeStudentTurnResponse(payload);
  return {
    ...shaped,
    concept_states: payload.concept_states,
    analytics: payload.analytics,
    graph_delta: payload.graph_delta,
    coherence: payload.coherence,
  };
}

export function shapeStudentTurnResponse(payload) {
  const {
    response,
    progress_label,
    active_step_id,
    input_affordances,
    move_class,
    pedagogy_source,
    kind,
    lit_count,
    total_concepts,
    all_lit,
    session_complete,
    resumed,
    resumed_from_snapshot,
    diagram,
    diagram_visible,
    concept_tag,
    study_tip,
    formulas,
    problem_text,
    mode,
    meta,
    coherence,
    usage,
  } = payload;

  return {
    response,
    progress_label,
    active_step_id,
    input_affordances,
    move_class,
    pedagogy_source,
    kind,
    lit_count,
    total_concepts,
    all_lit,
    session_complete,
    resumed,
    resumed_from_snapshot,
    diagram,
    diagram_visible,
    concept_tag,
    study_tip,
    formulas,
    problem_text,
    mode,
    meta,
    coherence: coherence ? {
      progress_reply_aligned: coherence.progress_reply_aligned,
      reply_step_aligned: coherence.reply_step_aligned,
    } : undefined,
    usage: usage ? {
      provider: usage.provider,
      model: usage.model,
      source: usage.source,
    } : null,
  };
}

export function shapeStudentCartridgeResponse(payload) {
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

  return {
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
  };
}