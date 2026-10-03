// Executable rectangle relationships. Coefficients and concept ownership come
// from the cartridge, never a question ID or a list of acceptable answers.
import { evaluateMathExpression, expressionEquivalentEvidence, equationEquivalentEvidence } from './algebraic-equivalence.js';
const gcd = (a, b) => b ? gcd(b, a % b) : a;
function rational(n, d = 1n) {
  n = BigInt(n); d = BigInt(d);
  if (!d) throw new Error('zero denominator');
  if (d < 0n) { n = -n; d = -d; }
  const divisor = gcd(n < 0n ? -n : n, d);
  return { n: n / divisor, d: d / divisor };
}
const add = (a,b) => rational(a.n*b.d+b.n*a.d,a.d*b.d);
const sub = (a,b) => rational(a.n*b.d-b.n*a.d,a.d*b.d);
const mul = (a,b) => rational(a.n*b.n,a.d*b.d);
const div = (a,b) => rational(a.n*b.d,a.d*b.n);
const str = a => a.d === 1n ? String(a.n) : `${a.n}/${a.d}`;
const number = a => Number(a.n)/Number(a.d);
const requiredRoles = ['other_side','perimeter_equation','expanded_equation','variable','area_substitution','area'];

export function rectangleModelError(cart) {
  const model = cart?.mathematical_model;
  if (model === undefined) return null;
  if (!model || model.kind !== 'rectangle_affine_sides_v1') return 'unsupported mathematical_model.kind';
  const keys = ['kind','variable','side_coefficient','area_coefficients','perimeter','concepts'];
  if (Object.keys(model).some(key => !keys.includes(key))) return 'unknown mathematical_model field';
  if (!/^[a-z]$/.test(model.variable)) return 'mathematical_model.variable must be one lower-case symbol';
  if (!Array.isArray(model.area_coefficients) || model.area_coefficients.length !== 2) return 'area_coefficients must be quadratic and linear coefficients';
  if (![model.side_coefficient, model.perimeter, ...model.area_coefficients].every(x => Number.isSafeInteger(x) && x > 0 && x <= 100000)) return 'positive bounded integer coefficients required';
  if (!model.concepts || requiredRoles.some(role => !cart.concepts?.[model.concepts[role]])) return 'mathematical_model requires existing concept owners';
  if (Object.keys(model.concepts).some(role => !requiredRoles.includes(role))) return 'unknown mathematical concept role';
  if (new Set(Object.values(model.concepts)).size !== requiredRoles.length) return 'mathematical concept roles must be distinct';
  try { if (number(rectangleValues(model).x) <= 0) return 'rectangle dimensions must be positive'; }
  catch { return 'invalid rectangle relationships'; }
  return null;
}

function rectangleValues(model) {
  const [quadratic,linear] = model.area_coefficients.map(x => rational(x));
  const side = rational(model.side_coefficient), perimeter = rational(model.perimeter), two = rational(2);
  const slope = div(quadratic,side), intercept = div(linear,side);
  const coefficient = mul(two,add(slope,side)), constant = mul(two,intercept);
  const x = div(sub(perimeter,constant),coefficient);
  const width = mul(side,x), lengthTerm = mul(slope,x), length = add(lengthTerm,intercept);
  const area = mul(width,length);
  // Independent route: use the given area polynomial, not the derived sides.
  if (str(area) !== str(add(mul(quadratic,mul(x,x)),mul(linear,x)))) throw new Error('inconsistent area routes');
  return {quadratic,linear,side,perimeter,slope,intercept,coefficient,constant,x,width,lengthTerm,length,area};
}

