import { resolve } from 'node:path';
import { readFileSync } from 'node:fs';
import { readDevelopmentFactoryProject, selectTrackedDevelopmentFactoryTask, resolveDevelopmentFactoryWorkspace } from '../lib/development-factory-project.js';
import { openDevelopmentFactoryLedger } from '../lib/development-factory-ledger.js';
import {
  inspectDevelopmentFactoryLock,
  intakeDevelopmentFactoryTask,
  markDevelopmentFactoryTaskReady,
  selectNextDevelopmentFactoryTask,
} from '../lib/development-factory-queue.js';

const entry = resolveDevelopmentFactoryWorkspace({ workspaceRoot: process.env.MAESTRO_FACTORY_WORKSPACE || process.cwd(), directory: process.env.MAESTRO_FACTORY_DATA_DIR || 'data/development-factory', explicit: Boolean(process.env.MAESTRO_FACTORY_DATA_DIR || process.env.MAESTRO_FACTORY_WORKSPACE) });
const { workspaceRoot, directory } = entry;
const [command, value] = process.argv.slice(2);
const usage = 'usage: factory:control <intake <packet.json>|ready <task-id>|review <review.json>|quarantine <resolution.json>|next|lock>';

try {
  if (!['intake', 'ready', 'review', 'quarantine', 'next', 'lock'].includes(command)) throw new Error(usage);
  if (['intake', 'ready', 'review', 'quarantine'].includes(command) && (!value || value.startsWith('--'))) throw new Error(usage);
  let result;
  if (command === 'lock') {
    result = inspectDevelopmentFactoryLock({ directory });
  } else {
    const reviewer = process.env.MAESTRO_FACTORY_REVIEWER_ID;
    const reviewerToken = process.env.MAESTRO_FACTORY_REVIEWER_TOKEN;
    const reviewerCredentials = process.env.MAESTRO_FACTORY_REVIEWER_CREDENTIALS
      ? JSON.parse(process.env.MAESTRO_FACTORY_REVIEWER_CREDENTIALS) : {};
    const ledger = openDevelopmentFactoryLedger({ directory, evidenceRoot: workspaceRoot,
      reviewerCredentials });
    if (command === 'quarantine') {
      const resolution = JSON.parse(readFileSync(resolve(value), 'utf8'));
      const event = ledger.append({ type: 'evidence.quarantined', task_id: resolution.task_id,
        attempt_id: resolution.attempt_id, payload: resolution.payload });
      result = { event_id: event.event_id, task_id: event.task_id, status: ledger.snapshot().tasks.get(event.task_id)?.status };
    } else if (command === 'intake') {
      result = intakeDevelopmentFactoryTask({ ledger, packetPath: resolve(value), workspaceRoot });
      result = { task_id: result.id, status: result.status, baseline_sha256: result.specification.baseline_sha256 };
    } else if (command === 'ready') {
      result = markDevelopmentFactoryTaskReady({ ledger, taskId: value });
      result = { event_id: result.event_id, task_id: result.task_id, status: ledger.snapshot().tasks.get(value)?.status };
    } else if (command === 'review') {
      const review = JSON.parse(readFileSync(resolve(value), 'utf8'));
      if (review.reviewer !== reviewer) throw new Error('factory_control:reviewer_identity_mismatch');
      const event = ledger.append({ type: 'review.recorded', task_id: review.task_id,
        attempt_id: review.attempt_id, payload: {
          reviewer: review.reviewer, criteria_version: review.criteria_version,
          verdict: review.verdict, evidence_sha256: review.evidence_sha256, findings: review.findings,
        }, reviewer_token: reviewerToken });
      result = { event_id: event.event_id, task_id: event.task_id,
        status: ledger.snapshot().tasks.get(event.task_id)?.status };
    } else {
      const snapshot = { events: ledger.read(), ...ledger.snapshot() };
      const control = readDevelopmentFactoryProject({ directory, workspaceRoot, ...snapshot });
      result = control ? selectTrackedDevelopmentFactoryTask(control, snapshot) : selectNextDevelopmentFactoryTask({ ledger });
    }
  }
  console.log(JSON.stringify(result, null, 2));
} catch (error) {
  console.error(error.message || String(error));
  process.exitCode = 1;
}
