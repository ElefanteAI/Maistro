#!/usr/bin/env node

import fs from 'node:fs';

const args = process.argv.slice(2);
const valueFor = flag => {
  const index = args.indexOf(flag);
  return index >= 0 ? args[index + 1] : null;
};
const packetPath = valueFor('--from');
const questionId = valueFor('--id');
const level = valueFor('--level');
const output = valueFor('--output');
if (!packetPath || !questionId || !level || !args.includes('--reviewed')) {
  throw new Error('Usage: npm run create:blueprint -- --from <source-packet.json> --id <id> --level <level> --reviewed [--output <blueprint.json>]');
}
if (!/^[a-z0-9_]+$/.test(questionId) || !/^[a-z0-9_-]+$/.test(level)) throw new Error('invalid id or level');
const packet = JSON.parse(fs.readFileSync(packetPath, 'utf8'));
if (packet.extraction_version !== 1 || !packet.prompt?.extracted_text || !packet.solution?.extracted_text) {
  throw new Error('invalid source extraction packet');
}
const sourceProvenance = Object.fromEntries(['prompt', 'solution'].map(kind => [kind, {
  path: packet[kind].path,
  locator: packet[kind].locator,
  sha256: packet[kind].sha256,
}]));
const blueprint = {
  blueprint_version: 1,
  level,
  question_id: questionId,
  question_type: 'TODO',
  title: { en: 'TODO: reviewed English title', fr: 'TODO: reviewed French title' },
  problem: { en: packet.prompt.extracted_text, fr: 'TODO: reviewed French problem' },
  strategy: { en: 'TODO: tutoring strategy', fr: 'TODO: stratégie de tutorat' },
  final_answer: 'TODO: source-backed final answer',
  solution_path: [
    { en: packet.solution.extracted_text, fr: 'TODO: reviewed French solution path' },
  ],
  intro_hook: { en: 'TODO: non-leaking opening question', fr: 'TODO: question initiale sans fuite' },
  leakage_patterns: { en: ['TODO: protected final result'], fr: ['TODO: résultat final protégé'] },
  steps: [{
    id: 'review_source_reasoning',
    description: { en: 'TODO: atomic learning claim', fr: 'TODO: objectif atomique' },
    evidence: { en: ['TODO: evidence form one', 'TODO: evidence form two'], fr: ['TODO: preuve un', 'TODO: preuve deux'] },
    explanation: { en: 'TODO: explanation', fr: 'TODO: explication' },
  }],
  source_provenance: sourceProvenance,
};
const rendered = `${JSON.stringify(blueprint, null, 2)}\n`;
if (!output) process.stdout.write(rendered);
else {
  if (fs.existsSync(output)) throw new Error(`refusing to overwrite ${output}`);
  fs.writeFileSync(output, rendered, { flag: 'wx' });
  console.log(`Created non-releasable blueprint draft: ${output}`);
}