export function createRectangleWorkspace(cart, session, locale = 'en') {
  const model = cart?.mathematical_model;
  if (!model) return null;
  const error = rectangleModelError(cart);
  if (error) throw new Error(error);
  const v = rectangleValues(model), symbol = model.variable, fr = locale === 'fr';
  const lit = role => session?.conceptStates?.[model.concepts[role]] === 'LIT';
  const sideExpression = `${str(v.side)}*${symbol}`;
  const otherExpression = `${str(v.slope)}*${symbol}+${str(v.intercept)}`;
  const areaExpression = `${str(v.quadratic)}*${symbol}^2+${str(v.linear)}*${symbol}`;
  const known = { parameter: lit('variable') ? str(v.x) : null,
    known_side_expression: sideExpression, other_side_expression: lit('other_side') ? otherExpression : null,
    given_area_expression: areaExpression, given_perimeter: str(v.perimeter) };
  const actions = ['meaning'];
  if (!lit('other_side')) actions.push('divide_area');
  if (lit('other_side') && !lit('variable')) actions.push('perimeter');
  if (lit('variable')) actions.push('side_lengths','fraction_addition','fraction_units','area_routes');
  // Final numerical answers are not tool disclosures before mastery.
  if (lit('area')) actions.push('area_value');
  const labels = fr ? {parameter:'paramètre',width:'côté connu',length:'autre côté',area:'aire',perimeter:'périmètre'}
    : {parameter:'parameter',width:'given side',length:'other side',area:'area',perimeter:'perimeter'};
  const text = (en, french) => fr ? french : en;
  function execute(action) {
    if (!actions.includes(action)) throw new Error('unavailable mathematical action');
    let explanation, calculations = [], next;
    if (action === 'meaning') {
      explanation = text('Area counts square units inside a shape. Perimeter measures the total distance around its boundary. Dividing a rectangle’s area by one side gives the other side.', 'L’aire compte les unités carrées à l’intérieur. Le périmètre mesure la longueur du contour. Diviser l’aire d’un rectangle par un côté donne l’autre côté.');
      next = text('How would you use the area and the given side to find the missing side?', 'Comment utiliserais-tu l’aire et le côté donné pour trouver l’autre côté ?');
    } else if (action === 'divide_area') {
      explanation = text('A rectangle’s area is the product of its sides. Divide the area by the known side to undo that multiplication. Divide every term of the area expression by the same complete side expression; cancel common factors, not added terms.', 'L’aire d’un rectangle est le produit de ses côtés. Divise l’aire par le côté connu pour annuler cette multiplication. Divise chaque terme par l’expression complète du côté; simplifie des facteurs communs, pas des termes additionnés.');
      calculations = [`(${areaExpression})/(${sideExpression})`];
      next = text('What expression remains for the other side after this division?', 'Quelle expression reste-t-il pour l’autre côté après cette division ?');
    } else if (action === 'perimeter') {
      explanation = text('Opposite sides of a rectangle are equal; count both copies of each side. Distribute a multiplier to every term inside its parentheses.', 'Les côtés opposés sont égaux; il faut compter deux fois chaque côté. Un facteur multiplie chaque terme de la parenthèse.');
      calculations = lit('perimeter_equation') ? [`2*(${otherExpression})+2*(${sideExpression})=${str(v.perimeter)}`] : [];
      if (lit('expanded_equation')) calculations.push(`${str(v.coefficient)}*${symbol}+${str(v.constant)}=${str(v.perimeter)}`);
      next = !lit('perimeter_equation') ? text('What perimeter equation counts both copies of each side?', 'Quelle équation de périmètre compte deux fois chaque côté ?')
        : !lit('expanded_equation') ? text('What equation results from expanding and combining like terms?', 'Quelle équation obtient-on en développant et en regroupant les termes semblables ?')
          : text('Which operation would isolate the variable next?', 'Quelle opération permettrait ensuite d’isoler la variable ?');
    } else if (['side_lengths','fraction_addition','fraction_units'].includes(action)) {
      explanation = text('The parameter and the side lengths are different quantities. Substitute the parameter into each side expression. To add fractions, express both amounts in equal-sized parts before adding their counts; changing a denominator requires scaling the numerator by the same factor.', 'Le paramètre et les longueurs sont des quantités différentes. Substitue le paramètre dans chaque expression. Pour additionner des fractions, exprime les deux quantités en parts de même taille; changer le dénominateur exige de multiplier le numérateur par le même facteur.');
      const denominator = v.lengthTerm.d * v.intercept.d / gcd(v.lengthTerm.d,v.intercept.d);
      const left = v.lengthTerm.n*(denominator/v.lengthTerm.d), right = v.intercept.n*(denominator/v.intercept.d);
      calculations = [`${labels.parameter}: ${symbol}=${str(v.x)}`,
        `${labels.width}: ${str(v.side)}*(${str(v.x)})=${str(v.width)}`,
        `${labels.length}: ${str(v.slope)}*(${str(v.x)})+${str(v.intercept)}=${str(v.lengthTerm)}+${str(v.intercept)}`,
        `${str(v.intercept)}=${right}/${denominator}`, `${str(v.lengthTerm)}+${str(v.intercept)}=${left}/${denominator}+${right}/${denominator}`];
      if (action === 'fraction_units') {
        explanation = text(`The denominator names the size of each part; the numerator counts those parts. One whole contains ${denominator} parts of size 1/${denominator}. We must preserve the whole amount when rewriting it in those parts.`, `Le dénominateur indique la taille de chaque part; le numérateur compte les parts. Un entier contient ${denominator} parts de taille 1/${denominator}. Réécrire la quantité en ces parts doit conserver sa valeur.`);
        calculations = [`1=${denominator}/${denominator}`,
          `${str(v.intercept)}=(${str(v.intercept)})*(${denominator}/${denominator})=${right}/${denominator}`,
          `${str(v.lengthTerm)}+${str(v.intercept)}=${left}/${denominator}+${right}/${denominator}`];
      }
      next = text('What does adding those equal-sized parts give for the other side?', 'Quelle longueur obtient-on pour l’autre côté en additionnant ces parts de même taille ?');
    } else {
      explanation = text('Two equivalent area routes are available: multiply the two side lengths, or substitute the parameter into the given area polynomial. A side length cannot replace the parameter in that polynomial.', 'Deux méthodes équivalentes donnent l’aire : multiplier les longueurs des côtés ou substituer le paramètre dans le polynôme donné. Une longueur ne peut pas remplacer le paramètre dans ce polynôme.');
      calculations = [`${labels.parameter}: ${symbol}=${str(v.x)}`,
        `${labels.width}: ${sideExpression}=${str(v.width)}`, `${labels.length}: ${otherExpression}=${str(v.length)}`,
        `${labels.area}: (${str(v.width)})*(${str(v.length)})`,
        `${labels.area}: ${str(v.quadratic)}*(${str(v.x)})^2+${str(v.linear)}*(${str(v.x)})`];
      if (action === 'area_value') calculations.push(`${labels.area}=${str(v.area)} ≈ ${number(v.area).toFixed(2)}`);
      next = text('Use whichever of these equivalent routes you prefer. What area do you obtain?', 'Utilise la méthode que tu préfères. Quelle aire obtiens-tu ?');
    }
    return {action, explanation, calculations, next, creates_learning_evidence:false};
  }
  return {known, actions, execute};
}

