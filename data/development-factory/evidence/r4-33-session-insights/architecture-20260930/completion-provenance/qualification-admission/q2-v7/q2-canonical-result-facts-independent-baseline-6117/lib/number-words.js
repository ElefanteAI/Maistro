const EN_CARDINALS = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty'.split(' ');
const FR_CARDINALS = 'zéro un deux trois quatre cinq six sept huit neuf dix onze douze treize quatorze quinze seize dix-sept dix-huit dix-neuf vingt'.split(' ');

/** Canonical bilingual cardinal spellings used by bounded numeric grammars. */
export const CARDINAL_WORDS = new Map([
  ...EN_CARDINALS.map((word, value) => [word, value]),
  ...FR_CARDINALS.map((word, value) => [word, value]),
  ['une', 1],
]);

const fold = text => String(text).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const small = { en: new Map(), fr: new Map() };
const enTens = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
const frTens = ['', '', 'vingt', 'trente', 'quarante', 'cinquante', 'soixante'];
function frenchSmall(value) {
  if (value <= 20) return FR_CARDINALS[value].replaceAll('-', ' ');
  if (value < 70) return frTens[Math.floor(value / 10)] + (value % 10 === 1 ? ' et un' : value % 10 ? ' ' + FR_CARDINALS[value % 10] : '');
  if (value < 80) return 'soixante' + (value === 71 ? ' et onze' : ' ' + frenchSmall(value - 60));
  return value === 80 ? 'quatre vingts' : 'quatre vingt ' + frenchSmall(value - 80);
}
for (let value = 0; value < 100; value++) {
  const en = value <= 20 ? EN_CARDINALS[value]
    : enTens[Math.floor(value / 10)] + (value % 10 ? ' ' + EN_CARDINALS[value % 10] : '');
  small.en.set(en, value);
  const fr = fold(frenchSmall(value));
  small.fr.set(fr, value);
  if (/\bun$/.test(fr)) small.fr.set(fr.replace(/un$/, 'une'), value);
}
small.fr.set('quatre vingt', 80);
const scales = { en: new Map([['thousand', 1e3], ['million', 1e6], ['billion', 1e9], ['trillion', 1e12]]),
  fr: new Map([['mille', 1e3], ['million', 1e6], ['millions', 1e6], ['milliard', 1e9], ['milliards', 1e9], ['billion', 1e12], ['billions', 1e12]]) };

function block(tokens, locale) {
  const joined = tokens.join(' ');
  if (small[locale].has(joined)) return small[locale].get(joined);
  if (tokens.length === 1 && /^\d+$/.test(tokens[0])) return Number(tokens[0]);
  const hundred = tokens.findIndex(token => locale === 'en' ? token === 'hundred' : /^cents?$/.test(token));
  if (hundred < 0) return null;
  const multiplier = hundred === 0 || (hundred === 1 && tokens[0] === 'a' && locale === 'en') ? 1 : block(tokens.slice(0, hundred), locale);
  let rest = tokens.slice(hundred + 1);
  if (rest[0] === (locale === 'en' ? 'and' : 'et')) rest = rest.slice(1);
  const tail = rest.length ? small[locale].get(rest.join(' ')) : 0;
  return multiplier > 0 && multiplier < 100 && tail !== undefined ? multiplier * 100 + tail : null;
}

function integer(tokens, locale) {
  let total = 0, start = 0, lastScale = Infinity;
  for (let index = 0; index < tokens.length; index++) {
    const scale = scales[locale].get(tokens[index]);
    if (!scale) continue;
    if (scale >= lastScale) return null;
    const value = index === start ? (start === 0 ? 1 : null) : block(tokens.slice(start, index), locale);
    if (value === null || value < 1 || value >= scale) return null;
    total += value * scale;
    lastScale = scale;
    start = index + 1;
  }
  let rest = tokens.slice(start);
  if (start && rest[0] === (locale === 'en' ? 'and' : 'et')) rest = rest.slice(1);
  const tail = rest.length ? block(rest, locale) : start ? 0 : null;
  const value = tail === null || (start && tail >= lastScale) ? null : total + tail;
  return Number.isSafeInteger(value) ? value : null;
}

