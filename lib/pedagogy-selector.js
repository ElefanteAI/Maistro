import { pick, DEFAULT_LOCALE } from './i18n.js';
import { humanizeConceptId } from './session-progress.js';
import {
  recordDeterministicEmit,
  shouldEscalateDeterministicToTutor,
} from './pedagogy-contract.js';
import { buildProportionComputeNudge, sanitizeFormulaForNudge } from './step-templates.js';

/**
 * Tier 0–1 idle scaffold — one focus question, never full recovery_scaffold dump.
 */
export function composeTierScaffoldReply(cart, conceptId, locale = DEFAULT_LOCALE, options = {}) {
  const tier = Number(options.tier) || 0;
  if (tier > 1) return null;
  const micro = buildMicroGapReply(cart, conceptId, locale, { kind: options.kind || 'partial' });
  if (!micro) return null;
  const prefix = String(options.prefix || '').trim();
  return prefix ? [prefix, micro].filter(Boolean).join('\n\n') : micro;
}

function expressionFromFormula(formula) {
  const lines = String(formula || '')
    .split(/\n+/)
    .map(line => line.replace(/←.*$/, '').trim())
    .filter(Boolean);
  for (const line of lines) {
    if (/^=/.test(line)) continue;
    const candidate = line
      .split(':')[0]
      .split('=')[0]
      .replace(/\bProduct\b.*$/i, '')
      .trim();
    if (!candidate || candidate.length > 60) continue;
    if (/[0-9x²^+\-−]/i.test(candidate)) return candidate;
  }
  return '';
}

function focusedQuestionForStep(conceptId, formula, locale = DEFAULT_LOCALE, concept = null) {
  const id = String(conceptId || '').toLowerCase();
  const fr = locale === 'fr';
  if (concept?.rational_form_validation?.type === 'factored_fraction') {
    const label = String(concept.rational_form_validation.label || '').trim();
    if (label) {
      return fr
        ? `Quelle est ${label} comme une seule fraction factorisee simplifiee ?`
        : `What is ${label} as one simplified factored fraction?`;
    }
    return fr
      ? 'Quelle est la fraction factorisee simplifiee complete ?'
      : 'What is the complete simplified factored fraction?';
  }
  if (/^simplif/.test(id)) {
    const suffix = id.match(/^simplif(?:y|ies)?_?([a-z])\b/i)?.[1];
    const label = suffix ? suffix.toUpperCase() : '';
    if (label) {
      return fr
        ? `Quelle est ${label} sous forme simplifiee ?`
        : `What is ${label} in simplified form?`;
    }
    return fr
      ? 'Quelle est l expression simplifiee ?'
      : 'What is the simplified expression?';
  }
  if (/^factors?/.test(id)) {
    const expression = expressionFromFormula(formula);
    if (expression) {
      return fr
        ? `Quelle est la forme factorisee complete de ${expression} ?`
        : `What is the complete factored form of ${expression}?`;
    }
    return fr
      ? 'Quelle est la forme factorisee complete de cette expression ?'
      : 'What is the complete factored form for this expression?';
  }
  if (/^cancels?/.test(id)) {
    return fr
      ? 'Quels facteurs communs s annulent, et quelle fraction reste ?'
      : 'Which common factors cancel, and what remaining fraction is left?';
  }
  return '';
}

/**
 * Micro-gap: one line from concept metadata — never full recovery_scaffold checkpoint.
 */