// Executable declarations must agree with the existing evidence owners.
// This does not replace source review or make tutor output learner evidence.
export function rectangleEvidenceBindingError(cart) {
  if (!cart?.mathematical_model) return null;
  const error = rectangleModelError(cart); if (error) return error;
  const model = cart.mathematical_model, v = rectangleValues(model);
  const node = role => cart.concepts[model.concepts[role]];
  const specs = role => node(role).evidence_validations || [];
  const variableClaim = specs('variable').flatMap(spec=>spec.type === 'quantity_claims' ? spec.claims : [])
    .find(claim=>claim.aliases.includes(model.variable));
  if (!variableClaim || Math.abs(variableClaim.expected-number(v.x)) > (variableClaim.tolerance ?? 0)) return 'mathematical_model parameter disagrees with its evidence owner';
  const other = specs('other_side').find(spec=>spec.type === 'expression_equivalence');
  if (!other || !expressionEquivalentEvidence(`${str(v.slope)}*${model.variable}+${str(v.intercept)}`,other)) return 'mathematical_model side expression disagrees with its evidence owner';
  for (const [role, equation] of [
    ['perimeter_equation',`2*(${str(v.slope)}*${model.variable}+${str(v.intercept)})+2*(${str(v.side)}*${model.variable})=${str(v.perimeter)}`],
    ['expanded_equation',`${str(v.coefficient)}*${model.variable}+${str(v.constant)}=${str(v.perimeter)}`],
  ]) {
    const spec = specs(role).find(spec=>spec.type === 'equation_equivalence');
    if (!spec || !equationEquivalentEvidence(equation,spec)) return `mathematical_model ${role} disagrees with its evidence owner`;
  }
  const areaSpec = specs('area_substitution').find(spec=>spec.type === 'expression_equivalence');
  try { if (!areaSpec || Math.abs(evaluateMathExpression(areaSpec.expected)-number(v.area)) > 1e-8) return 'mathematical_model area route disagrees with its evidence owner'; }
  catch { return 'unsupported mathematical_model area evidence'; }
  const numeric = node('area').numeric_validation;
  if (!numeric || Math.abs(numeric.expected-number(v.area)) > numeric.tolerance) return 'mathematical_model area disagrees with its final numeric validator';
  return null;
}

