import { pick, pickArray, localePromptPrefix, DEFAULT_LOCALE } from './i18n.js';
import { getNextBlockedConcept, humanizeConceptId } from './session-progress.js';
import { reconcileEvidenceLedger } from './evidence-ledger.js';
import {
  buildTutorBrief,
  formatTutorBriefForPrompt,
  tutorBriefEnabled,
} from './tutor-brief.js';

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

  if (graphAdvanced && litDelta > 0) {
    lines.push(
      fr
        ? `Le message de l'élève a fait avancer le graphe (+${litDelta} étape${litDelta > 1 ? 's' : ''}). Félicite en une phrase, puis oriente vers l'étape courante seulement.`
        : `The student's message advanced progress (+${litDelta} step${litDelta > 1 ? 's' : ''}). Acknowledge in one sentence, then coach ONLY the current step.`,
    );
  }

  lines.push(
    fr
      ? 'Donne UNE seule prochaine opération — pas de liste, pas de récapitulatif complet.'
      : 'Give ONE next operation only — no lists, no full recap.',
  );

  return `\n${lines.join('\n')}\n`;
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
        '- Si l eleve donne un trinome non factorise ou seulement une annulation partielle, demande la fraction factorisee complete.',
      ].join('\n')
      : [
        'ACTIVE STEP BEHAVIOR:',
        `- This step is complete only when the student writes ${target} as one simplified factored fraction.`,
        '- Stay on this fraction only; do not move to the product, solving, or answer choices.',
        '- If the student gives an unfactored trinomial or only a partial cancellation, ask for the complete factored fraction.',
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
        '- Vise maintenant la forme factorisee complete de cette expression.',
        '- Ne demande pas seulement la methode, les valeurs a/b, les nombres produit-somme, le regroupement ou le facteur commun.',
        '- Si l eleve donne une partie du travail, demande directement la factorisation complete; ne redemande pas une micro-partie.',
      ].join('\n')
      : [
        'ACTIVE STEP BEHAVIOR:',
        '- Aim now for the complete factored form of this expression.',
        '- Do not ask only for the method, a/b values, product-sum numbers, grouping, or common term.',
        '- If the student gives part of the work, ask directly for the complete factorization; do not ask another tiny subpart.',
      ].join('\n');
  }
  if (/^cancels?/.test(id)) {
    return fr
      ? [
        'ACTIVE STEP BEHAVIOR:',
        '- Demande tous les facteurs communs et la fraction restante dans une seule reponse.',
        '- Ne demande pas seulement quels facteurs s annulent; exige aussi ce qui reste.',
        '- Ne traite pas les annulations un facteur a la fois.',
      ].join('\n')
      : [
        'ACTIVE STEP BEHAVIOR:',
        '- Ask for all common factors and the remaining fraction in one response.',
        '- Do not ask only which factors cancel; require what remains too.',
        '- Do not handle cancellations one factor at a time.',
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
        '- Ne demande pas seulement des etiquettes de variables ou un petit sous-morceau.',
        '- Si les valeurs sont identifiees, demande directement l equation complete avec ces valeurs.',
      ].join('\n')
      : [
        'ACTIVE STEP BEHAVIOR:',
        '- Aim for the complete equation or relationship for this step.',
        '- Do not ask only for variable labels or a tiny subpart.',
        '- If the values are identified, ask directly for the complete equation using those values.',
      ].join('\n');
  }
  if (/^isolates?_?cos/.test(id)) {
    return fr
      ? [
        'ACTIVE STEP BEHAVIOR:',
        '- Les cotes et l equation de la loi des cosinus sont deja poses; ne les redemande pas.',
        '- Demande directement d isoler cos(A) et de donner sa valeur.',
        '- Ne traite pas la multiplication ou la soustraction comme des questions separees.',
      ].join('\n')
      : [
        'ACTIVE STEP BEHAVIOR:',
        '- The side labels and cosine-law equation are already set up; do not ask for them again.',
        '- Ask directly to isolate cos(A) and give its value.',
        '- Do not split multiplication or subtraction into separate questions.',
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
        '- Vise la valeur finale de la variable, pas une seule micro-etape algebrique.',
        '- Si l equation est deja posee, demande d isoler la variable et de donner la valeur finale.',
      ].join('\n')
      : [
        'ACTIVE STEP BEHAVIOR:',
        '- Aim for the final variable value, not one algebra micro-step.',
        '- If the equation is already set up, ask the student to isolate the variable and give the final value.',
      ].join('\n');
  }
  return '';
}

