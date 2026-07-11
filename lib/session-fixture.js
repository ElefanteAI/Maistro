/**
 * Pure session fixture for exercising the *shipped* blocked-step path.
 * getNextBlockedConcept uses the first BLOCKED in concept_order.
 * Use this in tests/snapshots instead of "advance hack" or pinning conceptId alone.
 */

export function buildInitialSession(cart) {
  const order = cart?.concept_order || Object.keys(cart?.concepts || {});
  const conceptStates = {};
  for (const id of order) {
    const dependencies = cart?.concepts?.[id]?.depends_on || [];
    conceptStates[id] = dependencies.length === 0 ? 'BLOCKED' : 'UNLIT';
  }
  return {
    conceptStates,
    pendingConceptEvidence: {},
    history: [],
    litCount: 0,
    totalConcepts: order.length,
    blockedIdleStreaks: {},
    pedagogyEmits: {},
    stuckCounts: {},
    noProgressRepeats: {},
    orchestratorFlags: {
      epistemicHold: false,
      epistemicHoldReason: null,
      distressStreak: 0,
      lastMoveClass: null,
      lastActiveStepId: null,
    },
  };
}

export function buildSessionAtBlockedConcept(cart, targetConceptId) {
  const order = cart?.concept_order || Object.keys(cart?.concepts || {});
  if (!order.length || !targetConceptId) {
    return { conceptStates: {}, litCount: 0, totalConcepts: order.length || 0 };
  }

  const conceptStates = {};
  let litCount = 0;
  let found = false;

  for (const id of order) {
    if (!found) {
      if (id === targetConceptId) {
        conceptStates[id] = 'BLOCKED';
        found = true;
      } else {
        conceptStates[id] = 'LIT';
        litCount += 1;
      }
    } else {
      // keep downstream as-is (usually BLOCKED or UNLIT); getNext stops at first BLOCKED
      if (!conceptStates[id]) conceptStates[id] = 'BLOCKED';
    }
  }

  // If target not found in order, fall back to first as blocked (defensive)
  if (!found && order[0]) {
    conceptStates[order[0]] = 'BLOCKED';
  }

  return {
    conceptStates,
    litCount,
    totalConcepts: order.length,
    // minimal other fields used by some reply builders
    blockedIdleStreaks: {},
    pedagogyEmits: {},
    stuckCounts: {},
    noProgressRepeats: {},
    orchestratorFlags: {},
  };
}