export function rectangleWorkspacePrompt(workspace) {
  return `\nMATHEMATICAL WORKSPACE (read-only; not learner evidence):\n${JSON.stringify(workspace.known)}
The parameter, either side, perimeter and area have distinct meanings. Use tutor_math for a checked explanation, calculation or alternative route. Do not invent substitutions or intermediate arithmetic. The calculator does not assess the learner or advance progress. Answer the learner's requested concept first; follow a valid alternative route instead of requiring the authored order of calculations.\n`;
}

export function workspaceSelectionPrompt(workspace, locale) {
  return `You guide a learner through a mathematics question. Respond only with the requested JSON action and one short follow-up question in ${locale === 'fr' ? 'French' : 'English'}.
The application supplies the verified explanation and calculations for your selected action; do not write explanations, assertions, numerical values or equations in the question. Ask about one useful next operation, following the learner's valid route. Do not ask them to repeat a result already demonstrated. A help request requires the relevant explanation before another demand. Choose fraction_units for why a whole number must be rewritten in equal-sized fractional parts, fraction_addition for performing the addition, area_routes for using the two sides to find area. Choose only an available action.
Known mathematical quantities: ${JSON.stringify(workspace.known)}
Available teaching actions: ${JSON.stringify(workspace.actions.map(action=>({action,explanation:workspace.execute(action).explanation,next:workspace.execute(action).next})))}\n`;
}

export function workspaceResponseFormat(workspace) {
  return {type:'json_schema',json_schema:{name:'teaching_action',strict:true,schema:{type:'object',properties:{action:{type:'string',enum:workspace.actions},question:{type:'string'}},required:['action','question'],additionalProperties:false}}};
}

export function renderWorkspaceResponse(content, workspace) {
  const value = JSON.parse(content);
  if (!value || Object.keys(value).some(key=>!['action','question'].includes(key))) throw new Error('unsupported teaching action fields');
  const question = value.question?.trim();
  if (!question || question.length > 250 || (question.match(/[?？]/g)||[]).length !== 1
    || /[\d=+×÷⁰¹²³⁴⁵⁶⁷⁸⁹]/u.test(question)
    || !/^(?:what|which|how|why|where|can|could|would|do|does|is|are|quel|quelle|quels|quelles|comment|pourquoi|où|peux|pourrais|est-ce)\b/iu.test(question)
    || !/[?？]$/.test(question)) throw new Error('question must be a short non-numerical follow-up, not a new mathematical assertion');
  const checked = workspace.execute(value.action);
  return [checked.explanation,...checked.calculations,question].filter(Boolean).join('\n\n');
}
