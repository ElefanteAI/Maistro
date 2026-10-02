import { createHash } from 'node:crypto';

const sha256 = value => createHash('sha256').update(String(value), 'utf8').digest('hex');

/**
 * Wrap the existing Hermes call for a single evidence run. This adds one
 * behavior-only stage instruction while preserving the public prompt,
 * dependency options, timeout, and exact transport response.
 */
export function createStructuredLearner({ hermesOnce, plan, onStage } = {}) {
  if (typeof hermesOnce !== 'function') throw new TypeError('hermesOnce must be the existing runner function');
  if (!plan || plan.schema !== 'maestro.q2-structured-normal-stage-plan.v1') throw new TypeError('unsupported stage plan');
  if (!Array.isArray(plan.stages) || plan.stages.length === 0 || plan.stages.length > 14) throw new RangeError('stage plan must contain 1 to 14 calls');
  if (!Number.isInteger(plan.limits?.max_calls) || plan.limits.max_calls < 1 || plan.limits.max_calls > 14 || plan.stages.length > plan.limits.max_calls) {
    throw new RangeError('stage plan exceeds its call cap');
  }
  if (onStage !== undefined && typeof onStage !== 'function') throw new TypeError('onStage must be a function');

  let callIndex = 0;
  return async function structuredHermesOnce(basePrompt, timeoutMs, deps) {
    if (callIndex >= plan.limits.max_calls) throw new RangeError('structured learner call cap reached');
    const stage = plan.stages[callIndex];
    if (!stage || typeof stage.id !== 'string' || typeof stage.instruction !== 'string' || !stage.instruction.trim()) {
      throw new TypeError(`invalid stage at index ${callIndex}`);
    }
    const familyGuidance = plan.question_family_guidance?.[stage.family];
    const examples = Array.isArray(familyGuidance?.learner_examples)
      ? familyGuidance.learner_examples.filter(item => typeof item === 'string' && item.trim())
      : [];
    const normalPolicy = typeof plan.normal_persona_policy === 'string'
      ? plan.normal_persona_policy.trim()
      : '';
    const policyText = normalPolicy
      ? `\n\nNormal learner constraints for this turn: ${normalPolicy}`
      : '';
    const exampleText = examples.length
      ? `\nPossible natural wording for this question family (use only if it fits your actual uncertainty; adapt freely):\n${examples.map(item => `- ${item}`).join('\n')}`
      : '';
    const augmentedPrompt = `${basePrompt}\n\nCurrent learner behavior for this turn: ${stage.instruction}${policyText}${exampleText}`;
    const record = {
      call_index: callIndex + 1,
      stage_id: stage.id,
      base_prompt_sha256: sha256(basePrompt),
      augmented_prompt_sha256: sha256(augmentedPrompt),
      ...(familyGuidance?.supervisor_expected_behavior
        ? { supervisor_expected_behavior: familyGuidance.supervisor_expected_behavior }
        : {}),
    };
    if (onStage) await onStage(record);
    callIndex += 1;
    return hermesOnce(augmentedPrompt, timeoutMs, deps);
  };
}