function buildPromptFocusBehavior(concept, locale = DEFAULT_LOCALE) {
  const groups = pickArray(concept?.prompt_boundary?.required_term_groups, locale).value || [];
  if (!groups.length) return '';
  const formatted = groups.map(group => `[${group.join(' / ')}]`).join(', ');
  return locale === 'fr'
    ? `VOCABULAIRE DE L ETAPE:\n- Ta question doit utiliser au moins un terme de chaque groupe : ${formatted}.`
    : `STEP VOCABULARY:\n- Your question must use at least one term from each group: ${formatted}.`;
}

export function buildTutorPrompt(cart, session, locale = DEFAULT_LOCALE, activeStepId = null, options = {}) {
  const stepId = activeStepId || getNextBlockedConcept(cart, session)[0];
  const concept = stepId ? cart.concepts?.[stepId] : null;
  const stepLabel = stepId ? humanizeConceptId(stepId, locale) : '';
  const oneHint = concept ? (pick(concept.formula_explanation, locale).value || '') : '';
  const recoveryScaffold = options.recoveryScaffold || '';
  const problemText = pick(cart.problem_text, locale).value || cart.problem_text || '';
  const strategyOverview = pick(cart.strategy_overview, locale).value || '';
  const diagramFacts = pick(cart.diagram?.description, locale).value || '';
  const studentMove = options.studentMove?.class || 'productive';
  const frustrated = Boolean(options.studentMove?.meta?.frustrated)
    || studentMove === 'distress';
  const repetitionComplaint = Boolean(options.studentMove?.meta?.repetition_complaint);
  const misconceptionAttempt = options.attempt?.level === 'misconception';
  const leakage = pickArray(cart.guardrails?.leakage_patterns, locale).value || [];
  const guardLines = leakage.slice(0, 6).map(p => `  - "${p}"`).join('\n');
  const allLit = session.litCount === session.totalConcepts;
  const stuckCount = Number(options.stuckCount) || 0;
  const evidenceBlock = buildSessionEvidenceBlock(cart, session, locale, {
    graphAdvanced: options.graphAdvanced,
    litDelta: options.litDelta,
  });
  const activeStepBehavior = buildActiveStepBehavior(stepId, locale, concept);
  const promptFocusBehavior = buildPromptFocusBehavior(concept, locale);
  const tutorBriefBlock = tutorBriefEnabled(options)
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
      },
    ))}\n`
    : '';
  const stuckBlock = studentMove === 'idle'
    ? `\nSTUDENT SIGNAL:
- The latest message is low-signal / stuck (${stuckCount > 1 ? `${stuckCount} stuck turns on this step` : 'first stuck turn'}).
- Rephrase in simpler language. Give ONE tiny next move — not a lecture.
- Do NOT repeat the same hint verbatim from earlier turns.
${recoveryScaffold ? `- Recovery scaffold (rephrase, do not quote): ${recoveryScaffold}` : ''}\n`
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
  const misconceptionBlock = misconceptionAttempt
    ? `\nINCORRECT ATTEMPT:
- The latest mathematical attempt is incorrect. Do not praise, affirm, or call it a good start.
- Correct the specific idea briefly or reduce it to a smaller operation, then ask ONE check question for the same step.\n`
    : '';

  return `${localePromptPrefix(locale)}You are MAESTRO, a Socratic math tutor for Quebec Secondary students.

RULES:
- Ask ONE question per reply. Bold key terms with **.
- Never reveal the final answer or name the correct MC option.
- Never use internal words: concept IDs, LIT, BLOCKED, UNLIT, concept_eval.
- Do not restate the full problem or answer choices — the student sees them.
- Stay on the CURRENT STEP only.
- Write math in plain text (cos(55°), sin(55°) = BC/86) — never LaTeX or display-math blocks.

PROBLEM (reference only):
${problemText}

${diagramFacts ? `DIAGRAM FACTS (authoritative — do not contradict):\n${diagramFacts}\n` : ''}${strategyOverview ? `STRATEGY (for you only — reveal step by step):\n${strategyOverview}\n` : ''}
CURRENT STEP:
${stepLabel || '(complete)'}
${evidenceBlock}
${activeStepBehavior ? `${activeStepBehavior}\n` : ''}${promptFocusBehavior ? `${promptFocusBehavior}\n` : ''}
${tutorBriefBlock}
HINT (use at most one line, rephrase naturally):
${oneHint || '(no hint)'}
${stuckBlock}${frustratedBlock}${repetitionBlock}${misconceptionBlock}
AVOID SAYING:
${guardLines || '  - (none)'}

