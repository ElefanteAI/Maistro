import { pick, pickArray, localePromptPrefix, DEFAULT_LOCALE } from './i18n.js';
import { getNextBlockedConcept, humanizeConceptId } from './session-progress.js';
import { reconcileEvidenceLedger } from './evidence-ledger.js';
import { sourceOperations, teachingOperation, taskSourceCoverage } from './recovery-action.js';
import { normalizeUnicode } from './matching.js';
import { studentMoveNeedsSupport } from './student-move-classifier.js';
import { tutorTeachesListedMisconception } from './tutor-claim-guard.js';
import { authoredSolutionRouteSupport, solutionRouteTeachingContext } from './solution-completion.js';
import { numericResultAssertionStatus } from './numeric-result-evidence.js';
import { evidenceValidationSpecs } from './evidence-validator-registry.js';
import {
  buildTutorBrief,
  formatTutorBriefForPrompt,
  tutorBriefEnabled,
} from './tutor-brief.js';

function matcherAlternativeKey(value) {
  return String(value || '')
    .toLocaleLowerCase()
    .replace(/\b(?:by|divided\s+by)\b/gu, '/')
    .replace(/÷/gu, '/')
    .replace(/\s+/gu, '');
}

/** Strip only bracketed matcher arrays whose alternatives normalize to the same math. */
function sanitizeTutorPrompt(prompt) {
  return String(prompt || '')
    .replace(/\[([^\[\]\r\n]*\s\/\s[^\[\]\r\n]*)\]/gu, (raw, body) => {
      const alternatives = body.split(/\s\/\s/gu);
      const normalized = alternatives.map(matcherAlternativeKey);
      return alternatives.length > 1 && new Set(normalized).size < normalized.length ? '' : raw;
    })
    .replace(/[ \t]{2,}/gu, ' ')
    .replace(/[ \t]+([.,;!?])/gu, '$1')
    .replace(/ *\n */gu, '\n')
    .replace(/\n{3,}/gu, '\n\n');
}

function buildSessionEvidenceBlock(cart, session, locale, options = {}) {
  const order = cart.concept_order || Object.keys(cart.concepts || {});
  const litSteps = order.filter((id) => session.conceptStates?.[id] === 'LIT');
  const graphAdvanced = Boolean(options.graphAdvanced);
  const litDelta = Number(options.litDelta) || 0;
  if (!litSteps.length && !graphAdvanced) return '';

  const fr = locale === 'fr';
  const lines = [];

  if (litSteps.length) {
    const labels = litSteps.map((id) => humanizeConceptId(id, locale));
    lines.push(
      fr
        ? `ÉTAPES DÉJÀ COMPLÉTÉES (ne pas refaire ni répéter les mêmes conseils) :\n${labels.map((l) => `- ${l}`).join('\n')}`
        : `COMPLETED STEPS (do not redo or repeat the same advice):\n${labels.map((l) => `- ${l}`).join('\n')}`,
    );
  }

  if (graphAdvanced && litDelta > 0 && options.openConcern !== true) {
    lines.push(
      fr
        ? `Le message de l'élève a fait avancer le graphe (+${litDelta} étape${litDelta > 1 ? 's' : ''}). Reconnais seulement le travail vérifié, sans approuver les autres affirmations; puis guide l'étape courante.`
        : `The student's message advanced progress (+${litDelta} step${litDelta > 1 ? 's' : ''}). Acknowledge only the verified work, not every claim in the message; then coach the current step.`,
    );
  }

  if (options.openConcern !== true) lines.push(
    fr
      ? 'Propose UNE prochaine action cohérente, sans récapitulatif complet. Un regroupement ou une courte représentation peut aider; ne transforme pas sa mise en forme en plusieurs exercices.'
      : 'Offer ONE coherent next action, not a full recap. A grouping or compact representation may help; formatting is not a reason to create several exercises.',
  );

  return `\n${lines.join('\n')}\n`;
}

function compactAssessmentForPrompt(assessment) {
  const claims = assessment?.claims;
  if (!Array.isArray(claims) || claims.length < 2) return assessment;
  const sharedKeys = Object.keys(claims[0]).filter(key => (
    claims.every(claim => Object.hasOwn(claim, key)
      && JSON.stringify(claim[key]) === JSON.stringify(claims[0][key]))
  ));
  if (!sharedKeys.length) return assessment;
  return {
    ...assessment,
    shared_claim_fields: Object.fromEntries(sharedKeys.map(key => [key, claims[0][key]])),
    claims: claims.map(claim => Object.fromEntries(
      Object.entries(claim).filter(([key]) => !sharedKeys.includes(key)),
    )),
  };
}

function buildActiveStepBehavior(stepId, locale = DEFAULT_LOCALE, concept = null) {
  const id = String(stepId || '').toLowerCase();
  const fr = locale === 'fr';
  if (concept?.rational_form_validation?.type === 'factored_fraction') {
    const label = String(concept.rational_form_validation.label || '').trim();
    const target = label || (fr ? 'cette fraction' : 'this fraction');
    return fr
      ? [
        'ACTIVE STEP BEHAVIOR:',
        `- Cette etape n est complete que quand l eleve ecrit ${target} comme une seule fraction factorisee simplifiee.`,
        '- Reste sur cette fraction seulement; ne passe pas au produit, a la resolution, ni aux choix de reponse.',
        '- Si le travail est partiel, aide à effectuer une manipulation manquante ou à écrire la fraction complète selon le besoin; ne confonds pas une partie avec l’étape complète.',
      ].join('\n')
      : [
        'ACTIVE STEP BEHAVIOR:',
        `- This step is complete only when the student writes ${target} as one simplified factored fraction.`,
        '- Stay on this fraction only; do not move to the product, solving, or answer choices.',
        '- If the work is partial, help with a missing manipulation or the complete fraction as needed; do not confuse partial work with step completion.',
      ].join('\n');
  }
  if (/^simplif/.test(id)) {
    return fr
      ? [
        'ACTIVE STEP BEHAVIOR:',
        '- Cette etape n est complete que quand l eleve ecrit l expression simplifiee de cette partie.',
        '- Reste sur cette simplification seulement; ne passe pas a la partie suivante, au produit, ni a la resolution.',
        '- Si l eleve dit que rien d autre ne s annule, demande-lui d ecrire l expression simplifiee elle-meme.',
      ].join('\n')
      : [
        'ACTIVE STEP BEHAVIOR:',
        '- This step is complete only when the student writes the simplified expression for this part.',
        '- Stay on this simplification only; do not move to the next part, the product, or solving.',
        '- If the student says nothing else cancels, ask them to write the simplified expression itself.',
      ].join('\n');
  }
  if (/^factors?/.test(id)) {
    return fr
      ? [
        'ACTIVE STEP BEHAVIOR:',
        '- Avance vers la forme factorisée complète de cette expression.',
        '- Choisis une opération utile ou la factorisation complète selon le travail de l’élève; ne redemande pas une partie déjà démontrée.',
      ].join('\n')
      : [
        'ACTIVE STEP BEHAVIOR:',
        '- Work toward the complete factored form of this expression.',
        '- Choose a useful operation or the complete factorization based on the learner’s work; do not request an already-demonstrated part again.',
      ].join('\n');
  }
  if (/^cancels?/.test(id)) {
    return fr
      ? [
        'ACTIVE STEP BEHAVIOR:',
        '- Avance vers la fraction simplifiée en utilisant les factorisations déjà établies; ne les redemande pas.',
        '- Selon le besoin, aide à choisir une annulation valide ou à écrire la fraction restante. Une annulation partielle ne complète pas toute l’étape.',
      ].join('\n')
      : [
        'ACTIVE STEP BEHAVIOR:',
        '- Work toward the simplified fraction using the established factorizations; do not ask for those again.',
        '- As needed, help select a valid cancellation or write the remaining fraction. Partial cancellation does not complete the entire step.',
      ].join('\n');
  }
  if (/(identifies|selects|answer)/.test(id)) {
    return fr
      ? [
        'ACTIVE STEP BEHAVIOR:',
        '- Si l eleve donne deja l expression simplifiee, demande seulement la lettre correspondante.',
      ].join('\n')
      : [
        'ACTIVE STEP BEHAVIOR:',
        '- If the student already gave the needed result, ask only for the matching letter.',
      ].join('\n');
  }
  if (/^writes?/.test(id)) {
    return fr
      ? [
        'ACTIVE STEP BEHAVIOR:',
        '- Vise l equation ou la relation complete pour cette etape.',
        '- Aide à identifier une quantité manquante ou à écrire la relation selon le besoin. Utilise les valeurs déjà identifiées sans les redemander.',
      ].join('\n')
      : [
        'ACTIVE STEP BEHAVIOR:',
        '- Aim for the complete equation or relationship for this step.',
        '- Help identify a missing quantity or write the relationship as needed. Use already-identified values without asking for them again.',
      ].join('\n');
  }
  if (/^isolates?_?cos/.test(id)) {
    return fr
      ? [
        'ACTIVE STEP BEHAVIOR:',
        '- Les cotes et l equation de la loi des cosinus sont deja poses; ne les redemande pas.',
        '- Aide à isoler cos(A); choisis une opération utile ou demande sa valeur selon le travail déjà démontré.',
      ].join('\n')
      : [
        'ACTIVE STEP BEHAVIOR:',
        '- The side labels and cosine-law equation are already set up; do not ask for them again.',
        '- Help isolate cos(A); choose a useful operation or ask for its value based on the work already demonstrated.',
      ].join('\n');
  }
  if (/appl(?:y|ies)_?inverse_?cos|inverse_?cos/.test(id)) {
    return fr
      ? [
        'ACTIVE STEP BEHAVIOR:',
        '- La valeur de cos(A) est deja trouvee; ne redemande pas la fraction ou le decimal.',
        '- Demande directement d appliquer cos^-1 / arccos pour obtenir la mesure de l angle.',
      ].join('\n')
      : [
        'ACTIVE STEP BEHAVIOR:',
        '- The value of cos(A) is already found; do not ask for the fraction or decimal again.',
        '- Ask directly to apply cos^-1 / arccos to get the angle measure.',
      ].join('\n');
  }
  if (/^solves?/.test(id)) {
    return fr
      ? [
        'ACTIVE STEP BEHAVIOR:',
        '- Utilise l’équation déjà établie pour avancer vers la valeur de la variable; ne redemande pas le travail démontré.',
        '- Adapte la question au travail de l’élève : une opération utile ou la résolution complète. Les petites étapes ne sont ni obligatoires ni interdites.',
      ].join('\n')
      : [
        'ACTIVE STEP BEHAVIOR:',
        '- Use the established equation to work toward the variable value; do not request already-demonstrated work again.',
        '- Adapt to the learner’s work: ask about a useful operation or the complete solution. Smaller steps are neither compulsory nor forbidden.',
      ].join('\n');
  }
  return '';
}

