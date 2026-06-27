import { DEFAULT_LOCALE } from './i18n.js';
import { isEngagementAffordance, isStudentRejection } from './student-move-classifier.js';

export { isStudentRejection };

/** Move classes that must receive scaffold escalation, never proportion-template short-circuit. */
const SCAFFOLD_MOVE_CLASSES = new Set(['idle', 'distress', 'guided_step']);

/**
 * Orchestrator Phase 4: idle / guided / affordance chips → scaffold path (spec step 5).
 * Bank-wide — driven by move class + affordance contract, not question id.
 */
export function shouldRouteToIdleScaffold(studentMove, message, locale = DEFAULT_LOCALE) {
  if (isStudentRejection(message)) return true;
  if (studentMove?.class && SCAFFOLD_MOVE_CLASSES.has(studentMove.class)) return true;
  return isEngagementAffordance(message, locale);
}

/**
 * Productive turns without proportion setup may receive cartridge template before LLM (spec step 6b).
 */
export function shouldOfferProportionTemplate(studentMove, message, locale = DEFAULT_LOCALE) {
  if (isStudentRejection(message)) return false;
  return !shouldRouteToIdleScaffold(studentMove, message, locale);
}