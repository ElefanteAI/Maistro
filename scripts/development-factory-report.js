import { existsSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { openDevelopmentFactoryLedger } from '../lib/development-factory-ledger.js';
import { formatDevelopmentFactoryReport } from '../lib/development-factory-report.js';
import { readDevelopmentFactoryProject, formatDevelopmentFactoryProject, writeDevelopmentFactoryProjectCheckpoint, resolveDevelopmentFactoryWorkspace } from '../lib/development-factory-project.js';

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
  const args = process.argv.slice(2);
  const history = args.includes('--history');
  const writeCheckpoint = args.includes('--write-checkpoint');
  const taskIndex = args.indexOf('--task');
  const taskId = taskIndex >= 0 ? args[taskIndex + 1] : null;
  if (taskIndex >= 0 && (!taskId || taskId.startsWith('--'))) throw new Error('--task requires an ID');
  const directoryArgs = args.filter((value, index) => !['--history', '--write-checkpoint', '--task'].includes(value) && (taskIndex < 0 || index !== taskIndex + 1));
  const entry = resolveDevelopmentFactoryWorkspace({ workspaceRoot: process.env.MAESTRO_FACTORY_WORKSPACE || process.cwd(), directory: parseDirectory(directoryArgs), explicit: directoryArgs.includes('--dir') || Boolean(process.env.MAESTRO_FACTORY_DATA_DIR || process.env.MAESTRO_FACTORY_WORKSPACE) });
  const { directory, workspaceRoot } = entry;
  if (entry.routedFrom) process.stdout.write('ACTIVE WORKSPACE: ' + workspaceRoot + '; entrypoint journal preserved as history.\n');
  const ledgerPath = join(directory, 'events.jsonl');
  if (!existsSync(ledgerPath)) {
    process.stdout.write(`${formatDevelopmentFactoryReport({}, { generatedAt: new Date().toISOString() })}\n`);
  } else {
    const ledger = openDevelopmentFactoryLedger({ directory, evidenceRoot: workspaceRoot });
    const snapshot = { events: ledger.read(), ...ledger.snapshot() };
    const quarantine = snapshot.events.find(event => event.type === 'evidence.quarantined');
    if (quarantine) process.stdout.write('QUARANTINED EVIDENCE: ' + quarantine.payload.path + ' — expected ' + quarantine.payload.expected_sha256 + ', observed ' + quarantine.payload.observed_sha256 + '; ' + quarantine.task_id + ' remains BLOCKED / UNVERIFIED; attempt and usage preserved.\n');
    const control = history ? null : readDevelopmentFactoryProject({ directory, workspaceRoot, ...snapshot });
    if (control && !history) {
      if (writeCheckpoint) writeDevelopmentFactoryProjectCheckpoint(control, workspaceRoot);
      process.stdout.write(`${formatDevelopmentFactoryProject(writeCheckpoint ? { ...control, warnings: [] } : control, { taskId })}\n`);
    } else process.stdout.write(`${history ? 'HISTORICAL TASK/ATTEMPT JOURNAL — not the current project queue\n' : ''}${formatDevelopmentFactoryReport(snapshot, {
      generatedAt: new Date().toISOString(),
      workspaceRoot,
    })}\n`);
  }
} catch (error) {
  process.stderr.write(`Factory report failed closed: ${error.message}\n`);
  process.exitCode = 1;
}