function numberExpression(tokens, locale) {
  if (!tokens.length || tokens.length > 80) return null;
  let sign = '';
  if (['minus', 'negative', 'moins'].includes(tokens[0])) { sign = '-'; tokens = tokens.slice(1); }
  const decimal = tokens.indexOf(locale === 'fr' ? 'virgule' : 'point');
  if (decimal >= 0) {
    const whole = decimal === 0 ? 0 : integer(tokens.slice(0, decimal), locale);
    const fractional = tokens.slice(decimal + 1);
    const digits = fractional.map(token => small[locale].get(token));
    const grouped = integer(fractional, locale);
    const fraction = digits.length && digits.every(value => value >= 0 && value <= 9)
      ? digits.join('') : grouped !== null && grouped >= 0 ? String(grouped) : '';
    return whole !== null && fraction && fraction.length <= 15 ? `${sign}${whole}.${fraction}` : null;
  }
  const divider = tokens.findIndex(token => token === 'over' || token === 'sur');
  if (divider >= 0) {
    const numerator = integer(tokens.slice(0, divider), locale);
    const denominator = integer(tokens.slice(divider + 1), locale);
    return numerator !== null && denominator > 0 ? `(${sign}${numerator}/${denominator})` : null;
  }
  const value = integer(tokens, locale);
  return value === null ? null : sign + value;
}

const numberVocabulary = new Set([
  ...[...small.en.keys(), ...small.fr.keys()].flatMap(text => text.split(' ')),
  ...scales.en.keys(), ...scales.fr.keys(), 'hundred', 'cent', 'cents',
  'point', 'virgule', 'minus', 'negative', 'moins', 'over', 'sur',
  // Unsupported extensions belong to the whole span, never a numeric prefix.
  'half', 'halves', 'third', 'thirds', 'quarter', 'quarters', 'demi', 'demie', 'tiers', 'quart', 'quarts',
  'plus', 'times', 'fois', 'squared', 'cubed', 'carre', 'cube', 'and', 'et', 'a',
  'quadrillion', 'quadrillions', 'quintillion', 'quintillions', 'trilliard', 'trilliards',
]);
export const UNPARSED_NUMBER = '[unparsed-number]';

/** Canonicalize complete EN/FR number phrases, not just expected-value words.
 * Mask unsupported numerical spans atomically in this private assessment view.
 * The caller keeps original conversation text unchanged. This creates notation, never
 * evidence authority: source validators and copy checks still decide credit. */
export function normalizeNumberWords(text, locale = 'en') {
  const raw = String(text || '');
  const lang = locale === 'fr' ? 'fr' : 'en';
  const tokens = [...raw.matchAll(/[\p{L}\p{M}]+|\d+(?:[.,]\d+)?/gu)];
  const eligible = token => numberVocabulary.has(fold(token[0])) || (/^\d/.test(token[0])
    && !/[\p{L}\p{M}_]/u.test(raw[token.index - 1] || '')
    && !/[\p{L}\p{M}_]/u.test(raw[token.index + token[0].length] || ''));
  const coreWord = token => numberVocabulary.has(token)
    && !/^(?:and|et|a|plus|minus|negative|moins|times|fois|over|sur|point|virgule)$/.test(token);
  let output = '', cursor = 0;
  for (let i = 0; i < tokens.length; i++) {
    const first = tokens[i];
    if (!eligible(first) || /^(?:and|et)$/.test(fold(first[0]))) continue;
    let end = i;
    while (end + 1 < tokens.length && /^[\s-]+$/.test(raw.slice(tokens[end].index + tokens[end][0].length, tokens[end + 1].index))
      && eligible(tokens[end + 1])) end++;
    // Conjunctions/articles at a prose boundary are not part of a number.
    while (end > i && /^(?:and|et|a)$/.test(fold(tokens[end][0]))) end--;
    const span = tokens.slice(i, end + 1).map(token => fold(token[0]));
    const finish = tokens[end].index + tokens[end][0].length;
    const pronoun = span.length === 1 && /^(?:one|un|une)$/.test(span[0])
      && /^\s+(?:of|that|which|des|de|qui)\b/iu.test(raw.slice(finish));
    const parsed = !pronoun && span.some(coreWord) ? numberExpression(span, lang) : null;
    const unsupported = !pronoun && parsed === null && span.length > 1
      && span.some(token => !/^(?:and|et|a|point|virgule|minus|negative|moins|plus|over|sur)$/.test(token))
      && span.some(coreWord);
    if (parsed !== null || unsupported) {
      output += raw.slice(cursor, first.index) + (parsed ?? UNPARSED_NUMBER);
      cursor = finish;
    }
    i = end;
  }
  return output + raw.slice(cursor);
}
