#!/usr/bin/env node

import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const repositoryFiles = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '-z'])
  .toString('utf8')
  .split('\0')
  .filter(Boolean);

const secretPatterns = [
  { label: 'OpenAI-compatible API key', regex: /\bsk-[A-Za-z0-9_-]{20,}\b/g },
  { label: 'xAI API key', regex: /\bxai-[A-Za-z0-9_-]{20,}\b/g },
];

const findings = [];
for (const file of repositoryFiles) {
  let content;
  try {
    content = readFileSync(file, 'utf8');
  } catch {
    continue;
  }
  if (content.includes('\0')) continue;
  for (const { label, regex } of secretPatterns) {
    regex.lastIndex = 0;
    for (const match of content.matchAll(regex)) {
      const line = content.slice(0, match.index).split('\n').length;
      findings.push(`${file}:${line}: ${label}`);
    }
  }
}

if (findings.length) {
  console.error('HARDCODED SECRET GUARD: RED');
  for (const finding of findings) console.error(`- ${finding}`);
  console.error('Remove tracked credentials and revoke them with the provider.');
  process.exit(1);
}

console.log(`HARDCODED SECRET GUARD: GREEN (${repositoryFiles.length} tracked/untracked release files scanned)`);
