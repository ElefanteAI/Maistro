#!/usr/bin/env node

import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { extractDocumentText, selectTextWindow } from '../lib/document-text-extractor.js';

const args = process.argv.slice(2);
const valueFor = flag => {
  const index = args.indexOf(flag);
  return index >= 0 ? args[index + 1] : null;
};
const promptPath = valueFor('--prompt');
const solutionPath = valueFor('--solution');
const promptLocator = valueFor('--prompt-locator');
const solutionLocator = valueFor('--solution-locator');
if (!promptPath || !solutionPath || !promptLocator || !solutionLocator) {
  throw new Error('Usage: npm run extract:sources -- --prompt <file> --prompt-locator <text> --solution <file> --solution-locator <text> [--prompt-page <n>] [--solution-page <n>] [--context-lines <n>]');
}
const contextLines = Number(valueFor('--context-lines') || 12);
if (!Number.isInteger(contextLines) || contextLines < 0 || contextLines > 100) throw new Error('--context-lines must be an integer from 0 to 100');

function extract(path, locator, pageValue) {
  const page = pageValue ? Number(pageValue) : undefined;
  if (pageValue && (!Number.isInteger(page) || page < 1)) throw new Error('page must be a positive integer');
  const text = extractDocumentText(path, { firstPage: page, lastPage: page });
  return {
    path,
    locator,
    sha256: createHash('sha256').update(fs.readFileSync(path)).digest('hex'),
    extracted_text: selectTextWindow(text, locator, contextLines),
  };
}

console.log(JSON.stringify({
  extraction_version: 1,
  review_status: 'UNREVIEWED_SOURCE_PACKET',
  prompt: extract(promptPath, promptLocator, valueFor('--prompt-page')),
  solution: extract(solutionPath, solutionLocator, valueFor('--solution-page')),
}, null, 2));