export function buildMicroGapReply(cart, conceptId, locale = DEFAULT_LOCALE, options = {}) {
  const concept = cart?.concepts?.[conceptId];
  if (!concept) return null;
  const kind = options.kind || 'partial';
  const formula = pick(concept.formula_explanation, locale).value || '';
  const stepLabel = humanizeConceptId(conceptId, locale);
  const fr = locale === 'fr';
  const id = String(conceptId || '').toLowerCase();

  const stepLine = fr
    ? `On travaille sur : **${stepLabel}**.`
    : `We are working on: **${stepLabel}**.`;

  if (/^factors?/.test(id)) {
    const prompt = focusedQuestionForStep(conceptId, formula, locale, concept);
    return [stepLine, prompt].filter(Boolean).join('\n\n');
  }

  if (/^cancels?/.test(id)) {
    const prompt = focusedQuestionForStep(conceptId, formula, locale, concept);
    return [stepLine, prompt].filter(Boolean).join('\n\n');
  }

  if (concept?.rational_form_validation?.type === 'factored_fraction') {
    const prompt = focusedQuestionForStep(conceptId, formula, locale, concept);
    const hint = fr
      ? 'Apres avoir annule le facteur commun, garde le numerateur restant entierement factorise.'
      : 'After cancelling the common factor, keep the remaining numerator fully factored.';
    return [stepLine, hint, prompt].filter(Boolean).join('\n\n');
  }

  if (/^simplif/.test(id)) {
    const prompt = focusedQuestionForStep(conceptId, formula, locale, concept);
    const hint = fr
      ? 'Ecris l expression simplifiee elle-meme avant de passer a la suite.'
      : 'Write the simplified expression itself before moving on.';
    return [stepLine, hint, prompt].filter(Boolean).join('\n\n');
  }

  if (/^solves?/.test(id)) {
    const prompt = fr
      ? 'Isole la variable et donne sa valeur finale.'
      : 'Isolate the variable and give the final value.';
    return [stepLine, prompt].filter(Boolean).join('\n\n');
  }

  if (kind === 'upstream_proportion' || kind === 'proportion_setup') {
    // Prefer clean compute nudge (no "working on" prefix) for valid math setup; production clean feedback
    const nudge = buildProportionComputeNudge(cart, conceptId, locale);
    if (nudge) return nudge;
    const prompt = fr
      ? 'Tu as la bonne mise en place — calcule maintenant la valeur numérique pour cette étape.'
      : 'You have the right setup — now compute the numeric value for this step.';
    const safeFormula = (typeof sanitizeFormulaForNudge === 'function' ? sanitizeFormulaForNudge(formula) : formula);
    return [safeFormula, prompt].filter(Boolean).join('\n\n');
  }

  if (kind === 'math_attempt') {
    const prompt = fr
      ? 'Tu es sur la bonne piste. Écris une seule ligne : proportion ou valeur.'
      : 'You are on the right track. Write one line: a proportion or one value.';
    return [stepLine, formula, prompt].filter(Boolean).join('\n\n');
  }

  const prompt = fr
    ? 'Quelle est la prochaine ligne que tu peux écrire?'
    : 'What is the next line you can write?';
  return [stepLine, formula, prompt].filter(Boolean).join('\n\n');
}

/**
 * Wrap interceptor output — slim correction without stacking recovery_scaffold.
 */
export function buildSlimInterceptorReply(cart, concept, conceptId, rawFeedback, locale = DEFAULT_LOCALE, options = {}) {
  const correction = String(rawFeedback || '').trim();
  if (!correction) return correction;
  const stepLabel = humanizeConceptId(conceptId, locale);
  const fr = locale === 'fr';
  const stepLine = fr
    ? `On travaille sur : **${stepLabel}**.`
    : `We are working on: **${stepLabel}**.`;
  const bridge = fr ? 'Vérifions une idée :' : "Let's check one idea:";
  const formula = pick(concept?.formula_explanation, locale).value || '';
  const numericCorrectionQuestion = options.kind === 'numeric_mismatch'
    ? (fr
      ? 'Avec cette correction, quel résultat complet peux-tu écrire pour cette étape?'
      : 'Using that correction, what complete result can you write for this step?')
    : null;
  const question = numericCorrectionQuestion
    || focusedQuestionForStep(conceptId, formula, locale, concept)
    || (fr ? 'Quelle est ta prochaine ligne?' : 'What is your next line?');
  if (options.partial) {
    return buildMicroGapReply(cart, conceptId, locale, { kind: options.kind });
  }
  return [stepLine, bridge, correction, question].filter(Boolean).join('\n\n');
}

/**
 * Apply repeat guard and session emit tracking for any deterministic reply.
 */
export function gateDeterministicReply(session, stepId, reply) {
  if (!reply || !stepId) return { allow: true, reply };
  if (shouldEscalateDeterministicToTutor(session, stepId, reply)) {
    return { allow: false, reply, escalate: true };
  }
  recordDeterministicEmit(session, stepId, reply);
  return { allow: true, reply };
}
