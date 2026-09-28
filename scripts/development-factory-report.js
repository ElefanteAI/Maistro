import { existsSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { openDevelopmentFactoryLedger } from '../lib/development-factory-ledger.js';
import { formatDevelopmentFactoryReport } from '../lib/development-factory-report.js';

function parseDirectory(args) {
  const index = args.indexOf('--dir');
  if (index >= 0) {
    if (!args[index + 1] || args[index + 1].startsWith('--')) throw new Error('--dir requires a path');
    if (args.length !== 2) throw new Error('usage: npm run factory:report -- [--dir <ledger-folder>]');
    return resolve(args[index + 1]);
  }
  if (args.length) throw new Error('usage: npm run factory:report -- [--dir <ledger-folder>]');
  return resolve(process.env.MAESTRO_FACTORY_DATA_DIR || 'data/development-factory');
}

try {
  const directory = parseDirectory(process.argv.slice(2));
  const ledgerPath = join(directory, 'events.jsonl');
  if (!existsSync(ledgerPath)) {
    process.stdout.write(`${formatDevelopmentFactoryReport({}, { generatedAt: new Date().toISOString() })}\n`);
  } else {
    const ledger = openDevelopmentFactoryLedger({ directory, evidenceRoot: process.cwd() });
    process.stdout.write(`${formatDevelopmentFactoryReport({ events: ledger.read(), ...ledger.snapshot() }, {
      generatedAt: new Date().toISOString(),
      workspaceRoot: process.cwd(),
    })}\n`);
  }
} catch (error) {
  process.stderr.write(`Factory report failed closed: ${error.message}\n`);
  process.exitCode = 1;
}
