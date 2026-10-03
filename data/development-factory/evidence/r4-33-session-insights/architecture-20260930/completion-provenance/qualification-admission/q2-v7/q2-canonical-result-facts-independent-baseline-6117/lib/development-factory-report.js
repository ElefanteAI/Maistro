import { fingerprintDevelopmentFactoryBaseline } from './development-factory-baseline.js';

function baselineDrift(task, workspaceRoot) {
  if (!workspaceRoot) return 'not checked';
  try {
    const current = fingerprintDevelopmentFactoryBaseline({ workspaceRoot, paths: task.specification.baseline_paths });
    return current.sha256 === task.specification.baseline_sha256 ? 'none' : `changed (current ${current.sha256})`;
  } catch (error) {
    return `unverified (${error?.message || 'source unavailable'})`;
  }
}

function nextAction(task, tasks) {
  switch (task.status) {
    case 'proposed': {
      const pending = task.specification.depends_on.filter(id => tasks.get(id)?.status !== 'accepted');
      return pending.length ? `Wait for accepted dependencies: ${pending.join(', ')}.` : 'Review the task packet, then mark it ready.';
    }
    case 'ready': return 'Claim one attempt before executing the work.';
    case 'running': return 'Record the attempt result; reconcile any uncertain external call before retrying.';
    case 'review': return 'Have an independent reviewer inspect the linked evidence and record a verdict.';
    case 'failed': return 'Review the failure, then explicitly reopen before another attempt.';
    case 'blocked': return task.block_reason || 'Resolve the blocker and reconcile any uncertain attempt.';
    case 'accepted': return 'No action; accepted against the recorded criteria and evidence references.';
    default: return 'Inspect the task record; state is not recognized.';
  }
}

function formatAttempt(attempt) {
  if (!attempt) return '  Attempts: none recorded.';
  const result = attempt.result;
  const usage = result?.usage?.status || 'unknown';
  const tokens = result?.usage?.total_tokens;
  const calls = result?.usage?.provider_calls;
  const cost = result?.usage?.cost_usd;
  const usageText = usage === 'observed'
    ? `usage observed${Number.isFinite(calls) ? `; ${calls} provider calls` : ''}${Number.isFinite(tokens) ? `; ${tokens} tokens` : ''}${Number.isFinite(cost) ? `; $${cost} cost` : ''}`
    : `usage ${usage}`;
  const elapsed = Number.isFinite(result?.elapsed_ms) ? `${result.elapsed_ms} ms` : 'elapsed time unknown';
  const evidence = (result?.evidence || []).map(item => `${item.path} [${item.sha256}]`);
  const identity = result?.identity || attempt.claim?.identity;
  const identityText = identity && Object.keys(identity).length
    ? Object.entries(identity).map(([key, value]) => `${key}=${value ?? 'unknown'}`).join(', ')
    : '';
  return [
    `  Attempt: ${attempt.id} — ${attempt.status}; actor=${attempt.actor || 'unknown'}; ${elapsed}; ${usageText}.`,
    ...(identityText ? [`  Identity: ${identityText}`] : []),
    ...(evidence.length ? evidence.map(ref => `  Evidence: ${ref}`) : ['  Evidence: none recorded.']),
    ...(attempt.reconciliation ? [`  Reconciliation: ${attempt.reconciliation.disposition}.`] : []),
  ].join('\n');
}

function resourceSummary(tasks) {
  const attempts = [...tasks.values()].flatMap(task => [...task.attempts.values()]);
  const elapsedKnown = attempts.map(attempt => attempt.result?.elapsed_ms).filter(Number.isFinite);
  const tokenValues = attempts.map(attempt => attempt.result?.usage)
    .filter(usage => usage?.status === 'observed' && Number.isFinite(usage.total_tokens))
    .map(usage => usage.total_tokens);
  const callValues = attempts.map(attempt => attempt.result?.usage)
    .filter(usage => usage?.status === 'observed' && Number.isFinite(usage.provider_calls))
    .map(usage => usage.provider_calls);
  const elapsedText = `${elapsedKnown.reduce((sum, value) => sum + value, 0)} ms observed across ${elapsedKnown.length}/${attempts.length} attempts`;
  const tokenText = `${tokenValues.reduce((sum, value) => sum + value, 0)} observed across ${tokenValues.length}/${attempts.length} attempts`;
  const callText = `${callValues.reduce((sum, value) => sum + value, 0)} observed across ${callValues.length}/${attempts.length} attempts`;
  return `Resources: elapsed ${elapsedText}; provider calls ${callText}; tokens ${tokenText}; unmeasured/in-flight usage stays unknown.`;
}

