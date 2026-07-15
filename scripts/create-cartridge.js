#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';

function usage(message = null) {
  if (message) console.error(message);
  console.error('Usage: npm run create:cartridge -- --level <level> --id <question_id> [--output <path>]');
  process.exit(2);
}

const args = process.argv.slice(2);
const valueFor = (flag) => {
  const index = args.indexOf(flag);
  return index >= 0 ? args[index + 1] : null;
};
const level = valueFor('--level');
const questionId = valueFor('--id');
const dryRun = args.includes('--dry-run');
if (!level || !/^[a-z][a-z0-9_-]*$/i.test(level)) usage('--level must be a safe directory name');
if (!questionId || !/^[a-z][a-z0-9_-]*$/i.test(questionId)) usage('--id must be a stable safe identifier');

const output = valueFor('--output') || path.join('data', 'cartridges', level, `${questionId}.json`);
if (!path.resolve(output).startsWith(`${path.resolve('data/cartridges')}${path.sep}`)) {
  usage('--output must stay under data/cartridges/');
}
if (!dryRun && fs.existsSync(output)) usage(`Refusing to overwrite existing file: ${output}`);

const localized = (en, fr) => ({ en, fr });
const cartridge = {
  cartridge_version: '6.1.0',
  question_id: questionId,
  question_type: 'TODO',
  question_title: localized('TODO: English title', 'TODO: titre français'),
  problem_text: localized('TODO: source-faithful English problem', 'TODO: problème français fidèle à la source'),
  strategy_overview: localized('TODO: bounded strategy', 'TODO: stratégie limitée'),
  final_answer: 'TODO: source-verified final answer',
  solution_path: [localized('TODO: first verified solution step', 'TODO: première étape vérifiée')],
  global_config: { locale: 'quebec' },
  conversation_anchors: {
    intro_hook: localized('TODO: Socratic opening question', 'TODO: question d’ouverture socratique'),
  },
  guardrails: {
    leakage_patterns: localized(['TODO: protected English answer phrase'], ['TODO: expression anglaise protégée']),
  },
  concept_order: ['understands_goal'],
  concepts: {
    understands_goal: {
      state: 'BLOCKED',
      depends_on: [],
      description: localized('TODO: observable learning claim', 'TODO: apprentissage observable'),
      evidence_keywords: localized(['TODO: accepted English evidence'], ['TODO: preuve française acceptée']),
      formula_explanation: localized('TODO: bounded explanation', 'TODO: explication limitée'),
    },
  },
  diagram: null,
  diagram_visible: false,
};

if (dryRun) {
  process.stdout.write(`${JSON.stringify(cartridge, null, 2)}\n`);
  process.exit(0);
}
fs.mkdirSync(path.dirname(output), { recursive: true });
fs.writeFileSync(output, `${JSON.stringify(cartridge, null, 2)}\n`, { flag: 'wx' });
console.log(`Created non-releasable cartridge draft: ${output}`);
console.log('Replace every TODO, add the complete concept graph/validators, then run npm run verify:cartridges.');
