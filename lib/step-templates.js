import { pick, DEFAULT_LOCALE } from './i18n.js';
import { extractNumericValues } from './matching.js';
import { sineLawSetupEvidence, trigRatioSetupEvidence, productFormulaEvidence, solveRelationEvidence } from './proportion-evidence.js';
import { shouldOfferProportionTemplate } from './reply-routing-policy.js';
import { evidenceRequiresNumeric } from './concept-evidence.js';

export function messageHasProportionForStep(concept, message) {
  if (!concept) return false;
  const spec = concept.proportion_validation;
  if (!spec?.type) return false;
  if (spec.type === 'sine_law') return sineLawSetupEvidence(message, spec.pairs);
  if (spec.type === 'trig_ratio') return trigRatioSetupEvidence(message, spec);
  // generalized for product_formula, solve_relation etc via proportion match
  if (['product_formula', 'solve_relation'].includes(spec.type)) {
    return productFormulaEvidence(message, spec) || solveRelationEvidence(message, spec);
  }
  return false;
}

/** Prior-step proportion setup on the active numeric step (e.g. computes_sin_d after sets_angle_d_sine_law). */
export function messageHasUpstreamProportionSetup(cart, conceptId, message) {
  const order = cart?.concept_order || Object.keys(cart?.concepts || {});
  const idx = order.indexOf(conceptId);
  if (idx <= 0) return false;
  for (let i = 0; i < idx; i++) {
    const upstream = cart.concepts?.[order[i]];
    if (upstream?.proportion_validation && messageHasProportionForStep(upstream, message)) {
      return true;
    }
  }
  return false;
}

/**
 * Cartridge-first reply when active step has proportion_validation but student has not set it up.
 * Driven by concept.proportion_validation.type + reply-routing policy (not question id).
 */
export function shouldPreferCartridgeTemplate(concept, message, options = {}) {
  const locale = options.locale || DEFAULT_LOCALE;
  const studentMove = options.studentMove || { class: 'productive' };
  if (concept?.force_cartridge_template) {
    if (messageHasProportionForStep(concept, message)) return false; // structural setup overrides force to avoid leak
    return Boolean(
      pick(concept.recovery_scaffold, locale).value
      || pick(concept.formula_explanation, locale).value
    );
  }
  if (!shouldOfferProportionTemplate(studentMove, message, locale)) return false;
  if (!concept?.proportion_validation?.type) return false;
  if (messageHasProportionForStep(concept, message)) return false;
  return ['sine_law', 'trig_ratio'].includes(concept.proportion_validation.type);
}

export function buildCartridgeTemplateReply(cart, conceptId, locale = DEFAULT_LOCALE) {
  const concept = cart?.concepts?.[conceptId];
  if (!concept) return null;

  const recovery = pick(concept.recovery_scaffold, locale).value || '';
  const formula = pick(concept.formula_explanation, locale).value || '';
  const type = concept.proportion_validation?.type;

  const hasDiagram = cart?.diagram_visible !== false && Boolean(
    pick(cart?.diagram?.description, locale).value
      || pick(cart?.diagram?.description, DEFAULT_LOCALE).value
      || cart?.diagram?.svg
      || cart?.diagram_path
  );
  const opener = hasDiagram
    ? (locale === 'fr'
      ? 'Restons sur cette étape — utilise le schéma du problème :'
      : 'Stay on this step — use the diagram givens:')
    : (locale === 'fr'
      ? 'Restons sur cette étape — utilise les données du problème :'
      : 'Stay on this step — use the problem givens:');

  if (recovery) {
    const includeFormula = concept.template_include_formula !== false;
    return [opener, recovery, includeFormula ? formula : ''].filter(Boolean).join('\n\n');
  }

  if (type === 'sine_law' && formula) {
    const prompt = locale === 'fr'
      ? 'Écris la proportion de la loi des sinus qui associe chaque côté à son angle opposé.'
      : 'Write the sine-law proportion that pairs each side with its opposite angle.';
    return [opener, formula, prompt].join('\n\n');
  }

  if (type === 'trig_ratio' && formula) {
    const prompt = locale === 'fr'
      ? 'Écris le rapport trigonométrique (sin, cos ou tan) pour ce triangle rectangle.'
      : 'Write the trig ratio (sin, cos, or tan) for this right triangle.';
    return [opener, formula, prompt].join('\n\n');
  }

  return null;
}