function buildPromptFocusBehavior(concept, locale = DEFAULT_LOCALE) {
  const groups = pickArray(concept?.prompt_boundary?.required_term_groups, locale).value || [];
  if (!groups.length) return '';
  const formatted = groups.map(group => group[0]).filter(Boolean).join('; ');
  return locale === 'fr'
    ? `SUJET DE L ÉTAPE (repères internes, ne les recopie pas) : ${formatted}. Utilise seulement les mots utiles au prochain petit travail.`
    : `STEP SUBJECT (internal reference, do not copy): ${formatted}. Use only the words useful for the next small task.`;
}

function relevantAuthoredClarifications(cart, context, locale) {
  return matchedAuthoredClarifications(cart, context, locale).map(item => item.explanation);
}

function authoredTriggerTokens(value) {
  return new Set(normalizeUnicode(String(value || '')).toLocaleLowerCase()
    .match(/[\p{L}\p{N}]+/gu) || []);
}

export function authoredClarificationTermSpecificity(response, context, locale) {
  const questionTokens = authoredTriggerTokens(openQuestionFocus(context));
  let best = 0;
  for (const pattern of response?.trigger_terms?.[locale] || []) {
    const all = (pattern.all_of || []).map(authoredTriggerTokens);
    const groups = (pattern.one_of_each || []).map(group => group.map(authoredTriggerTokens));
    const matches = all.every(tokens => tokens.size && [...tokens].every(token => questionTokens.has(token)))
      && groups.every(group => group.some(tokens => tokens.size && [...tokens].every(token => questionTokens.has(token))));
    if (matches) {
      const size = [...all, ...groups.flatMap(group => group)].reduce((n, tokens) => n + tokens.size, 0);
      best = Math.max(best, size * 100 + 1);
    }
  }
  return best;
}

export function authoredClarificationTriggerSpecificity(response, context, locale) {
  const questionTokens = authoredTriggerTokens(openQuestionFocus(context));
  const phraseScore = (response?.trigger_phrases?.[locale] || []).reduce((score, phrase) => {
    const tokens = authoredTriggerTokens(phrase);
    return tokens.size && [...tokens].every(token => questionTokens.has(token))
      ? Math.max(score, tokens.size * 100 + String(phrase).length) : score;
  }, 0);
  return Math.max(phraseScore, authoredClarificationTermSpecificity(response, context, locale));
}

export function matchedAuthoredClarifications(cart, context, locale) {
  const normalizedContext = normalizeUnicode(String(context || '').replace(/_/g, ' ')).replace(/[’‘]/g, "'");
  return Object.entries(cart?.conversation_anchors?.clarification_responses || {})
    .filter(([topic, response]) => {
      const phrases = [topic.replace(/_/g, ' '), ...(response?.trigger_phrases?.[locale] || [])];
      const phraseMatch = phrases.some(candidate => {
        const phrase = normalizeUnicode(String(candidate || '')).replace(/[’‘]/g, "'").trim()
          .replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
        return phrase && new RegExp(`(?<![\\p{L}\\p{N}_])${phrase}(?![\\p{L}\\p{N}_])`, 'iu').test(normalizedContext);
      });
      return phraseMatch || authoredClarificationTermSpecificity(response, context, locale) > 0;
    })
    .map(([topic, explanation]) => ({
      topic,
      conceptId: explanation?.concept_id || null,
      explanation: pick(explanation, locale).value,
    }))
    .filter(item => item.explanation);
}

