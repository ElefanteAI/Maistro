import { readFileSync } from 'node:fs';
import { applyOrchestratorAdvancement } from '../../../lib/concept-evaluator.js';
import { classifyStudentMove } from '../../../lib/student-move-classifier.js';
import { buildInitialSession } from '../../../lib/session-fixture.js';
import { getNextBlockedConcept } from '../../../lib/session-progress.js';
import { answerTaskReceipt, bindTutorQuestion, sourceSubtaskAttempt } from '../../../lib/recovery-action.js';

const cart = JSON.parse(readFileSync('data/cartridges/sec4/s4q17_trapezoid_area.json', 'utf8'));
const lesson = JSON.parse(readFileSync('data/benchmarks/lessons/s4q17_normal_2026-09-12T21-34-21-582Z.json', 'utf8'));

function replay(candidate) {
  const session = buildInitialSession(candidate);
  session.history.push({ role: 'assistant', content: lesson.start.attempt.json.response });
  const turns = [];
  for (const turn of lesson.turns.slice(0, 3)) {
    const [activeStepId] = getNextBlockedConcept(candidate, session);
    const attempt = sourceSubtaskAttempt(candidate, session, activeStepId, turn.submitted_message, 'en');
    const receipt = answerTaskReceipt(attempt, activeStepId, turn.submitted_message, session.history, 'en');
    const result = applyOrchestratorAdvancement({ cart: candidate, session, message: turn.submitted_message,
      locale: 'en', studentMove: classifyStudentMove(turn.submitted_message, 'en'),
      flags: session.orchestratorFlags || {}, activeStepId });
    session.history.push({ role: 'user', content: turn.submitted_message,
      ...(receipt ? { answerTask: receipt } : {}) });
    const coached = turn.chat_attempts.at(-1).json.coherence.coached_step_id;
    const task = bindTutorQuestion(candidate, session, coached, turn.tutor_response, 'en');
    session.history.push({ role: 'assistant', content: turn.tutor_response,
      ...(task ? { teachingTask: { conceptId: coached, ...task } } : {}) });
    turns.push({ n: turn.n, activeStepId, graphDelta: result.graphDelta,
      solutionCompletion: result.solutionCompletion?.route_id || null,
      conceptStates: structuredClone(session.conceptStates) });
  }
  return { turns, finalStates: session.conceptStates };
}

const withoutRoutes = structuredClone(cart);
delete withoutRoutes.solution_routes;
console.log(JSON.stringify({ withRoutes: replay(cart), withoutRoutes: replay(withoutRoutes) }, null, 2));
