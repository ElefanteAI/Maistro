import { pick, pickArray, DEFAULT_LOCALE } from './i18n.js';
import { getNextBlockedConcept, humanizeConceptId } from './session-progress.js';
import { teachingOperation } from './recovery-action.js';
import { studentMoveNeedsSupport } from './student-move-classifier.js';
import { evidenceValidationSpecs } from './evidence-validator-registry.js';
import { scopedQuantityComponents } from './concept-evaluator.js';
import { boundSolutionPathEntries } from './solution-completion.js';

function truthy(value) {
  return ['1', 'true', 'on', 'yes'].includes(String(value || '').trim().toLowerCase());
}

function explicitlyOff(value) {
  return ['0', 'false', 'off', 'no'].includes(String(value || '').trim().toLowerCase());
}

function pushUnique(list, value) {
  const text = String(value || '').trim();
  if (text && !list.includes(text)) list.push(text);
}

function localized(field, locale) {
  return pick(field, locale).value || '';
}

function conceptOrder(cart) {
  return cart?.concept_order || Object.keys(cart?.concepts || {});
}

const STRATEGY_TOKEN_STOP = new Set([
  'sets', 'set', 'up', 'path', 'identifies', 'finds',
  'calculates', 'computes', 'compares', 'totals', 'understands',
  'applies', 'recalls', 'uses', 'writes', 'solves', 'for', 'the',
]);