export function formatDevelopmentFactoryReport({ events = [], tasks = new Map() } = {}, { generatedAt = new Date().toISOString(), workspaceRoot = null } = {}) {
  const taskList = [...tasks.values()].sort((a, b) => a.id.localeCompare(b.id));
  const counts = Object.fromEntries(['proposed', 'ready', 'running', 'review', 'accepted', 'failed', 'blocked']
    .map(status => [status, taskList.filter(task => task.status === status).length]));
  const scopeEvents = events.filter(event => event.type === 'scope.revised');
  const latestScope = scopeEvents.at(-1);
  const latestEvent = events.at(-1);
  const lines = [
    'MAESTRO DEVELOPMENT FACTORY — DEVELOPER STATUS',
    `Generated: ${generatedAt}`,
    `Ledger events: ${events.length}`,
    `Scope: ${latestScope ? `${latestScope.payload.revision_id} (version ${latestScope.payload.version})` : 'NOT INITIALIZED'}`,
    `Latest recorded event: ${latestEvent?.occurred_at || 'none'}`,
    `Tasks: ${taskList.length} | proposed ${counts.proposed}, ready ${counts.ready}, running ${counts.running}, review ${counts.review}, accepted ${counts.accepted}, failed ${counts.failed}, blocked ${counts.blocked}`,
    resourceSummary(tasks),
  ];
  if (scopeEvents.length) {
    lines.push('', 'Scope history:');
    for (const event of scopeEvents) {
      const p = event.payload;
      lines.push(`  ${p.revision_id} v${p.version}, by ${p.approved_by}: ${p.reason}; added [${p.added.join(', ')}], removed [${p.removed.join(', ')}], deferred [${p.deferred.join(', ')}], reopened [${p.reopened.join(', ')}].`);
    }
  }
  if (!taskList.length) {
    lines.push('', 'No task records yet. No work is claimed or accepted.');
    return lines.join('\n');
  }
  for (const task of taskList) {
    const spec = task.specification;
    lines.push('', `[${task.status.toUpperCase()}] ${task.id}: ${spec.title}`);
    lines.push(`  Requirements: ${spec.requirement_ids.join(', ')} @ ${spec.requirement_version}; scope ${spec.scope_revision_id}`);
    const drift = baselineDrift(task, workspaceRoot);
    lines.push(`  Baseline drift: ${drift}.`);
    if (spec.execution.resource_limits) lines.push(`  Resource ceilings: ${JSON.stringify(spec.execution.resource_limits)}.`);
    lines.push(`  Dependencies: ${spec.depends_on.length ? spec.depends_on.join(', ') : 'none'}`);
    for (const criterion of spec.acceptance_criteria) lines.push(`  Acceptance: ${criterion}`);
    const attempts = [...task.attempts.values()];
    if (!attempts.length) lines.push(formatAttempt(null));
    else for (const attempt of attempts) lines.push(formatAttempt(attempt));
    const reviews = events.filter(event => event.type === 'review.recorded' && event.task_id === task.id);
    for (const event of reviews) {
      const review = event.payload;
      lines.push(`  Review: attempt ${event.attempt_id}, ${review.verdict} by ${review.reviewer} against ${review.criteria_version}; evidence ${review.evidence_sha256.join(', ')}.`);
    }
    const decisions = events.filter(event => ['task.blocked', 'task.reopened'].includes(event.type) && event.task_id === task.id);
    for (const event of decisions) lines.push(`  ${event.type}: ${event.payload.reason}`);
    if (task.block_reason) lines.push(`  Blocker: ${task.block_reason}`);
    lines.push(`  Next: ${task.status === 'accepted' && drift.startsWith('changed')
      ? 'Historical acceptance remains recorded; review changed source before reusing this result.'
      : nextAction(task, tasks)}`);
  }
  return lines.join('\n');
}