${allLit
    ? 'All steps complete. Congratulate briefly and invite Next Question.'
    : `FINAL RESPONSE CONTRACT (mandatory):
- Use 1-3 short sentences and at most 60 words.
- End with exactly one student-facing question and a question mark.
- Use plain Unicode math; never emit $, backslashes, braces, or LaTeX delimiters.
- Do not solve the current step or any later step for the student.`}`;
}

const GUARD_REPAIR_ACTIONS = Object.freeze({
  wrong_mc_option_affirmation: { en: 'Do not agree with or name an answer option.', fr: 'Ne confirme ni ne nomme aucune option de réponse.' },
  premature_mc_option_affirmation: { en: 'Do not agree with or name an answer option.', fr: 'Ne confirme ni ne nomme aucune option de réponse.' },
  blocked_active_step_answer_reveal: { en: 'Do not state the current-step result.', fr: 'Ne donne pas le résultat de l’étape courante.' },
  blocked_future_step_answer_reveal: { en: 'Do not state math from a later step.', fr: 'Ne donne aucun calcul d’une étape ultérieure.' },
  premature_downstream_prompt: { en: 'Ask only about the current step; do not mention a prior or later statistic.', fr: 'Pose une question seulement sur l’étape courante; ne mentionne aucune statistique antérieure ou ultérieure.' },
  wrong_numeric_attempt_praise: { en: 'Do not praise the incorrect number; ask for a smaller calculation.', fr: 'Ne félicite pas le nombre incorrect; demande un calcul plus petit.' },
  unsupported_contiguous_numeric_range: { en: 'Use only the exact listed data values; do not invent a consecutive range.', fr: 'Utilise seulement les données exactes de la liste; n’invente pas une suite consécutive.' },
  repeated_ineffective_tutor_request: { en: 'Change representation and ask one smaller, different calculation.', fr: 'Change de représentation et demande un calcul plus petit et différent.' },
  unfocused_active_step_prompt: { en: 'Make the question explicitly about the current operation.', fr: 'Formule une question explicitement liée à l’opération courante.' },
  premastery_reply_without_question: { en: 'End with one question mark.', fr: 'Termine par un point d’interrogation.' },
  latex_in_reply: { en: 'Use plain Unicode math with no dollar signs or backslashes.', fr: 'Utilise du texte Unicode simple, sans signe $ ni barre oblique inverse.' },
});

export function buildTutorGuardRepairPrompt({
  locale = DEFAULT_LOCALE,
  activeStepId = null,
  failureCodes = [],
  focusTermGroups = [],
} = {}) {
  const step = activeStepId ? humanizeConceptId(activeStepId, locale) : (locale === 'fr' ? 'étape courante' : 'current step');
  const actions = [...new Set(failureCodes.map(code => GUARD_REPAIR_ACTIONS[code]?.[locale] || GUARD_REPAIR_ACTIONS[code]?.en).filter(Boolean))];
  const localeRules = locale === 'fr'
    ? [
      'Réponds uniquement en français québécois.',
      `Étape courante : ${step}.`,
      'Retourne uniquement UNE courte question socratique de 24 mots ou moins, terminée par « ? ».',
      'Ne félicite pas, ne confirme aucune réponse et ne donne aucun résultat.',
      'Utilise du texte Unicode simple : aucun signe $, aucune barre oblique inverse, aucun LaTeX.',
    ]
    : [
      'Respond only in English.',
      `Current step: ${step}.`,
      'Return ONLY ONE short Socratic question of 24 words or fewer, ending with "?".',
      'Do not praise, confirm any answer, or state any result.',
      'Use plain Unicode text: no dollar signs, backslashes, or LaTeX.',
    ];
  const focusRule = focusTermGroups.length > 0
    ? (locale === 'fr'
      ? `La question doit utiliser au moins un terme de chaque groupe : ${focusTermGroups.map(group => `[${group.join(' / ')}]`).join(', ')}.`
      : `The question must use at least one term from each group: ${focusTermGroups.map(group => `[${group.join(' / ')}]`).join(', ')}.`)
    : null;
  return [
    'MAESTRO GUARD REPAIR:',
    `Issues to fix: ${failureCodes.map(code => code.replace(/_/g, ' ')).join(', ') || 'response contract'}`,
    ...localeRules,
    focusRule,
    ...actions.map(action => `- ${action}`),
  ].filter(Boolean).join('\n');
}