function normalizeStrategyText(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function activeStrategyTokens(activeStepId) {
  return String(activeStepId || '')
    .toLowerCase()
    .split(/_+/)
    .filter((token) => token && !STRATEGY_TOKEN_STOP.has(token));
}

function strategyLineScore(line, activeStepId) {
  const normalized = normalizeStrategyText(line);
  const tokens = activeStrategyTokens(activeStepId);
  if (!normalized || !tokens.length) return 0;
  let score = 0;
  for (const token of tokens) {
    if (new RegExp(`\\b${token}\\b`, 'i').test(normalized)) score += 1;
  }
  if (tokens.every((token) => new RegExp(`\\b${token}\\b`, 'i').test(normalized))) score += 4;
  const areaTarget = String(activeStepId || '').toLowerCase().match(/area_([a-z0-9]+)/)?.[1];
  if (areaTarget && new RegExp(`\\barea\\s+${areaTarget}\\b`, 'i').test(normalized)) score += 4;
  const sumTarget = String(activeStepId || '').toLowerCase().match(/sum_group_([0-9]+)/)?.[1];
  if (sumTarget && new RegExp(`\\bsum\\s+group\\s+${sumTarget}\\b`, 'i').test(normalized)) score += 6;
  return score;
}

export function tutorBriefEnabled(options = {}) {
  if (options.forceTutorBrief === true) return true;
  if (options.forceTutorBrief === false) return false;
  if (explicitlyOff(process.env.MAESTRO_TUTOR_BRIEF)) return false;
  return true;
}

function completedStepLabels(cart, session, locale) {
  return conceptOrder(cart)
    .filter((id) => session?.conceptStates?.[id] === 'LIT')
    .map((id) => humanizeConceptId(id, locale));
}

function selectStrategySlice(cart, activeStepId, locale) {
  const path = Array.isArray(cart?.solution_path) ? cart.solution_path : [];
  if (!path.length || !activeStepId) return [];
  const boundary = pickArray(cart?.concepts?.[activeStepId]?.prompt_boundary?.blocked_terms, locale).value || [];
  const inScope = line => !boundary.some(term => new RegExp(`(?<![\\p{L}\\p{N}])${String(term).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'iu').test(line));

  let bestIndex = -1;
  let bestScore = 0;
  for (let index = 0; index < path.length; index += 1) {
    if (!inScope(localized(path[index], locale))) continue;
    const score = strategyLineScore(localized(path[index], DEFAULT_LOCALE), activeStepId);
    if (score > bestScore) {
      bestIndex = index;
      bestScore = score;
    }
  }
  if (bestIndex >= 0) {
    return [localized(path[bestIndex], locale)].filter(Boolean);
  }

  const order = conceptOrder(cart);
  const activeIndex = Math.max(0, order.indexOf(activeStepId));
  const linesPerConcept = path.length / Math.max(1, order.length);
  const start = Math.min(path.length - 1, Math.floor(activeIndex * linesPerConcept));
  const count = linesPerConcept >= 1.5 ? 2 : 1;

  const slice = path
    .slice(start, start + count)
    .map((line) => localized(line, locale))
    .filter(line => line && inScope(line));
  // A heuristic match in a solution path is not authority to cross a boundary.
  return slice.length ? slice : [localized(cart?.concepts?.[activeStepId]?.recovery_scaffold, locale)].filter(Boolean);
}

function misconceptionWatch(concept, locale) {
  const raw = concept?.misconceptions;
  if (!raw || typeof raw !== 'object') return [];
  const lines = [];
  for (const [key, value] of Object.entries(raw)) {
    const reply = localized(value, locale) || String(value || '');
    pushUnique(lines, `${key}: ${reply}`);
  }
  return lines.slice(0, 4);
}

function describeQuantities(ledger) {
  const quantities = ledger?.quantities || {};
  return Object.entries(quantities)
    .filter(([, entry]) => entry?.status === 'numeric' && entry.value != null)
    .map(([key, entry]) => `${key} = ${entry.value}`)
    .slice(-8);
}

function hasQuantity(ledger, key) {
  return Boolean(ledger?.quantities?.[String(key || '').toLowerCase()]);
}

function shortStepLabel(activeStepId, locale) {
  return humanizeConceptId(activeStepId, locale).replace(/\s+/g, ' ').trim();
}

function startsWithAny(text, prefixes) {
  return prefixes.some((prefix) => text.startsWith(prefix));
}

function typeGoalOperation(questionType, locale) {
  const fr = locale === 'fr';
  const type = String(questionType || '').toLowerCase();
  if (type === 'statistics') {
    return fr
      ? 'identifier la statistique ou la comparaison a verifier'
      : 'identify the statistic or comparison to verify';
  }
  if (type === 'linear_relations') {
    return fr
      ? 'identifier les variables, le taux ou les intercepts necessaires'
      : 'identify the variables, rate, or intercepts needed';
  }
  if (type === 'trigonometry') {
    return fr
      ? 'nommer les cotes et angles pertinents avant de choisir le rapport'
      : 'name the relevant sides and angles before choosing the ratio';
  }
  if (type === 'geometry') {
    return fr
      ? 'nommer les donnees de la figure et la formule utile'
      : 'name the figure facts and the useful formula';
  }
  if (type === 'algebra' || type === 'composite') {
    return fr
      ? 'nommer la relation algebrique ou la strategie de manipulation'
      : 'name the algebraic relationship or manipulation strategy';
  }
  return fr
    ? 'nommer le but mathematique de cette etape'
    : 'name the mathematical goal of this step';
}

function verbTemplateOperation(activeStepId, cart, locale) {
  const fr = locale === 'fr';
  const id = String(activeStepId || '').toLowerCase();
  const label = shortStepLabel(activeStepId, locale);
  const questionType = cart?.question_type;

  if (startsWithAny(id, ['understands', 'knows', 'recalls'])) {
    return typeGoalOperation(questionType, locale);
  }
  if (startsWithAny(id, ['sets', 'set_'])) {
    return fr ? `ecrire la relation pour ${label}` : `write the relationship for ${label}`;
  }
  if (startsWithAny(id, ['writes'])) {
    return fr ? `ecrire l expression pour ${label}` : `write the expression for ${label}`;
  }
  if (startsWithAny(id, ['isolates'])) {
    return fr ? `isoler la variable dans ${label}` : `isolate the variable for ${label}`;
  }
  if (startsWithAny(id, ['expands', 'distributes', 'multiplies'])) {
    return fr ? `developper ou distribuer pour ${label}` : `expand or distribute for ${label}`;
  }
  if (startsWithAny(id, ['performs'])) {
    return fr ? `effectuer l operation pour ${label}` : `perform the operation for ${label}`;
  }
  if (startsWithAny(id, ['converts'])) {
    return fr ? `convertir l expression pour ${label}` : `convert the expression for ${label}`;
  }
  if (startsWithAny(id, ['cancels'])) {
    return fr ? `annuler les facteurs communs pour ${label}` : `cancel the common factors for ${label}`;
  }
  if (startsWithAny(id, ['substitutes'])) {
    return fr ? `remplacer par les valeurs connues pour ${label}` : `substitute the known values for ${label}`;
  }
  if (startsWithAny(id, ['simplifies', 'collects', 'combines'])) {
    return fr ? `reduire les termes pour ${label}` : `combine like terms for ${label}`;
  }
  if (startsWithAny(id, ['factors'])) {
    return fr ? `factoriser l expression pour ${label}` : `factor the expression for ${label}`;
  }
  if (startsWithAny(id, ['solves'])) {
    return fr ? `resoudre l equation pour ${label}` : `solve the equation for ${label}`;
  }
  if (startsWithAny(id, ['computes', 'calculates', 'finds', 'determines', 'measures', 'counts'])) {
    return fr ? `calculer la valeur pour ${label}` : `calculate the value for ${label}`;
  }
  if (startsWithAny(id, ['creates'])) {
    return fr ? `creer l equation pour ${label}` : `create the equation for ${label}`;
  }
  if (startsWithAny(id, ['forms'])) {
    return fr ? `former l equation pour ${label}` : `form the equation for ${label}`;
  }
  if (startsWithAny(id, ['builds'])) {
    return fr ? `construire la relation pour ${label}` : `build the relationship for ${label}`;
  }
  if (startsWithAny(id, ['applies'])) {
    return fr ? `appliquer la formule pour ${label}` : `apply the formula for ${label}`;
  }
  if (startsWithAny(id, ['checks', 'tests', 'assesses'])) {
    return fr ? `verifier la condition pour ${label}` : `check the condition for ${label}`;
  }
  if (startsWithAny(id, ['compares', 'orders'])) {
    return fr ? `comparer les valeurs pour ${label}` : `compare the values for ${label}`;
  }
  if (startsWithAny(id, ['rejects'])) {
    return fr ? `verifier pourquoi rejeter ${label}` : `verify why to reject ${label}`;
  }
  if (startsWithAny(id, ['subtracts'])) {
    return fr ? `soustraire la quantite demandee pour ${label}` : `subtract the required quantity for ${label}`;
  }
  if (startsWithAny(id, ['interprets'])) {
    return fr ? `interpreter les valeurs pour ${label}` : `interpret the values for ${label}`;
  }
  if (startsWithAny(id, ['identifies', 'selects', 'states', 'assigns'])) {
    return fr ? `choisir la conclusion pour ${label}` : `choose the conclusion for ${label}`;
  }
  if (startsWithAny(id, ['recognizes'])) {
    return fr ? `reconnaitre la structure pour ${label}` : `recognize the structure for ${label}`;
  }
  if (startsWithAny(id, ['replaces'])) {
    return fr ? `remplacer l expression pour ${label}` : `replace the expression for ${label}`;
  }
  if (startsWithAny(id, ['tracks', 'completes'])) {
    return fr ? `continuer le suivi numerique pour ${label}` : `continue the numeric tracking for ${label}`;
  }
  if (startsWithAny(id, ['rounds'])) {
    return fr ? `arrondir la valeur pour ${label}` : `round the value for ${label}`;
  }
  if (startsWithAny(id, ['scales'])) {
    return fr ? `multiplier par le facteur demande pour ${label}` : `scale by the required factor for ${label}`;
  }
  if (startsWithAny(id, ['perpendicular_slope'])) {
    return fr ? `trouver la pente perpendiculaire pour ${label}` : `find the perpendicular slope for ${label}`;
  }
  if (startsWithAny(id, ['slope_'])) {
    return fr ? `calculer la pente pour ${label}` : `calculate the slope for ${label}`;
  }
  if (startsWithAny(id, ['equation_'])) {
    return fr ? `ecrire l equation pour ${label}` : `write the equation for ${label}`;
  }
  if (startsWithAny(id, ['intersection_'])) {
    return fr ? `calculer le point d intersection pour ${label}` : `calculate the intersection point for ${label}`;
  }
  if (startsWithAny(id, ['shows'])) {
    return fr ? `justifier l egalite pour ${label}` : `justify the equality for ${label}`;
  }
  if (startsWithAny(id, ['parallelogram_criterion'])) {
    return fr ? `appliquer le critere du parallelogramme pour ${label}` : `apply the parallelogram criterion for ${label}`;
  }
  if (startsWithAny(id, ['conclusion', 'concludes'])) {
    return fr ? `formuler la conclusion pour ${label}` : `state the conclusion for ${label}`;
  }

  return fr ? `cibler ${label}` : `target ${label}`;
}

function deriveNextOperation(activeStepId, concept, ledger, locale, cart) {
  const fr = locale === 'fr';
  const id = String(activeStepId || '').toLowerCase();
  const formula = localized(concept?.formula_explanation, 'en').toLowerCase();
  const description = humanizeConceptId(activeStepId, locale);
  const validations = evidenceValidationSpecs(concept);

  if ((id.includes('height') || formula.includes('h\u00b2') || formula.includes('h^2')) && hasQuantity(ledger, 'h2') && !hasQuantity(ledger, 'h')) {
    return fr
      ? 'prendre la racine carree de h^2 pour obtenir h'
      : 'take the square root of h^2 to get h';
  }

  if (id.includes('area') || /\barea\b/.test(formula)) {
    if (ledger?.last_relation === 'area_formula') {
      return fr
        ? 'evaluer numeriquement la formule d aire'
        : 'evaluate the area formula numerically';
    }
    return fr
      ? 'mettre les valeurs connues dans la formule d aire'
      : 'substitute the known values into the area formula';
  }

  if (validations.some(spec => spec.type === 'sine_law')) {
    return fr
      ? 'verifier les paires cote-angle de la loi des sinus'
      : 'check the side-angle pairs for the sine-law proportion';
  }

  const trigRatio = validations.find(spec => spec.type === 'trig_ratio');
  if (trigRatio) {
    const fn = String(trigRatio.fn || 'trig').toLowerCase();
    const sideRelation = fn === 'sin'
      ? (fr ? 'cote oppose/hypotenuse' : 'opposite/hypotenuse sides')
      : fn === 'cos'
        ? (fr ? 'cote adjacent/hypotenuse' : 'adjacent/hypotenuse sides')
        : fn === 'tan'
          ? (fr ? 'cotes oppose/adjacent' : 'opposite/adjacent sides')
          : (fr ? 'bons cotes' : 'correct sides');
    if (concept?.numeric_validation && concept?.llm_judge_requires_evidence === true) {
      return fr
        ? `demander a l eleve d ecrire le rapport ${fn} avec les ${sideRelation}, puis de calculer la valeur numerique`
        : `ask the student to write the ${fn} ratio with the correct ${sideRelation}, then compute the numeric value`;
    }
    return fr
      ? `ecrire le rapport ${fn} avec les ${sideRelation}`
      : `write the ${fn} ratio with the correct ${sideRelation}`;
  }

  if (concept?.numeric_validation) {
    return fr
      ? `obtenir une valeur numerique pour ${description}`
      : `get a numeric value for ${description}`;
  }

  return verbTemplateOperation(activeStepId, cart, locale);
}

function forbidList(completed, ledger) {
  const forbid = [];
  for (const step of completed.slice(-6)) pushUnique(forbid, `redo ${step}`);
  if (ledger?.last_relation === 'pythagorean' && hasQuantity(ledger, 'h2')) {
    pushUnique(forbid, 'repeat the offset setup');
  }
  if (ledger?.last_relation === 'area_formula') {
    pushUnique(forbid, 'ask for the area formula again');
  }
  for (const item of ledger?.demonstrated || []) pushUnique(forbid, `ask again for ${item}`);
  return forbid.slice(-8);
}

function responseContract(locale) {
  if (locale === 'fr') {
    return {
      ask_one_question: true,
      max_micro_moves: 1,
      plain_math_only: true,
      no_final_answer: true,
      no_internal_terms: ['concept IDs', 'LIT', 'BLOCKED', 'UNLIT', 'concept_eval'],
      repair_on_guard_reject: 'retry with the guard reason; do not dump cartridge scaffold text',
    };
  }
  return {
    ask_one_question: true,
    max_micro_moves: 1,
    plain_math_only: true,
    no_final_answer: true,
    no_internal_terms: ['concept IDs', 'LIT', 'BLOCKED', 'UNLIT', 'concept_eval'],
    repair_on_guard_reject: 'retry with the guard reason; do not dump cartridge scaffold text',
  };
}

// Typed comparison proofs reuse the same component index space ([left, right])
// as quantity_claims claim indices; project both into one claims array.
function componentClaimsOf(spec) {
  if (!spec) return [];
  if (Array.isArray(spec.claims)) return spec.claims;
  if (spec.type === 'quantity_comparison') return [spec.left, spec.right].filter(Boolean);
  return [];
}

export function buildTutorBrief(cart, session, ledger = {}, options = {}) {
  const locale = options.locale || DEFAULT_LOCALE;
  const [derivedActiveId] = getNextBlockedConcept(cart, session);
  const activeStepId = options.activeStepId || derivedActiveId;
  const concept = activeStepId ? cart?.concepts?.[activeStepId] : null;
  const completed = completedStepLabels(cart, session, locale);
  const leakage = pickArray(cart?.guardrails?.leakage_patterns, locale).value || [];
  const needsSupport = studentMoveNeedsSupport(options.studentMove, options.attempt);
  const operation = needsSupport ? teachingOperation(cart, session, activeStepId, locale) : '';
  const requestedExplanation = options.studentMove?.meta?.explanation_request;
  const requestedStrategy = options.studentMove?.meta?.strategy_request;
  const componentProof = scopedQuantityComponents(cart, session, activeStepId, options.latestMessage || '', locale)[0];
  const missingComponents = componentProof
    ? componentClaimsOf(componentProof.spec).filter((_, index) => componentProof.states[index] !== 'verified')
    : [];
  const componentTask = missingComponents.length
    ? (locale === 'fr'
      ? `aider sur une seule quantité encore à établir (${missingComponents.map(claim => claim.aliases.join(' / ')).join('; ')}); conserver les quantités déjà démontrées sans demander de les répéter`
      : `help with one still-unproven quantity (${missingComponents.map(claim => claim.aliases.join(' / ')).join('; ')}); retain the demonstrated quantities without asking for them again`)
    : '';
  const nextOperation = options.attempt?.kind === 'unverified_task'
    ? (locale === 'fr'
      ? 'clarifier ta propre question avec les données du problème et un calcul ou une quantité précise; ne pas juger la réponse ambiguë ni demander de répéter la solution'
      : 'clarify your own question using source facts and one precise calculation or named quantity; do not judge the ambiguous answer or ask the learner to repeat the solution')
    : requestedStrategy
    ? (locale === 'fr'
      ? 'répondre à la méthode, à l’explication ou à la représentation demandée par l’élève; proposer ensuite au plus un petit calcul utile, sans remplacer sa demande par l’ancien exercice'
      : 'address the requested method, explanation, or representation; then offer at most one useful small calculation without replacing the request with the prior task')
    : requestedExplanation
      ? (locale === 'fr'
        ? 'expliquer précisément l’idée ou la notation demandée par l’élève, puis vérifier une petite partie de cette explication; ne pas répéter simplement le calcul précédent'
        : 'explain the specific idea or notation the learner asked about, then check one small part of that explanation; do not simply repeat the previous calculation')
    : componentTask
    ? componentTask
    : operation
    ? (locale === 'fr'
      ? `expliquer comment commencer ${operation}, avec une représentation différente si la question précédente n’a pas aidé; demander seulement une petite partie manquante`
      : `explain how to begin ${operation}, using a different representation if the last question did not help; ask only one small missing part`)
    : deriveNextOperation(activeStepId, concept, ledger, locale, cart);

  const blockedTerms = pickArray(concept?.prompt_boundary?.blocked_terms, locale).value || [];
  const inPromptScope = text => !blockedTerms.some(term => new RegExp(
    `(?<![\\p{L}\\p{N}])${String(term).replace(/[.*+?^${}()|[\\]\\\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'iu',
  ).test(text));
  const boundPath = boundSolutionPathEntries(cart, activeStepId, locale).filter(entry => inPromptScope(entry.text));
  const strategySlice = needsSupport ? [] : (boundPath.length
    ? boundPath.map(entry => entry.text)
    : selectStrategySlice(cart, activeStepId, locale));
  return {
    locale,
    question_id: cart?.question_id || cart?.id || null,
    question_type: cart?.question_type || null,
    active_step_id: activeStepId,
    active_step_label: activeStepId ? humanizeConceptId(activeStepId, locale) : null,
    active_step_description: localized(concept?.description, locale),
    problem_text: localized(cart?.problem_text, locale),
    diagram_facts: localized(cart?.diagram?.description, locale),
    strategy_slice: strategySlice,
    strategy_slice_source_ids: boundPath.length && !needsSupport ? boundPath.map(entry => entry.source_id) : [],
    formula_hint: localized(concept?.formula_explanation, locale),
    completed_steps: completed,
    prior_evidence: [
      ...(componentClaimsOf(componentProof?.spec).flatMap((claim, index) => componentProof.states[index] === 'verified'
        ? [`${claim.aliases.join(' / ')} = ${claim.expected}`] : []) || []),
      ...describeQuantities(ledger),
      ...(ledger?.demonstrated || []).slice(-6),
    ],
    next_operation: nextOperation,
    forbid: forbidList(completed, ledger),
    misconceptions_watch: misconceptionWatch(concept, locale),
    leakage_guardrails: leakage.slice(0, 6),
    depth_budget: options.depthBudget || (options.studentMove?.class === 'idle' ? 1 : 1),
    response_contract: responseContract(locale),
  };
}

function linesForBlock(title, values) {
  const arr = Array.isArray(values) ? values.filter(Boolean) : [];
  if (!arr.length) return '';
  return `${title}:\n${arr.map((value) => `- ${value}`).join('\n')}\n`;
}

export function formatTutorBriefForPrompt(brief) {
  if (!brief) return '';
  const contract = brief.response_contract || {};
  return [
    'TUTOR BRIEF (hidden from student):',
    `Question: ${brief.question_id || '(unknown)'} (${brief.question_type || 'unknown'})`,
    `Active step: ${brief.active_step_label || '(complete)'}`,
    brief.active_step_label ? `Step meaning: ${brief.active_step_label}` : '',
    `Next operation: ${brief.next_operation || 'ask one grounded question'}`,
    `Depth budget: ${brief.depth_budget || 1} micro-move`,
    'Response contract:',
    `- Ask one question: ${contract.ask_one_question === true ? 'yes' : 'no'}`,
    `- Max micro-moves: ${contract.max_micro_moves || 1}`,
    `- Plain math only: ${contract.plain_math_only === true ? 'yes' : 'no'}`,
    `- No final answer: ${contract.no_final_answer === true ? 'yes' : 'no'}`,
    linesForBlock('Strategy slice for current step only', brief.strategy_slice),
    linesForBlock('Prior student evidence', brief.prior_evidence),
    linesForBlock('Do not repeat', brief.forbid),
    // Solved corrections and future-answer patterns are validator references,
    // not teaching actions or established student knowledge.
  ]
    .filter(Boolean)
    .join('\n')
    .trim();
}