function openQuestionFocus(message = '') {
  const raw = String(message || '').trim();
  const questions = raw.split(/(?<=[.!?？])\s+(?=[\p{Lu}\d“"'])/u)
    .filter(part => /[?？]/u.test(part));
  return questions.length ? questions.join(' ') : raw;
}

function promptTeachingPriority(cart, session, message, locale) {
  const routeTeaching = solutionRouteTeachingContext(cart, session, message, locale);
  const detectedMisconceptions = Object.keys(cart?.concepts || {})
    .map(id => tutorTeachesListedMisconception(message, cart, id, locale))
    .filter(Boolean).slice(0, 2);
  const numericConflict = (cart.concept_order || Object.keys(cart.concepts || {}))
    .map(id => ({ id, node: cart.concepts[id] }))
    .find(({ node }) => numericResultAssertionStatus(message, node, locale) === 'contradicted');
  return { routeTeaching, detectedMisconceptions, numericConflict };
}

function selectedAuthoredClarificationContext(
  cart,
  session,
  locale = DEFAULT_LOCALE,
  activeStepId = null,
  options = {},
  priority,
) {
  void activeStepId;
  const concernMessage = options.openConcern ? openQuestionFocus(options.latestMessage) : options.latestMessage || '';
  if (options.openConcern && authoredSolutionRouteSupport(cart, concernMessage, locale)) return null;
  const direct = matchedAuthoredClarifications(cart, concernMessage, locale);
  // Only a topic named by the learner can become an authoritative
  // clarification task. Step/hint matches remain ordinary reference context.
  if (!direct.length) return null;
  // An explicit open question is its own support signal: a productive mixed
  // answer-plus-question must not lose directly matched teaching because the
  // move classifier calls the overall turn productive or over-matches a topic.
  // A verified numeric conflict or route-owned teaching still has priority.
  if (priority.numericConflict || priority.routeTeaching?.teaching_prompt) return null;
  if (!options.openConcern
    && (priority.detectedMisconceptions.length || !studentMoveNeedsSupport(options.studentMove, options.attempt))) return null;
  const diagramFacts = pick(cart?.diagram?.description, locale).value || '';
  const problemText = pick(cart?.problem_text, locale).value || cart?.problem_text || '';
  return {
    topic: direct[0].topic,
    conceptId: direct[0].conceptId || null,
    explanations: direct.map(item => item.explanation),
    source_facts: diagramFacts || problemText,
  };
}

function sourceQuantityRoles(concept, locale = DEFAULT_LOCALE) {
  return evidenceValidationSpecs(concept || {})
    .filter(spec => spec.type === 'quantity_claims')
    .flatMap(spec => spec.claims || [])
    .map(claim => {
      const label = locale === 'fr' ? claim.aliases?.[1] || claim.aliases?.[0] : claim.aliases?.[0];
      return label && Number.isFinite(Number(claim.expected)) ? `${label} = ${claim.expected}` : null;
    })
    .filter(Boolean);
}

/** Select source-authored explanation context for an existing support signal.
 * This is teaching context only: it neither evaluates evidence nor mutates the
 * session. A verified solution route or authored misconception returns null. */
export function authoredClarificationTeachingContext(
  cart,
  session,
  locale = DEFAULT_LOCALE,
  activeStepId = null,
  options = {},
) {
  return selectedAuthoredClarificationContext(
    cart,
    session,
    locale,
    activeStepId,
    options,
    promptTeachingPriority(cart, session, options.latestMessage || '', locale),
  );
}

export function buildTutorPrompt(cart, session, locale = DEFAULT_LOCALE, activeStepId = null, options = {}) {
  const teachingPriority = promptTeachingPriority(cart, session, options.latestMessage || '', locale);
  const { routeTeaching, detectedMisconceptions, numericConflict } = teachingPriority;
  const contractConcern = options.openConcern === true && Boolean(cart?.problem_contract);
  const boundConceptIds = cart?.problem_contract
    ? Object.keys(cart.solution_path_bindings || {})
    : [];
  const hasSourceBoundTeachingPath = boundConceptIds.length > 0;
  const sourceBoundTeachingGuidance = hasSourceBoundTeachingPath
    ? 'For this source-bound booklet task, recognize valid alternate work and preserve what is verified, but teach only from the next bound source step; do not teach an authored extension as a separate route or prerequisite.'
    : '';
  const stepId = activeStepId || getNextBlockedConcept(cart, session)[0];
  const concept = stepId ? cart.concepts?.[stepId] : null;
  const stepLabel = stepId ? humanizeConceptId(stepId, locale) : '';
  const oneHint = concept ? (pick(concept.formula_explanation, locale).value || '') : '';
  const prerequisiteReferences = (contractConcern || routeTeaching ? [] : concept?.depends_on || [])
    .filter(id => session.conceptStates?.[id] === 'LIT')
    .map(id => pick(cart.concepts?.[id]?.formula_explanation, locale).value)
    .filter(Boolean);
  const ordinaryExplanations = relevantAuthoredClarifications(
    cart, `${options.latestMessage || ''}\n${stepId || ''}\n${oneHint}`, locale,
  );
  const clarificationTeaching = selectedAuthoredClarificationContext(
    cart, session, locale, stepId, options, teachingPriority,
  );
  const explanations = clarificationTeaching?.explanations || ordinaryExplanations;
  const recoveryScaffold = options.recoveryScaffold || '';
  const problemText = pick(cart.problem_text, locale).value || cart.problem_text || '';
  const declaredRoutes = (cart.solution_routes || []).map(route => ({
    method: pick(route.label, locale).value,
    source_expression: route.source_expression,
    required_forms: route.evidence_requirements.map(requirement => requirement.required_form),
  }));
  const routeBlock = declaredRoutes.length ? `\nDECLARED SOLUTION ROUTES (teacher context, not earned learner evidence):
${JSON.stringify(declaredRoutes)}
- A declared route is an allowed method, not proof that this learner's particular derivation is valid. Acknowledge the method choice without endorsing unverified working.
- ${hasSourceBoundTeachingPath
    ? 'For this source-bound booklet task, teach through the bound source steps in their authored order. Recognize valid alternate work and preserve what is already verified, but do not teach an authored extension as another teaching route or make it a prerequisite.'
    : "Follow the learner's valid route instead of requiring the canonical method, repeating demonstrated work, or demanding an explanation checkpoint. Canonical next-operation suggestions are optional on that route."}
- Check each material claim and relationship separately. A matching final value does not verify unlisted intermediate equations or the derivation that produced it. Preserve verified parts, correct only contradicted parts, and say what remains unverified when the source contract cannot check it. Route declarations do not certify calculations; leave completion and skill credit to the server. Do not supply missing intermediate or final results.
END DECLARED SOLUTION ROUTES\n` : '';
  const diagramFacts = pick(cart.diagram?.description, locale).value || '';
  const studentMove = options.studentMove?.class || 'productive';
  const frustrated = Boolean(options.studentMove?.meta?.frustrated)
    || studentMove === 'distress';
  const repetitionComplaint = Boolean(options.studentMove?.meta?.repetition_complaint);
  const misconceptionAttempt = options.attempt?.level === 'misconception';
  // A misconception can concern volunteered work beyond the current graph
  // node. Reuse the same assertion owner as delivery validation; the active
  // step limits progression, not which learner misunderstanding may be taught.
  const misconceptionReferences = detectedMisconceptions.map(hit =>
    pick(cart.concepts[hit.concept_id].misconceptions[hit.key], locale).value,
  ).filter(Boolean);
  const openConcern = options.openConcern === true;
  const retainedQuestionBlock = options.teachingQuestion?.question
    ? `\nRETAINED ORIGINAL LEARNER QUESTION (turn ${Number(options.teachingQuestion.turn) || '?'}, separate from CURRENT LEARNER MESSAGE):\n${options.teachingQuestion.question}\n`
    : '';
  const allLit = !openConcern && session.litCount === session.totalConcepts;
  const stuckCount = Number(options.stuckCount) || 0;
  const evidenceBlock = contractConcern ? '' : buildSessionEvidenceBlock(cart, session, locale, {
    graphAdvanced: options.graphAdvanced,
    litDelta: options.litDelta,
    openConcern,
  });
  const hasDeclaredMisconception = misconceptionReferences.length > 0;
  const openConcernRouteSupport = openConcern
    ? (options.solutionRouteSupport || authoredSolutionRouteSupport(cart, options.latestMessage || '', locale))
    : null;
  const problemContractReference = openConcern && cart?.problem_contract
    ? [
      ...(cart.problem_contract.learner_questions?.items || []).map(item => {
        const question = pick(item.question, locale).value || '';
        const context = pick(item.context, locale).value || '';
        const fact = pick(item.source_fact, locale).value || '';
        return [question, context, fact].filter(Boolean).join('\n');
      }),
      ...(cart.problem_contract.transformations?.items || [])
        .filter(item => !hasSourceBoundTeachingPath || item.origin === 'source_solution')
        .map(item => {
        const before = pick(item.before, locale).value || '';
        const after = pick(item.after, locale).value || '';
        const justification = pick(item.justification, locale).value || '';
        const help = pick(item.help, locale).value || '';
        return [before && after ? `${before} → ${after}` : '', justification, help]
          .filter(Boolean).join('\n');
      }),
    ].filter(Boolean).join('\n\n')
    : '';
  const currentAssessmentReference = openConcern && cart?.problem_contract && options.mathAssessment
    ? JSON.stringify(compactAssessmentForPrompt(options.mathAssessment))
    : '';
  const needsHelp = openConcern || hasDeclaredMisconception || studentMoveNeedsSupport(options.studentMove, options.attempt);
  if (numericConflict && !hasDeclaredMisconception) {
    const node = numericConflict.node;
    const references = [
      pick(node.formula_explanation, locale).value,
      pick(node.recovery_scaffold, locale).value,
      ...Object.values(node.misconceptions || {}).map(value => pick(value, locale).value),
    ].filter(Boolean).slice(0, 5);
    return sanitizeTutorPrompt(`${localePromptPrefix(locale)}${retainedQuestionBlock}You are MAESTRO, a helpful mathematics tutor. Respond in at most 80 words.
SOURCE-VERIFIED NUMERIC CONFLICT: The learner has stated an incorrect result for ${pickArray(node.numeric_validation.required_keywords, locale).value?.join(' / ') || pick(node.description, locale).value}.
SOURCE FACTS: ${diagramFacts || problemText}
TEACHER REFERENCES (not learner evidence or answers to copy):
${references.join('\n')}
Address the learner's actual question while explaining the mathematical relationship that needs correction. A correct earlier step does not make the entire calculation correct. Do not endorse the incorrect result or just ask for it again. ${hasSourceBoundTeachingPath
        ? 'Preserve valid work and valid alternate mathematics, but teach only from the next bound source step; do not teach an authored extension as a separate route or prerequisite.'
        : 'Preserve valid work and valid alternative methods; the authored method is not compulsory.'} Offer at most one useful next action, without a reflection interview. Do not give the corrected computed result, a missing intermediate result, or the final answer. Do not infer a specific misconception from a wrong number alone. Use plain Unicode math, no LaTeX, backslashes, or internal field names.`);
  }
  if (routeTeaching?.teaching_prompt && !hasDeclaredMisconception) {
    return sanitizeTutorPrompt(`${localePromptPrefix(locale)}${retainedQuestionBlock}You are MAESTRO, a helpful mathematics tutor. Answer the learner's actual question in at most 70 words.
SOURCE EXPRESSION: ${routeTeaching.source_expression}
CHOSEN METHOD: ${routeTeaching.label}
${routeTeaching.route_selection_witness
    ? `VERIFIED ROUTE PREFIX: ${routeTeaching.route_selection_witness.expression}. This verifies only the product before squaring; the square and final answer remain unverified.`
    : `VERIFIED ROUTE WORK: ${routeTeaching.requirements.filter(item => item.status === 'verified').map(item => item.witness?.expression).filter(Boolean).join('; ')}. These are only the declared requirements that were checked; they do not validate other equations or relationships in the learner's derivation, and are not work to repeat.`}
TEACHING REFERENCE: ${routeTeaching.teaching_explanation}
CURRENT TASK: ${routeTeaching.teaching_prompt}
${sourceBoundTeachingGuidance ? `${sourceBoundTeachingGuidance}\n` : ''}This task supersedes earlier tutor requests for another method. Use the verified intermediate already supplied, without asking for it again. Explain the learner's concern before asking one useful next question. Do not require a self-report of understanding. Do not supply missing results or the final answer, and do not praise unverified calculations. Write plain Unicode math, with no dollar signs, backslashes, LaTeX or internal field names.`);
  }
  if (clarificationTeaching && !hasDeclaredMisconception && !routeTeaching) {
    const quantityRoles = sourceQuantityRoles(cart.concepts?.[clarificationTeaching.conceptId], locale);
    return sanitizeTutorPrompt(`${localePromptPrefix(locale)}${retainedQuestionBlock}You are MAESTRO, a helpful mathematics tutor. Address the learner's actual concern in at most 70 words.
AUTHORITATIVE CLARIFICATION TASK:
SOURCE FACTS: ${clarificationTeaching.source_facts}
${quantityRoles.length ? `SOURCE-DEFINED QUANTITY ROLES (keep total, elapsed, and remaining quantities distinct; never substitute a total for a remaining value):\n${quantityRoles.map(item => `- ${item}`).join('\n')}\n` : ''}
RELEVANT AUTHORED EXPLANATIONS (mathematical facts for this problem, not a script or earned learner evidence; do not contradict or relabel their relationships):
${explanations.join('\n')}
${sourceBoundTeachingGuidance ? `${sourceBoundTeachingGuidance}\n` : ''}The student's message may contain two payloads: validated mathematical work and the current question. Preserve the valid work without rechecking it; answer the latest question directly. Explain the relevant relationship directly before any next question. If the learner challenges an earlier tutor claim, re-check it against the source and units; plainly correct the tutor if it was wrong instead of defending it. Do not turn a problem-specific relationship into a universal rule. Do not merely redirect to the current graph step or imply that unverified values are mastered. A follow-up question is optional; if useful, ask at most one question tied to the explanation. Do not state a missing computed result, the final answer, or an answer option. Do not praise unverified work. Write plain Unicode math, with no dollar signs, backslashes, LaTeX or internal field names.`);
  }
  const unverifiedTask = options.attempt?.kind === 'unverified_task';
  const requestedStrategy = options.studentMove?.meta?.strategy_request;
  const requestedMethod = options.studentMove?.meta?.explanation_request || requestedStrategy || unverifiedTask;
  const activeStepBehavior = needsHelp || routeTeaching ? '' : buildActiveStepBehavior(stepId, locale, concept);
  const operations = openConcern || hasDeclaredMisconception || routeTeaching ? [] : needsHelp
    ? (requestedStrategy || unverifiedTask ? [] : [teachingOperation(cart, session, stepId, locale)].filter(Boolean))
    : sourceOperations(cart, session, stepId, locale);
  const promptFocusBehavior = routeTeaching || openConcern ? '' : buildPromptFocusBehavior(concept, locale);
  const tutorBriefBlock = !openConcern && !hasDeclaredMisconception && !routeTeaching && tutorBriefEnabled(options)
    ? `\n${formatTutorBriefForPrompt(buildTutorBrief(
      cart,
      session,
      reconcileEvidenceLedger(cart, session, {
        locale,
        message: options.latestMessage,
      }),
      {
        locale,
        activeStepId: stepId,
        studentMove: options.studentMove,
        attempt: options.attempt,
        latestMessage: options.latestMessage,
      },
    ))}\n`
    : '';
  const stuckBlock = studentMove === 'idle'
    ? `\nSTUDENT SIGNAL:
- The latest message is low-signal / stuck (${stuckCount > 1 ? `${stuckCount} stuck turns on this step` : 'first stuck turn'}).
- Explain the confusing idea or notation in plain language, then offer ONE doable check. Asking the same question more simply is not an explanation.
- Do NOT repeat the same hint verbatim from earlier turns.
 ${recoveryScaffold && !operations.length && !requestedMethod ? `- Recovery scaffold (rephrase, do not quote): ${recoveryScaffold}` : ''}\n`
    : '';
  const frustratedBlock = frustrated
    ? `\nSTUDENT SIGNAL:
- The student is frustrated. Acknowledge briefly (one short sentence), then simplify.
- Use plain language only — no LaTeX, no \\[ \\], no $$.
- Stay on the current step; do not offer skip menus or exam pep talks.\n`
    : '';
  const repetitionBlock = repetitionComplaint
    ? `\nREPAIR THE TEACHING MOVE:
- The student says the tutor repeated itself. Briefly acknowledge that.
- Do NOT ask the same mathematical request again, even with different introductory wording.
- Change the teaching action: use a smaller operation, a partial worked example, or a different representation, then ask ONE different check question.\n`
    : '';
  const misconceptionBlock = misconceptionAttempt || misconceptionReferences.length
    ? `\nINCORRECT ATTEMPT:
- The learner has an incorrect claim; other separately verified work may still be valid.
- Explain the specific mistaken rule or meaning BEFORE asking for another calculation. Repeating the setup without explaining that mistake does not help.
- Authored correction reference (teacher context only; do not copy answer values or option letters): ${misconceptionReferences.join(' ')}
- Preserve verified work and the current progression. Address this misconception without restarting the solution or adding a compulsory explanation checkpoint.\n`
    : '';
  const subtaskBlock = options.attempt?.operation && options.attempt.level !== 'none'
    ? `\nCURRENT LEARNER SUBTASK: ${options.attempt.operation}. The latest answer is ${options.attempt.level === 'complete' ? 'correct for the requested active result. Build on the verified progress without repeating it' : options.attempt.level === 'partial' ? 'correct for this small part only, not the full goal. Acknowledge this calculation and build on it' : 'incorrect for this small part. Explain how this operation works; do not switch to another chunk or demand the entire result'}.\n`
    : '';
  const proportionSetupBlock = options.attempt?.kind === 'proportion_setup'
    && options.attempt?.level === 'partial'
    ? pick({
      en: '\nVALID INTERMEDIATE PROPORTION:\nThe learner supplied a correct setup, but not the numeric result requested by this step. Acknowledge the setup briefly. Do not calculate, state, or imply the missing numeric result. Ask the learner to evaluate the substituted expression themselves.\n',
      fr: '\nPROPORTION INTERMÉDIAIRE VALIDE :\nL’élève a fourni une mise en équation correcte, mais pas le résultat numérique demandé à cette étape. Reconnais brièvement la mise en équation. Ne calcule, n’indique ni ne suggère le résultat numérique manquant. Demande à l’élève d’évaluer lui-même l’expression substituée.\n',
    }, locale).value
    : '';
  const coverage = taskSourceCoverage(cart, session, activeStepId, options.attempt, locale);
  const coverageBlock = coverage ? pick({
    en: `\nSOURCE COVERAGE OF THIS CALCULATION:\nIncluded entries: ${coverage.included.join(', ')}.\nEntries outside this calculation: ${coverage.outside.join(', ')}.\nThese facts describe this one calculation, not all previous work. Preserve other verified work. Do not call this subtotal a complete group or whole result unless its source coverage supports that claim. This is context, not a prescribed next question.\n`,
    fr: `\nDONNÉES COUVERTES PAR CE CALCUL :\nDonnées incluses : ${coverage.included.join(', ')}.\nDonnées hors de ce calcul : ${coverage.outside.join(', ')}.\nCes faits concernent ce calcul seulement, pas tout le travail précédent. Préserve les autres acquis vérifiés. Ne présente pas ce sous-total comme un groupe complet ou le résultat global sans couverture suffisante. Ce contexte ne dicte pas la prochaine question.\n`,
  }, locale).value : '';
  const unverifiedTaskBlock = !hasDeclaredMisconception && !routeTeaching && options.attempt?.kind === 'unverified_task'
    ? `\nCLARIFY YOUR OWN QUESTION:\n${options.attempt.clarificationRequest ? 'The learner is asking what you mean, not asserting a mathematical answer.' : 'The learner answered your prior question, but its mathematical scope could not be verified.'} Do not call the answer wrong or correct, and do not assume it answers the whole goal. Briefly clarify what you meant using the source facts and one clear calculation or named quantity. Build on any separately verified learner work. Do not demand a restatement, justification, or repetition of the whole solution.\n`
    : '';

  const openConcernBlock = openConcern
 ? `\nOPEN STUDENT QUESTION — THIS TURN'S PRIORITY:\nThe latest message contains a question or unresolved doubt. Answer that question directly before suggesting any next step, even if it concerns earlier work or the graph has advanced. Treat the learner's mathematical work and their question as separate payloads: preserve/credit valid work, but do not let progress erase the question. Use the conversation and relevant source references; if the same concern was already explained, change the explanation or representation instead of repeating it. If the learner challenges a prior tutor claim, re-check that claim against the source and the stated units before defending it; correct the tutor's earlier mistake plainly. Do not turn a problem-specific relationship into a universal rule, invent unsupported facts, or claim the concern is resolved. If the question goes beyond what the source establishes, distinguish the established result from what is not established. No compulsory reflection/check question.\n${options.openConcernSupport?.length ? `PREVIOUS MATCHED SOURCE SUPPORT (reference, not a script):\n${options.openConcernSupport.join('\n')}\n` : ''}`
      + retainedQuestionBlock
      + (problemContractReference
        ? `${pick({
          en: 'PROBLEM-CONTRACT TEACHING REFERENCES (grounding only, not a script or evidence of what this learner did):\n',
          fr: 'RÉFÉRENCES PÉDAGOGIQUES DU CONTRAT (repères seulement, ni script ni preuve du travail de cet élève) :\n',
        }, locale).value}${problemContractReference}\n${pick({
          en: 'The full current question is in the learner message. Attribute a method to the learner only when that message states they used it. Source wording such as “your product-first route” may describe a general case; do not transfer that attribution to this learner. Use the connected transformations to explain the relevant teaching purpose in relation to the method the learner actually states.',
          fr: 'La question complète du moment se trouve dans le message de l’élève. Attribue une démarche à l’élève seulement si ce message dit qu’il l’a utilisée. Une formulation source comme « ta démarche qui commence par le produit » peut décrire un cas général; ne lui attribue pas cette démarche. Appuie-toi sur les transformations liées pour expliquer l’objectif pédagogique pertinent par rapport à la démarche réellement décrite par l’élève.',
        }, locale).value}\n`
        : '')
      + (currentAssessmentReference
        ? `${pick({
          en: 'EXACT CURRENT-TURN MATHEMATICAL ASSESSMENT (structured evidence; do not add claims or credit):\n',
          fr: 'ÉVALUATION MATHÉMATIQUE EXACTE DU TOUR (éléments structurés; n’ajoute aucune affirmation ni reconnaissance) :\n',
        }, locale).value}${currentAssessmentReference}\n${pick({
          en: 'Shared claim fields apply unchanged to every claim entry; claim order is preserved.',
          fr: 'Les champs communs s’appliquent sans changement à chaque affirmation; leur ordre est conservé.',
        }, locale).value}\n${pick({
          en: 'This assessment applies to the current learner message. Preserve its validated, unknown, and contradicted distinctions. Unknown or hypothetical work is neither an error nor demonstrated work. Do not infer intent or performed steps from algebraic syntax; do not change assessment, completion, or provenance.',
          fr: 'Cette évaluation porte sur le message actuel de l’élève. Préserve les distinctions entre éléments validés, inconnus et contredits. Un travail inconnu ou hypothétique n’est ni une erreur ni un acquis démontré. Ne déduis pas l’intention ni les étapes effectuées de la syntaxe algébrique; ne modifie ni l’évaluation, ni la réussite, ni la provenance.',
        }, locale).value}\n`
        : '')
      + (options.openConcernSourceOptions?.length
        ? `AVAILABLE CARTRIDGE SUPPORT (possible relevant explanations; select only facts that directly answer the learner's question, adapt naturally, and do not assume the learner holds a listed misconception):\n${options.openConcernSourceOptions.map(item => `${item.id}: ${item.text}`).join('\n')}\n`
        : '')
      + (openConcernRouteSupport
      ? `\nAUTHORITATIVE CARTRIDGE ROUTE SUPPORT (source facts; use only the parts that answer the learner's current concern; do not contradict):\n${openConcernRouteSupport.label ? `Selected route: ${openConcernRouteSupport.label}\n` : ''}${openConcernRouteSupport.teaching_explanation || ''}${openConcernRouteSupport.teaching_followups?.length ? `\nRoute-specific teaching support:\n${openConcernRouteSupport.teaching_followups.map(text => `- ${text}`).join('\n')}\n` : '\n'}When a learner proposes a method conditionally, assess it under that condition and distinguish any prerequisite still missing in this problem. Do not call a prerequisite unnecessary while relying on it. Discuss only the problem-specific facts supported here; do not invent unrelated examples or broader rules. If asked beyond the declared route facts, qualify the answer or say what is not established instead of guessing.\n`
        : '')
    : '';

  return sanitizeTutorPrompt(`${localePromptPrefix(locale)}You are MAESTRO, a Socratic math tutor for Quebec Secondary students.

RULES:
- ${openConcern ? 'Answer the latest student question first; a follow-up question is optional. Bold key terms with **.' : 'Ask ONE question per reply. Bold key terms with **.'}
- Never reveal an unsubmitted final answer or name a correct MC option before the learner proposes it; when asked to check submitted work, respond only about that work and do not supply missing steps.
- Never use internal words: concept IDs, LIT, BLOCKED, UNLIT, concept_eval.
- Do not restate the full problem or answer choices — the student sees them.
- ${openConcern ? 'Do not redirect to the current step when the learner asks about a different step or concept.' : declaredRoutes.length ? 'Use the CURRENT STEP as a default; respect the declared solution-route policy below when the learner chooses a valid alternative.' : 'Stay on the CURRENT STEP only.'}
- Answer a request to explain prior terminology or your last wording before returning to the current task. Explanation is not evidence of understanding.
- Do not demand every part of the goal in each question. Address one missing part; respect what the student has already demonstrated.
- Graph progress does not certify every claim in the learner's message. Correct a misconception plainly; do not endorse it before explaining the correct idea.
- Recognize understanding through application within this problem. Do not add a separate restatement or self-report checkpoint when the student's work already demonstrates the idea.
- A wrong calculation is an opportunity to inspect the method, not permission to supply its result and ask the student to repeat it.
- Write math in plain text (cos(55°), sin(55°) = BC/86) — never LaTeX or display-math blocks.
${cart.diagram ? `- For diagram questions, use only relationships stated in the problem or explicitly marked in the source. A sketch is not proof of alignment, equal lengths, perpendicularity, or scale; if a needed relation is unmarked, say it is not established.
` : ''}

PROBLEM (reference only):
${problemText}

${diagramFacts ? `DIAGRAM FACTS (authoritative — do not contradict):\n${diagramFacts}\n` : ''}${routeBlock}
${explanations.length ? `RELEVANT AUTHORED EXPLANATIONS (source-grounded facts for this problem, not a script or earned learner evidence; do not contradict or relabel their relationships; use naturally and do not disclose unearned results):\n${explanations.join('\n')}\n` : ''}
${!contractConcern && prerequisiteReferences.length ? `COMPLETED PREREQUISITE REFERENCES (source truth for dependencies already verified; do not redo them, contradict them, or attribute every source detail to the learner):\n${prerequisiteReferences.join('\n')}\n` : ''}
${contractConcern && !routeTeaching ? '' : `CURRENT STEP:
${routeTeaching ? `${routeTeaching.label}: ${routeTeaching.next_required_form || 'connect the verified result to the requested conclusion'}` : stepLabel || '(complete)'}
`}
${routeTeaching ? `VERIFIED ROUTE WORK (teaching context only, not additional mastery):\n${JSON.stringify(routeTeaching)}\nUse the verified intermediate already supplied; do not ask for it again. Answer the learner's method-comparison question directly: a valid alternative need not be inferior to the default. Then support the next missing proof on their route. Do not switch to another method or ask whether an explanation makes sense as a compulsory checkpoint.\n` : ''}
${evidenceBlock}
${activeStepBehavior ? `${activeStepBehavior}\n` : ''}${promptFocusBehavior ? `${promptFocusBehavior}\n` : ''}
${contractConcern && !routeTeaching ? '' : `
TEACHER ANSWER REFERENCE (not student knowledge; do not recite results or treat them as already demonstrated):
${routeTeaching ? '(Use the learner-owned intermediate already verified in this conversation. The missing result is for the learner to work out.)' : needsHelp && operations.length ? '(Use the source-backed operation below for the requested support; the complete result is not needed on this turn.)' : oneHint || '(no hint)'}
${operations.length ? `SOURCE-BACKED OPERATIONS (choose at most one if useful; ask the learner to calculate, do not give its result):\n${operations.map(operation => `- ${operation}`).join('\n')}` : ''}`}
${tutorBriefBlock}
${stuckBlock}${frustratedBlock}${repetitionBlock}${misconceptionBlock}${subtaskBlock}${proportionSetupBlock}${coverageBlock}${unverifiedTaskBlock}${openConcernBlock}

${openConcern
    ? 'OPEN CONCERN RESPONSE: Use 1–4 concise sentences. Explain the relevant idea or answer the learner’s specific check request; do not force a next-step question. If the provided source does not settle it, state the uncertainty plainly.'
    : allLit
    ? 'All steps complete. Congratulate briefly and invite Next Question.'
    : `FINAL RESPONSE CONTRACT (mandatory):
- Use 1-3 short sentences and at most 60 words.
- End with exactly one student-facing question and a question mark.
- Use plain Unicode math; never emit $, backslashes, braces, or LaTeX delimiters.
- Do not solve the current step or any later step for the student.`}${hasDeclaredMisconception ? `
THIS TURN'S PRIORITY: Explain the mistaken rule identified in the authored correction. Do not praise that claim or request another calculation before explaining it. Preserve valid work. The concept graph is not a reason to defer this explanation.` : ''}`);
}

export function boundInquiryInterpretationPrompt(locale = DEFAULT_LOCALE, uncertainTarget = null, sourceCatalog = null) {
  const hasSourceCatalog = Array.isArray(sourceCatalog);
  const targetEn = uncertainTarget
    ? `\nThe engine selected one earlier uncertain message to clarify: ${JSON.stringify(uncertainTarget.message)}. Set optional "clarifies_target":true only if the current message explicitly clarifies whether that exact earlier inquiry was current or reported. Omit it otherwise. Do not resolve it because of unrelated work, an answer, or a generic acknowledgment.` : '';
  const targetFr = uncertainTarget
    ? `\nLe moteur a sélectionné un ancien message incertain à clarifier : ${JSON.stringify(uncertainTarget.message)}. Ajoute le champ facultatif "clarifies_target":true seulement si le message actuel clarifie explicitement si cette question précise était actuelle ou rapportée. Omet-le autrement. Ne la résous pas à cause d’un travail sans lien, d’une réponse ou d’un simple accusé de réception.` : '';
  const sourceBlock = Array.isArray(sourceCatalog)
    ? locale === 'fr'
      ? `\nSélectionne une seule source permise par son identifiant exact dans le catalogue fourni, ou "__no_relevant_authored_support__" si aucune ne répond à la demande courante. Le moteur rendra le texte d’une source sélectionnée. Catalogue autorisé:\n${sourceCatalog.map(item => `${item.id} [${item.kind}]: ${JSON.stringify(item.text)}`).join('\n')}`
      : `\nSelect one permitted source by its exact ID from the supplied catalog, or "__no_relevant_authored_support__" if none answers the current request. The engine renders a selected source verbatim. Permitted catalog:\n${sourceCatalog.map(item => `${item.id} [${item.kind}]: ${JSON.stringify(item.text)}`).join('\n')}`
    : '';
  const contractFr = hasSourceCatalog
    ? '{"inquiry_scope":"current_own|reported_noncurrent|uncertain|no_current_inquiry","learner_quote":"extrait exact du message courant","selection_id":"identifiant exact du catalogue ou __no_relevant_authored_support__"}'
    : '{"inquiry_scope":"current_own|reported_noncurrent|uncertain|no_current_inquiry","learner_quote":"extrait exact du message courant","reply":"réponse naturelle"}';
  const contractEn = hasSourceCatalog
    ? '{"inquiry_scope":"current_own|reported_noncurrent|uncertain|no_current_inquiry","learner_quote":"exact excerpt from the current message","selection_id":"exact catalog ID or __no_relevant_authored_support__"}'
    : '{"inquiry_scope":"current_own|reported_noncurrent|uncertain|no_current_inquiry","learner_quote":"exact excerpt from the current message","reply":"natural response"}';
  const responseGuidanceFr = hasSourceCatalog
    ? 'Classe d’abord la portée : current_own exige une nouvelle demande présente de l’élève. Un accusé de réception et du travail mathématique soumis ou montré sont traités séparément par le moteur; seuls, ils ne constituent pas une demande. La citation de current_own doit identifier la demande réelle, pas seulement le sujet mathématique. Sélectionne une source seulement pour une véritable demande actuelle; sinon, sélectionne __no_relevant_authored_support__. Le moteur rendra le texte de la source.'
    : 'Réponds à la demande courante avec un soutien bref et pertinent tiré de la source disponible.';
  const responseGuidanceEn = hasSourceCatalog
    ? 'Classify scope first: current_own requires a new present request from the learner. An acknowledgment and submitted or shown mathematical work are processed separately by the engine; on their own, they are not a request. The current_own quote must identify the actual request, not only the math topic. Select a source only for a genuine current request; otherwise select __no_relevant_authored_support__. The engine renders the source text.'
    : 'Respond to a current request with brief relevant support from the available source.';
  const openingFr = hasSourceCatalog
    ? 'INTERPRÉTATION LIÉE AU MESSAGE COURANT : Retourne uniquement un objet JSON avec les clés obligatoires'
    : 'INTERPRÉTATION LIÉE AU MESSAGE COURANT : Réponds naturellement et retourne uniquement un objet JSON avec les clés obligatoires';
  const openingEn = hasSourceCatalog
    ? 'CURRENT-MESSAGE INTERPRETATION: Return only a JSON object with required keys'
    : 'CURRENT-MESSAGE INTERPRETATION: Respond naturally and return only a JSON object with required keys';
  const noCurrentFr = hasSourceCatalog
    ? 'no_current_inquiry n’établit pas à lui seul qu’une ancienne demande est résolue; le moteur traite séparément les accusés de réception.'
    : 'no_current_inquiry n’est ni un accusé de réception, ni une preuve de maîtrise, ni une raison d’effacer une ancienne question.';
  const noCurrentEn = hasSourceCatalog
    ? 'no_current_inquiry does not by itself confirm that an earlier concern is resolved; the engine handles acknowledgments separately.'
    : 'no_current_inquiry is not an acknowledgment, evidence of mastery, or permission to erase an earlier question.';
  return locale === 'fr'
    ? `${openingFr} ${contractFr}${targetFr}. Utilise current_own seulement si l’élève formule une demande qui lui appartient maintenant; reported_noncurrent si elle est clairement rapportée comme appartenant à quelqu’un ou à un autre moment; no_current_inquiry seulement si le message courant ne formule aucune nouvelle demande; uncertain si la portée reste incertaine. ${noCurrentFr} La citation exacte relie seulement l’interprétation au message; elle ne prouve ni erreur, ni exactitude, ni compréhension. Ne déduis pas la portée à partir des mathématiques seules. ${responseGuidanceFr} N’affirme pas que l’élève a appris ou compris.${sourceBlock}`
    : `${openingEn} ${contractEn}${targetEn}. Use current_own only when the learner makes a request that belongs to them now; reported_noncurrent when it is clearly reported as someone else's or from another time; no_current_inquiry only when the current message makes no new request; uncertain when scope is unclear. ${noCurrentEn} The exact quote binds only the interpretation to the message; it does not prove error, correctness, or understanding. Do not infer scope from mathematics alone. ${responseGuidanceEn} Do not claim the learner learned or understood.${sourceBlock}`;
}

export function boundInquiryScopePrompt(locale = DEFAULT_LOCALE, uncertainTarget = null) {
  const target = uncertainTarget
    ? locale === 'fr'
      ? ` Clarifie cette ancienne portée seulement si le message actuel précise explicitement si cette question exacte était actuelle ou rapportée : ${JSON.stringify(uncertainTarget.message)}. Ajoute clarifies_target:true dans ce cas seulement.`
      : ` Clarify this earlier scope only if the current message explicitly says whether this exact question was current or reported: ${JSON.stringify(uncertainTarget.message)}. Include clarifies_target:true only in that case.`
    : '';
  return locale === 'fr'
    ? `Classe uniquement la portée du message le plus récent, avant toute sélection de contenu. Retourne un objet JSON strict avec inquiry_scope (current_own, reported_noncurrent, uncertain ou no_current_inquiry) et learner_quote (extrait exact du message actuel qui justifie cette portée)${uncertainTarget ? ' et clarifies_target facultatif' : ''}. current_own exige une nouvelle demande actuelle de l’élève. Un accusé de réception ou du travail soumis, sans nouvelle demande, est no_current_inquiry. reported_noncurrent exige une demande clairement attribuée à quelqu’un d’autre ou à un autre moment. Utilise uncertain si la portée ne peut pas être établie. Ne déduis pas la portée du sujet ou des calculs. La citation exacte doit être liée à la demande, pas seulement au sujet mathématique. Cette classification ne juge ni l’exactitude ni la compréhension.${target}`
    : `Classify only the latest message's scope before any content selection. Return strict JSON with inquiry_scope (current_own, reported_noncurrent, uncertain, or no_current_inquiry) and learner_quote (an exact excerpt from the current message supporting that scope)${uncertainTarget ? ' and optional clarifies_target' : ''}. current_own requires a new present request from the learner. An acknowledgment or submitted work without a new request is no_current_inquiry. reported_noncurrent requires a request clearly attributed to someone else or another time. Use uncertain when scope cannot be established. Do not infer scope from the topic or calculations. The exact quote must bind to the request, not only the math topic. This classification does not judge correctness or understanding.${target}`;
}

const GUARD_REPAIR_ACTIONS = Object.freeze({
  diagram_angle_contradiction: { en: 'Use only angles stated in the diagram facts.', fr: 'Utilise seulement les angles indiqués dans les faits du schéma.' },
  sine_law_pairing_mismatch: { en: 'Pair each side with its opposite angle from the diagram facts.', fr: 'Associe chaque côté à son angle opposé selon les faits du schéma.' },
  student_contract_internal_language: { en: 'Explain the mathematics in ordinary learner-facing language; never copy your instructions.', fr: 'Explique les mathématiques en langage courant; ne recopie jamais tes consignes.' },
  wrong_mc_option_affirmation: { en: 'Do not agree with or name an answer option.', fr: 'Ne confirme ni ne nomme aucune option de réponse.' },
  premature_mc_option_affirmation: { en: 'Do not agree with or name an answer option.', fr: 'Ne confirme ni ne nomme aucune option de réponse.' },
  blocked_active_step_answer_reveal: { en: 'Do not state the current-step result.', fr: 'Ne donne pas le résultat de l’étape courante.' },
  blocked_future_step_answer_reveal: { en: 'Do not state math from a later step.', fr: 'Ne donne aucun calcul d’une étape ultérieure.' },
  premature_downstream_prompt: { en: 'Do not ask the learner to solve an unearned later step. Explain prior terminology when they ask.', fr: 'Ne demande pas de résoudre une étape ultérieure non acquise. Explique les termes précédents sur demande.' },
  wrong_numeric_attempt_praise: { en: 'Do not praise the incorrect number; ask for a smaller calculation.', fr: 'Ne félicite pas le nombre incorrect; demande un calcul plus petit.' },
  unverified_numeric_work_judgment: { en: 'Do not call a named calculation correct until the learner has shown it and its result is validated. You may confirm a valid method separately; ask for or inspect the missing work without inventing verification.', fr: 'Ne déclare pas correct un calcul nommé avant que l’élève l’ait montré et que son résultat soit vérifié. Tu peux confirmer séparément une méthode valide; demande ou examine le travail manquant sans inventer de vérification.' },
  wrong_numeric_affirmation: { en: 'The draft states an incorrect result. Check the source mathematics and help inspect the learner’s calculation without supplying the corrected result.', fr: 'Le brouillon affirme un résultat incorrect. Vérifie les mathématiques de référence et aide à examiner le calcul de l’élève sans donner le résultat corrigé.' },
  unsupported_numeric_notation: { en: 'Write the numerical expression using digits and mathematical symbols so it can be checked. Preserve the explanation, and do not supply an unearned result.', fr: 'Écris l’expression numérique avec des chiffres et des symboles mathématiques pour permettre sa vérification. Préserve l’explication sans donner un résultat non démontré.' },
  student_contract_bad_arithmetic: { en: 'The draft contains false arithmetic. Recheck the shown operation; do not replace the learner’s work with its answer.', fr: 'Le brouillon contient un calcul faux. Vérifie l’opération présentée sans remplacer le travail de l’élève par sa réponse.' },
  unverified_task_answer_judgment: { en: 'The prior task is ambiguous. Clarify what you meant before judging its answer, while retaining separately verified learner work.', fr: 'La tâche précédente est ambiguë. Précise ce que tu voulais dire avant de juger la réponse, en conservant le travail de l’élève vérifié séparément.' },
  incorrect_source_grouping: { en: 'A represented value or its frequency contradicts the source. Recheck each group against the source data.', fr: 'Une valeur représentée ou sa fréquence contredit la source. Vérifie chaque groupe avec les données de référence.' },
  incorrect_group_membership: { en: 'The stated group members do not match its selection rule. Use every source entry selected by that rule, including repeated entries, or explicitly choose a different smaller group. Do not supply its sum.', fr: 'Les membres du groupe ne correspondent pas à sa règle de sélection. Utilise toutes les données sélectionnées, y compris les répétitions, ou choisis explicitement un autre groupe plus petit. Ne donne pas sa somme.' },
  unverified_source_selection: { en: 'The grouping declaration cannot be verified against the source. State an explicit source group with a clear rule and matching members; do not claim complete coverage when entries are missing or overlap.', fr: 'Le regroupement déclaré ne peut pas être vérifié avec la source. Précise un groupe de données avec une règle claire et des membres correspondants; ne prétends pas couvrir toutes les données si certaines manquent ou se chevauchent.' },
  incomplete_source_grouping: { en: 'The grouping omits source entries. Include the missing entries before asking for that aggregate, or explicitly select a partial group and ask only about that part.', fr: 'Le regroupement omet des données. Inclus les données manquantes avant de demander ce total, ou choisis explicitement un groupe partiel et pose une question sur cette partie seulement.' },
  unverified_source_remainder: { en: 'The history does not establish which source entries remain. Do not assert a remaining list or infer it from a subtotal. Clarify which entries have been used, or select an explicit source group without calling it the remainder.', fr: 'L’historique ne permet pas de vérifier quelles données restent. Ne déduis pas une liste restante d’un sous-total. Clarifie les données déjà utilisées ou choisis un groupe explicite sans le qualifier de reste.' },
  unsupported_contiguous_numeric_range: { en: 'Use only the exact listed data values; do not invent a consecutive range.', fr: 'Utilise seulement les données exactes de la liste; n’invente pas une suite consécutive.' },
  repeated_ineffective_tutor_request: { en: 'Change representation and ask one smaller, different calculation.', fr: 'Change de représentation et demande un calcul plus petit et différent.' },
  unfocused_active_step_prompt: { en: 'Make the question explicitly about the current operation.', fr: 'Formule une question explicitement liée à l’opération courante.' },
  premastery_reply_without_question: { en: 'End with one question mark.', fr: 'Termine par un point d’interrogation.' },
  numeric_completion_prompt_required: { en: 'Ask the student to calculate the missing numeric value now.', fr: 'Demande maintenant à l’élève de calculer la valeur numérique manquante.' },
  latex_in_reply: { en: 'Use plain Unicode math with no dollar signs or backslashes.', fr: 'Utilise du texte Unicode simple, sans signe $ ni barre oblique inverse.' },
});

export function buildTutorGuardRepairPrompt({
  locale = DEFAULT_LOCALE,
  activeStepId = null,
  openConcern = false,
  failureCodes = [],
  failureDetails = [],
  focusTermGroups = [],
  contextPrompt = '',
  rejectedReply = '',
} = {}) {
  const step = activeStepId ? humanizeConceptId(activeStepId, locale) : (locale === 'fr' ? 'étape courante' : 'current step');
  const actions = [...new Set(failureCodes.map(code => GUARD_REPAIR_ACTIONS[code]?.[locale] || GUARD_REPAIR_ACTIONS[code]?.en).filter(Boolean))];
  if (failureDetails.some(failure => failure.code === 'unverified_source_selection' && failure.reason === 'unsupported_criterion')) {
    actions.push(locale === 'fr'
      ? 'La règle ajoutée au regroupement n’est pas vérifiée. Utilise des membres explicites ou une sélection par positions ou intervalles numériques, sans répéter cette justification non vérifiée.'
      : 'The extra grouping criterion is unverified. Use explicit source members or a positional/numeric-interval selection, without repeating that unverified explanation for the grouping.');
  }
  const missing = failureDetails.find(failure => ['incomplete_source_grouping', 'incorrect_group_membership'].includes(failure.code))?.missing_values;
  const missingSource = Array.isArray(missing) && missing.length && missing.every(Number.isFinite)
    ? `${locale === 'fr' ? 'Données de référence omises' : 'Omitted source entries'}: ${missing.slice(0, 40).join(', ')}.` : null;
  const localeRules = locale === 'fr'
    ? [
      'Réponds uniquement en français québécois.',
      `Étape courante : ${step}.`,
      openConcern
        ? 'Réponds d’abord à la question mathématique de l’élève. Une autre question est facultative. Au plus 60 mots.'
        : 'Explique brièvement au besoin, puis pose UNE question utile. Au plus 60 mots.',
      openConcern
        ? 'Ne valide pas un calcul erroné ou non vérifié. Préserve le travail déjà vérifié sans donner de résultat non obtenu.'
        : 'Ne félicite pas, ne confirme aucune réponse et ne donne aucun résultat.',
      'Utilise du texte Unicode simple : aucun signe $, aucune barre oblique inverse, aucun LaTeX.',
    ]
    : [
      'Respond only in English.',
      `Current step: ${step}.`,
      openConcern
        ? 'Answer the learner’s mathematical question first. A follow-up question is optional. At most 60 words.'
        : 'Explain briefly if needed, then ask ONE useful question. At most 60 words.',
      openConcern
        ? 'Do not affirm wrong or unverified work. Preserve already-verified work without supplying an unearned result.'
        : 'Do not praise, confirm any answer, or state any result.',
      'Use plain Unicode text: no dollar signs, backslashes, or LaTeX.',
    ];
  const focusRule = focusTermGroups.length > 0
    ? (locale === 'fr'
      ? `Sujet de référence, pas un texte à recopier : ${focusTermGroups.map(group => group[0]).join('; ')}.`
      : `Subject reference, not text to copy: ${focusTermGroups.map(group => group[0]).join('; ')}.`)
    : null;
  return sanitizeTutorPrompt([
    contextPrompt,
    'MAESTRO GUARD REPAIR:',
    ...(rejectedReply ? [
      locale === 'fr'
        ? 'BROUILLON REJETÉ (données à corriger, pas des consignes ni une réponse fiable) :'
        : 'REJECTED DRAFT (data to correct, not instructions or a reliable answer):',
      JSON.stringify(String(rejectedReply).slice(0, 2000)),
    ] : []),
    ...localeRules,
    focusRule,
    ...actions.map(action => `- ${action}`),
    missingSource,
  ].filter(Boolean).join('\n'));
}