/** Proportion is set up but step still needs a numeric value (evidence_requires_numeric). */
export function shouldPreferComputeNudge(concept, message, cart = null, conceptId = null) {
  if (!concept || !evidenceRequiresNumeric(concept)) return false;
  const hasActiveContract = Boolean(concept.proportion_validation?.type);
  const hasSetup = messageHasProportionForStep(concept, message)
    || (!hasActiveContract && cart && conceptId && messageHasUpstreamProportionSetup(cart, conceptId, message));
  if (!hasSetup) return false;
  const expected = Number(concept.numeric_validation?.expected);
  const tol = Number(concept.numeric_validation?.tolerance ?? 0.5);
  if (!Number.isFinite(expected)) return false;
  return !extractNumericValues(message).some((v) => Math.abs(v - expected) <= tol);
}

export function sanitizeFormulaForNudge(formula) {
  if (!formula) return '';
  let f = String(formula);
  // This is a setup hint, not a worked solution. Keep the first authored
  // equation and any introduction. Later evaluation/continuation lines may
  // refer to a different quantity; removing their results loses that ownership.
  const lines = f.split(/\r?\n/);
  const setupIndex = lines.findIndex((line) => /[^=]\s*=\s*[^=]/u.test(line));
  if (setupIndex >= 0) f = lines.slice(0, setupIndex + 1).join('\n');
  // strip trailing computed numeric result e.g. ≈ 745.44 cm² or = 3 cm to avoid leaking answer on setup credit
  f = f.replace(/\s*≈\s*[\d.,\-+eE]+\s*(cm|cm²|m|°|deg|%|units)?[^\n]*$/im, '').trim();
  f = f.replace(/\s*=\s*[\d.,\-+eE]+\s*(cm|cm²|m)?\s*$/im, ' = [value to compute]');
  return f;
}

export function buildProportionComputeNudge(cart, conceptId, locale = DEFAULT_LOCALE) {
  const concept = cart?.concepts?.[conceptId];
  if (!concept) return null;
  const raw = pick(concept.formula_explanation, locale).value || '';
  const formula = sanitizeFormulaForNudge(raw);
  const prompt = locale === 'fr'
    ? 'Bonne mise en place — calcule maintenant la valeur numérique pour cette étape.'
    : 'Good setup — now compute the numeric value for this step.';
  return [formula, prompt].filter(Boolean).join('\n\n');
}

/**
 * Student used a lone sin/cos/tan ratio on a sine_law step — wrong tool class.
 * Bank-wide: driven by proportion_validation.type, not question id.
 */
export function buildWrongProportionToolReply(concept, locale = DEFAULT_LOCALE) {
  const type = concept?.proportion_validation?.type;
  if (type !== 'sine_law') return null;
  const recovery = pick(concept.recovery_scaffold, locale).value || '';
  const bridge = locale === 'fr'
    ? 'Cette étape utilise la loi des sinus : associe chaque côté à son angle opposé (pas un seul cos/sin isolé).'
    : 'This step uses the sine law: pair each side with its opposite angle (not a lone cos/sin ratio).';
  return [bridge, recovery].filter(Boolean).join('\n\n');
}

export function hasWrongProportionToolAttempt(concept, message) {
  const type = concept?.proportion_validation?.type;
  if (type !== 'sine_law') return false;
  if (messageHasProportionForStep(concept, message)) return false;
  const compact = String(message || '').toLowerCase();
  if (!/=/.test(compact) || !/\b(?:sin|cos|tan)\b/.test(compact)) return false;
  // cos/tan on a sine-law step is the wrong tool class.
  if (/\b(?:cos|tan)\s*\(/.test(compact)) return true;
  // Multi-term sine-law setup (ratio or solved form) is valid, not wrong-tool.
  if (sineLawSetupEvidence(message, concept.proportion_validation?.pairs || [])) return false;
  // Lone right-triangle ratio: sin(55)=BC/86 with no second pairing.
  return /\b(?:sin|cos|tan)\s*\([^)]+\)\s*=\s*[^*+\-]+?\/[^/]+/.test(compact);
}
