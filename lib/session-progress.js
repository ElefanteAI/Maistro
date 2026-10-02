import { pick, DEFAULT_LOCALE } from './i18n.js';
import { isAnswerConceptId } from './concept-evidence.js';
import { acceptedSolutionCompletion, isLessonComplete } from './solution-completion.js';

export function getNextBlockedConcept(cart, session) {
  if (acceptedSolutionCompletion(cart, session)) return [null, null];
  const boundConceptIds = cart.problem_contract
    ? Object.keys(cart.solution_path_bindings || {})
    : [];
  const sourceBoundConcepts = boundConceptIds.length ? new Set(boundConceptIds) : null;
  for (const conceptId of cart.concept_order || Object.keys(cart.concepts || {})) {
    // An opt-in source path owns teaching order. Keep evidence and graph state
    // for unbound observations, but do not promote an authored extension to a
    // required teaching step ahead of the next bound booklet concept.
    if (sourceBoundConcepts && !sourceBoundConcepts.has(conceptId)) continue;
    if (session.conceptStates?.[conceptId] === 'BLOCKED') {
      return [conceptId, cart.concepts[conceptId]];
    }
  }
  return [null, null];
}

export function humanizeConceptId(id, locale = DEFAULT_LOCALE) {
  const text = String(id || '').replace(/_/g, ' ').trim();
  if (!text) return locale === 'fr' ? 'Étape en cours' : 'Current step';

  const verbs = {
    understands: locale === 'fr' ? 'Comprendre' : 'Understand',
    finds: locale === 'fr' ? 'Trouver' : 'Find',
    computes: locale === 'fr' ? 'Calculer' : 'Work out',
    identifies: locale === 'fr' ? 'Identifier' : 'Identify',
    applies: locale === 'fr' ? 'Appliquer' : 'Apply',
    writes: locale === 'fr' ? 'Écrire' : 'Write',
    checks: locale === 'fr' ? 'Vérifier' : 'Check',
    compares: locale === 'fr' ? 'Comparer' : 'Compare',
    solves: locale === 'fr' ? 'Résoudre' : 'Solve',
    combines: locale === 'fr' ? 'Combiner' : 'Combine',
    sets: locale === 'fr' ? 'Configurer' : 'Set up',
    uses: locale === 'fr' ? 'Utiliser' : 'Use',
    determines: locale === 'fr' ? 'Déterminer' : 'Determine',
    calculates: locale === 'fr' ? 'Calculer' : 'Calculate',
    selects: locale === 'fr' ? 'Choisir' : 'Choose',
  };

  let [verb, ...rest] = text.split(' ');
  if (verb === 'sets' && rest[0] === 'up') {
    rest = rest.slice(1);
  }
  const mapped = verbs[verb] || (verb.charAt(0).toUpperCase() + verb.slice(1));
  const tail = rest.join(' ');
  return tail ? `${mapped} ${tail}` : mapped;
}

export function studentProgressLabel(cart, session, locale = DEFAULT_LOCALE) {
  if (acceptedSolutionCompletion(cart, session)) {
    return isLessonComplete(cart, session)
      ? pick({ en: 'Solution verified', fr: 'Résultat vérifié' }, locale).value
      : pick({ en: 'Solution verified — a question remains open', fr: 'Résultat vérifié — une question reste ouverte' }, locale).value;
  }
  const order = cart.concept_order || Object.keys(cart.concepts || {});
  const total = order.length || session.totalConcepts || 0;
  const goalCapId = order.includes('understands_goal') ? 'understands_goal' : null;
  const goalLit = session.conceptStates?.[goalCapId] === 'LIT';

  let id;
  if (goalCapId && !goalLit) {
    // GOAL-CAP: root goal not lit — never imply progress on later steps.
    id = goalCapId;
  } else {
    [id] = getNextBlockedConcept(cart, session);
  }

  if (!id) {
    if (!isLessonComplete(cart, session)) {
      return locale === 'fr' ? 'Progrès enregistrés — une question reste ouverte' : 'Progress recorded — a question remains open';
    }
    return locale === 'fr' ? 'Terminé' : 'Complete';
  }

  const stepIndex = order.indexOf(id);
  const stepNum = stepIndex >= 0 ? stepIndex + 1 : (session.litCount || 0) + 1;
  const skill = humanizeConceptId(id, locale);

  if (locale === 'fr') {
    return total ? `Étape ${stepNum}/${total} : ${skill}` : skill;
  }
  return total ? `Step ${stepNum}/${total}: ${skill}` : skill;
}

export function defaultInputAffordances(locale = DEFAULT_LOCALE, cart = null, session = null) {
  if (cart && session && acceptedSolutionCompletion(cart, session)) return [];
  const stuck = locale === 'fr' ? 'Je suis bloqué(e)' : "I'm stuck";
  const step = locale === 'fr' ? 'Étape par étape' : 'Step by step';
  const hint = locale === 'fr' ? 'Indice' : 'Hint';
  const base = [
    { id: 'stuck', label: stuck, payload: stuck },
    { id: 'guided', label: step, payload: step },
    { id: 'hint', label: hint, payload: hint },
  ];

  if (cart && session) {
    const [activeId] = getNextBlockedConcept(cart, session);
    if (isAnswerConceptId(activeId)) {
      const letters = ['A', 'B', 'C', 'D'];
      const mc = letters.map((letter) => ({
        id: `mc_${letter.toLowerCase()}`,
        label: letter,
        payload: letter,
      }));
      return [...mc, ...base];
    }
  }

  return base;
}
