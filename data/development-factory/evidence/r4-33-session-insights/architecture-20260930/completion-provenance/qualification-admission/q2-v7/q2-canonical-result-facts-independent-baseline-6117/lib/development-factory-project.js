import { createHash } from 'node:crypto';
import { existsSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, relative, resolve } from 'node:path';
import { fingerprintDevelopmentFactoryBaseline } from './development-factory-baseline.js';

const STATES = new Set(['VERIFIED', 'READY', 'WAITING', 'BLOCKED', 'FAILED', 'ACTIVE', 'DEFERRED']);
const HASH = /^[a-f0-9]{64}$/;
const text = value => typeof value === 'string' && value.trim().length > 0;
const fail = message => { throw new Error(`factory_project:${message}`); };
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const cell = value => String(value ?? 'unknown').replaceAll('|', '/').replace(/\s+/g, ' ');

/** A local entrypoint may route into the retained active checkout; journals are never copied. */
export function resolveDevelopmentFactoryWorkspace({ workspaceRoot, directory, explicit = false }) {
  const root = resolve(workspaceRoot);
  if (explicit) return { workspaceRoot: root, directory: resolve(directory), routedFrom: null };
  const pointer = resolve(root, 'data/development-factory/active-workspace.json');
  if (!existsSync(pointer)) return { workspaceRoot: root, directory: resolve(directory), routedFrom: null };
  const link = JSON.parse(readFileSync(pointer, 'utf8'));
  const active = resolve(root, link.workspace || '');
  const rel = relative(realpathSync(root), realpathSync(active));
  if (link.schema !== 'maestro-active-workspace-v1' || !text(link.goal_id) || isAbsolute(link.workspace)
    || !rel || isAbsolute(rel) || rel.startsWith('..')) fail('invalid_active_workspace');
  const target = resolve(active, 'data/development-factory/project-control.json');
  if (!existsSync(target) || JSON.parse(readFileSync(target, 'utf8')).goal?.id !== link.goal_id) fail('active_workspace_goal_mismatch');
  return { workspaceRoot: active, directory: resolve(active, 'data/development-factory'), routedFrom: root };
}

/** Reconciliation is planning/evidence accounting, never a fabricated ledger execution. */
export function readDevelopmentFactoryProject({ directory, workspaceRoot, events = [], tasks = new Map() }) {
  const file = resolve(directory, 'project-control.json');
  if (!existsSync(file)) return null;
  const project = JSON.parse(readFileSync(file, 'utf8'));
  if (project.schema !== 'maestro-project-control-v1' || !text(project.goal?.id)
    || !text(project.goal?.done_when) || !Array.isArray(project.outcomes)
    || !Array.isArray(project.tasks) || !Array.isArray(project.history)) fail('invalid_project');
  const evidence = new Map();
  for (const ref of project.evidence || []) {
    if (!text(ref.id) || evidence.has(ref.id) || !text(ref.path) || !HASH.test(ref.sha256)) fail('invalid_evidence');
    const path = resolve(workspaceRoot, ref.path);
    const rel = relative(realpathSync(workspaceRoot), realpathSync(path));
    if (isAbsolute(ref.path) || isAbsolute(rel) || rel === '..' || rel.startsWith('../') || rel.startsWith('..\\')) fail('evidence_outside_workspace');
    if (hash(readFileSync(path)) !== ref.sha256) fail(`evidence_changed:${ref.id}`);
    evidence.set(ref.id, ref);
  }
  const checkCriteria = (criteria, label) => {
    if (!Array.isArray(criteria) || !criteria.length) fail(`missing_acceptance:${label}`);
    for (const criterion of criteria) {
      if (!text(criterion.id) || !text(criterion.check) || !['PASS', 'FAIL', 'UNVERIFIED', 'BLOCKED'].includes(criterion.status)
        || !Array.isArray(criterion.evidence) || criterion.evidence.some(id => !evidence.has(id))) fail(`invalid_acceptance:${label}`);
      if (criterion.status === 'PASS' && !criterion.evidence.length) fail(`pass_without_evidence:${label}`);
    }
  };
  const outcomeIds = new Set(project.outcomes.map(item => item.id));
  checkCriteria(project.q2_acceptance, 'Q2');
  if (outcomeIds.size !== project.outcomes.length) fail('duplicate_outcome');
  for (const outcome of project.outcomes) {
    if (!text(outcome.owner) || !['PASS', 'FAIL', 'UNVERIFIED', 'BLOCKED'].includes(outcome.status)) fail('invalid_outcome');
    checkCriteria(outcome.acceptance, outcome.id);
    if (outcome.status === 'PASS' && outcome.acceptance.some(c => c.status !== 'PASS')) fail(`premature_outcome:${outcome.id}`);
  }
  if (!Array.isArray(project.closed_strategies) || project.closed_strategies.some(s => !text(s.id) || s.state !== 'CLOSED_AFTER_TWO_FAILURES' || !evidence.has(s.evidence))) fail('invalid_closed_strategies');
  const closedIds = new Set(project.closed_strategies.map(s => s.id));
  if (closedIds.size !== project.closed_strategies.length) fail('duplicate_closed_strategy');
  const byId = new Map();
  for (const task of project.tasks) {
    if (!text(task.id) || byId.has(task.id) || !text(task.owner) || !STATES.has(task.status)
      || !Array.isArray(task.outcomes) || !task.outcomes.length || task.outcomes.some(id => !outcomeIds.has(id))
      || !Array.isArray(task.depends_on) || !Array.isArray(task.resources?.required) || !task.resources.budget || !Array.isArray(task.resources.used_runs) || !Array.isArray(task.evidence)
      || task.evidence.some(id => !evidence.has(id)) || !Object.hasOwn(task, 'blocker')
      || !text(task.next_action) || !text(task.strategy_id)) fail(`invalid_task:${task.id}`);
    checkCriteria(task.acceptance, task.id);
    if (['READY', 'ACTIVE'].includes(task.status) && closedIds.has(task.strategy_id)) fail(`repair_strategy_closed:${task.id}`);
    if (task.status === 'VERIFIED' && task.acceptance.some(c => c.status !== 'PASS')) fail(`premature_task:${task.id}`);
    if (task.status === 'VERIFIED' && !text(task.completion_basis)) fail(`missing_completion_basis:${task.id}`);
    byId.set(task.id, task);
  }
  const visited = new Set();
  const visiting = new Set();
  const visit = task => {
    if (visiting.has(task.id)) fail(`dependency_cycle:${task.id}`);
    if (visited.has(task.id)) return;
    visiting.add(task.id);
    for (const dependency of task.depends_on) {
      if (!byId.has(dependency)) fail(`unknown_dependency:${task.id}:${dependency}`);
      visit(byId.get(dependency));
    }
    visiting.delete(task.id); visited.add(task.id);
    if (['VERIFIED', 'READY', 'ACTIVE'].includes(task.status) && task.depends_on.some(id => byId.get(id).status !== 'VERIFIED')) fail(`dependency_not_verified:${task.id}`);
  };
  project.tasks.forEach(visit);
  validateDevelopmentFactoryStories(project);
  const covered = new Set([...project.history.map(item => item.task_id), ...project.tasks.map(item => item.factory_task_id).filter(Boolean)]);
  for (const id of tasks.keys()) if (!covered.has(id)) fail(`untracked_ledger_task:${id}`);
  const warnings = [];
  if (project.ledger_anchor.last_event_sha256 !== events.at(-1)?.sha256) warnings.push('Ledger advanced: reconcile project-control before selecting work.');
  const checkpoint = readFileSync(resolve(workspaceRoot, 'docs/development/current-work.md'), 'utf8');
  const marker = `<!-- project-control-sha256:${hash(readFileSync(file))} -->`;
  if (!checkpoint.includes(marker)) warnings.push('Human dashboard is stale: run factory:report --write-checkpoint.');
  return { project, byId, evidence, warnings, file, marker, workspaceRoot };
}

export function selectTrackedDevelopmentFactoryTask(control, { tasks }) {
  if (control.warnings.length) return { state: 'blocked', reason: 'project_reconciliation_required', warnings: control.warnings };
  const task = control.byId.get(control.project.next_task_id);
  if (!task || !['READY', 'ACTIVE'].includes(task.status)) return { state: 'blocked', reason: 'selected_task_not_ready' };
  const running = [...tasks.values()].find(item => item.status === 'running');
  if (running) return { state: 'blocked', reason: 'attempt_running', task_id: running.id };
  const uncertain = [...tasks.values()].flatMap(item => [...item.attempts.values()].filter(a => ['uncertain', 'interrupted'].includes(a.status)));
  if (uncertain.length) return { state: 'blocked', reason: 'attempt_requires_reconciliation' };
  if (task.resources.budget.admitted !== true) return { state: 'blocked', reason: 'task_budget_not_admitted', task_id: task.id };
  const closed = control.project.closed_strategies.find(item => item.id === task.strategy_id && item.state === 'CLOSED_AFTER_TWO_FAILURES');
  if (closed) return { state: 'blocked', reason: 'repair_strategy_closed', task_id: task.id };
  const recorded = tasks.get(task.factory_task_id);
  if (!recorded || recorded.status !== 'ready') return { state: 'needs_intake', task_id: task.id, packet: task.packet ?? null, next_action: task.next_action };
  const baseline = fingerprintDevelopmentFactoryBaseline({ workspaceRoot: control.workspaceRoot, paths: recorded.specification.baseline_paths });
  if (baseline.sha256 !== recorded.specification.baseline_sha256) return { state: 'blocked', reason: 'selected_task_baseline_changed', task_id: task.id };
  return { state: 'ready', task_id: recorded.id, owner: task.owner, acceptance_criteria: recorded.specification.acceptance_criteria,
    baseline_sha256: recorded.specification.baseline_sha256, next_action: task.next_action, execution: 'Not claimed or executed by this selection.' };
}

export function formatDevelopmentFactoryProject(control, { taskId = null, allTasks = true } = {}) {
  const { project: p, byId, warnings } = control;
  if (taskId) {
    const task = byId.get(taskId);
    if (!task) {
      const historical = p.history.find(item => item.task_id === taskId);
      if (historical) return JSON.stringify(historical, null, 2);
      fail(`unknown_task:${taskId}`);
    }
    return JSON.stringify({ ...task, user_stories: (p.user_stories || []).filter(s => s.acceptance.some(c => c.task_id === task.id)),
      evidence_records: task.evidence.map(id => control.evidence.get(id)) }, null, 2);
  }
  const passed = p.outcomes.filter(o => o.status === 'PASS').length;
  const q2 = p.q2_acceptance.filter(c => c.status === 'PASS').length;
  const next = byId.get(p.next_task_id);
  const lines = [
    '## Project dashboard', '',
    '**Vista clara:** [Abrir el tablero visual](../../data/development-factory/project-dashboard.html). Objetivo, siguiente tarea y detalles desplegables; mismos datos verificados.', '',
    `**Goal:** ${p.goal.id} — ${p.goal.title}`,
    `**State:** ${passed}/${p.outcomes.length} scoped outcomes PASS; ${q2}/${p.q2_acceptance.length} Q2 gates PASS. These counts are not release readiness.`,
    `**Candidate:** ${p.candidate.source_commit.slice(0, 8)} / runtime ${p.candidate.runtime_sha256.slice(0, 8)}; recovery ${p.candidate.recovery_commit.slice(0, 8)}.`,
    `**Active work:** ${p.active_work}`,
    `**Next:** ${next.id} (${next.owner}) — ${next.next_action}`, '',
    '## Release milestone map', '',
    '| Outcome | Acceptance boundary | Status | Owner |', '|---|---|---|---|',
    ...p.outcomes.map(o => `| ${cell(o.id)} ${cell(o.title)} | ${cell(o.summary)} | ${o.status} | ${cell(o.owner)} |`), '',
    '### Q2 acceptance', '',
    '| Gate | GREEN criterion | Current |', '|---|---|---|',
    ...p.q2_acceptance.map(c => `| ${cell(c.id)} | ${cell(c.check)} | ${c.status} |`), '',
    '### Blockers and resources', '',
    ...p.blockers.map(b => `- **${b.id} / ${b.owner}:** ${b.problem} Next: ${b.next_action}`),
    `- **Budget:** ${p.resources.budget}. Account snapshot ${p.resources.account_snapshot.observed_at}: ${p.resources.account_snapshot.used_percent}% used; no extra/reset credits. This is shared account allowance, not project spend.`,
    `- **Measured:** ${p.resources.measured}. Unknowns: ${p.resources.unknowns}.`, '',
    '### Performance against baseline', '',
    '| Measure | Baseline | Current | Noise / interpretation |', '|---|---|---|---|',
    ...p.performance.map(m => `| ${cell(m.metric)} | ${cell(m.baseline)} | ${cell(m.current)} | ${cell(m.noise_and_limits)} |`),
  ];
  if (allTasks) lines.push('', '### Task board', '',
    'Details: `npm run factory:report -- --task <ID>` includes acceptance, dependencies, resources, evidence, blocker and next action.', '',
    '| Task | Outcome | Owner | Dependency | Status | Next action |', '|---|---|---|---|---|---|',
    ...p.tasks.map(t => `| ${cell(t.id)} | ${cell(t.outcomes.join(', '))} | ${cell(t.owner)} | ${cell(t.depends_on.join(', ') || 'none')} | ${t.status} | ${cell(t.next_action)} |`));
  lines.push('', '**Latest cycle:**', ...Object.entries(p.last_cycle).map(([key, value]) => `- **${({goal:'Goal',verified_progress:'Verified progress',problems:'Problems',resources:'Resources',performance:'Performance',decision:'Decision',next_action:'Next action'})[key]}:** ${value}`), '', `**History:** ${p.history.length} prior factory tasks retained with their original attempts, reviews and identities; none is an automatic next action. Use factory:report -- --history.`,
    '**Review cadence:** Before a task starts, after its stopping check, after independent review, and before every handoff/interruption. Update changed evidence and states together; no completion from activity counts.',
    '**Cycle:** Goal | Verified progress | Problems | Resources | Performance | Decision | Next action',
    ...warnings.map(w => `**RECONCILIATION REQUIRED:** ${w}`));
  return lines.join('\n');
}

/** Update only the dashboard projection; the stable contract and resume owner remain intact. */
export function writeDevelopmentFactoryProjectCheckpoint(control, workspaceRoot) {
  if (control.warnings.some(w => w.startsWith('Ledger advanced'))) fail('ledger_reconciliation_required');
  const path = resolve(workspaceRoot, 'docs/development/current-work.md');
  const original = readFileSync(path, 'utf8').replace(/\r\n/g, '\n');
  const start = '<!-- project-dashboard:start -->';
  const end = '<!-- project-dashboard:end -->';
  if (!original.includes(start) || !original.includes(end)) fail('checkpoint_markers_missing');
  const content = `${start}\n${control.marker}\n${formatDevelopmentFactoryProject({ ...control, warnings: [] })}\n${end}`;
  const updated = original.slice(0, original.indexOf(start)) + content + original.slice(original.indexOf(end) + end.length);
  if (updated.trimEnd().split('\n').length > 200) fail('checkpoint_too_long');
  writeFileSync(path, updated);
  writeDevelopmentFactoryProjectDashboard(control, workspaceRoot);
  const parent = dirname(resolve(workspaceRoot));
  const pointer = resolve(parent, 'data/development-factory/active-workspace.json');
  if (existsSync(pointer)) {
    const linked = resolveDevelopmentFactoryWorkspace({ workspaceRoot: parent, directory: resolve(parent, 'data/development-factory') });
    if (realpathSync(linked.workspaceRoot) === realpathSync(workspaceRoot)) {
      const mirrorPath = resolve(parent, 'docs/development/current-work.md');
      const mirror = readFileSync(mirrorPath, 'utf8').replace(/\r\n/g, '\n');
      if (!mirror.includes(start) || !mirror.includes(end)) fail('entrypoint_checkpoint_markers_missing');
      writeFileSync(mirrorPath, mirror.slice(0, mirror.indexOf(start)) + content + mirror.slice(mirror.indexOf(end) + end.length));
      writeDevelopmentFactoryProjectDashboard(control, parent);
    }
  }
  return path;
}

/** Presentation of the checked task source, never a new status owner or acceptance decision. */
export function writeDevelopmentFactoryProjectDashboard(control, workspaceRoot) {
  if (control.warnings.some(w => w.startsWith('Ledger advanced'))) fail('ledger_reconciliation_required');
  const p = control.project;
  const view = { updated_at: p.updated_at, goal: p.goal, candidate: p.candidate,
    tasks: p.tasks, next_task_id: p.next_task_id, q2_acceptance: p.q2_acceptance,
    blockers: p.blockers, resources: p.resources, evidence: p.evidence,
    performance: p.performance, last_cycle: p.last_cycle, history_count: p.history.length,
    warnings: control.warnings.filter(w => !w.startsWith('Human dashboard')),
    user_stories: p.user_stories || [], delivery_stages: p.delivery_stages || [],
    teaching_evaluation: p.teaching_evaluation || null,
    story_states: Object.fromEntries((p.user_stories || []).map(s => [s.id, deriveDevelopmentFactoryStoryState(p, s.id)])),
    stage_states: Object.fromEntries((p.delivery_stages || []).map(s => [s.id, deriveDevelopmentFactoryStageState(p, s.id)])) };
  const template = readFileSync(new URL('../scripts/development-factory-dashboard.html', import.meta.url), 'utf8');
  if (!template.includes('__PROJECT_DATA__')) fail('dashboard_template_missing_data');
  const html = template.replace('__PROJECT_DATA__', JSON.stringify(view).replaceAll('<', '\\u003c'));
  const output = resolve(workspaceRoot, 'data/development-factory/project-dashboard.html');
  writeFileSync(output, html);
  return output;
}

/** Story wording is explanatory; acceptance and evidence stay with their owning tasks/gates. */
export function validateDevelopmentFactoryStories(project) {
  if (project.user_stories === undefined && project.delivery_stages === undefined) return;
  if (!Array.isArray(project.user_stories) || !project.user_stories.length || !Array.isArray(project.delivery_stages)) fail('invalid_stories');
  const tasks = new Map(project.tasks.map(t => [t.id, t]));
  const gates = new Set(project.q2_acceptance.map(g => g.id));
  const evidence = new Set(project.evidence.map(e => e.id));
  const stories = new Set();
  for (const story of project.user_stories) {
    if (!text(story.id) || stories.has(story.id) || !text(story.role) || !text(story.need) || !text(story.purpose)
      || !Array.isArray(story.acceptance) || !story.acceptance.length) fail('invalid_story');
    stories.add(story.id);
    for (const binding of story.acceptance) {
      if (!text(binding.observable) || !tasks.get(binding.task_id)?.acceptance.some(c => c.id === binding.criterion_id)) fail('unknown_story_criterion:' + story.id);
    }
    if ((story.q2_gates || []).some(id => !gates.has(id)) || (story.evidence_refs || []).some(id => !evidence.has(id))) fail('unknown_story_proof:' + story.id);
  }
  const stages = new Set();
  for (const stage of project.delivery_stages) {
    if (!text(stage.id) || stages.has(stage.id) || !text(stage.title) || !text(stage.closure)
      || !Array.isArray(stage.approach) || !stage.approach.length || !Array.isArray(stage.story_ids) || !stage.story_ids.length
      || !Array.isArray(stage.required_story_ids) || !Array.isArray(stage.task_ids) || !stage.task_ids.length
      || !Array.isArray(stage.q2_gates)) fail('invalid_story_stage');
    stages.add(stage.id);
    if ([...stage.story_ids, ...stage.required_story_ids].some(id => !stories.has(id))
      || stage.task_ids.some(id => !tasks.has(id)) || stage.q2_gates.some(id => !gates.has(id))) fail('unknown_stage_requirement:' + stage.id);
  }
  for (const id of tasks.keys()) if (!project.user_stories.some(s => s.acceptance.some(c => c.task_id === id))) fail('task_without_user_story:' + id);
}

export function deriveDevelopmentFactoryStoryState(project, id) {
  const story = project.user_stories?.find(s => s.id === id);
  if (!story) fail('unknown_story:' + id);
  const tasks = new Map(project.tasks.map(t => [t.id, t]));
  const criteria = story.acceptance.map(b => tasks.get(b.task_id)?.acceptance.find(c => c.id === b.criterion_id));
  const gates = (story.q2_gates || []).map(id => project.q2_acceptance.find(g => g.id === id));
  const owners = [...new Set(story.acceptance.map(b => b.task_id))];
  const complete = criteria.every(c => c?.status === 'PASS') && gates.every(g => g?.status === 'PASS')
    && owners.every(id => tasks.get(id)?.status === 'VERIFIED');
  return { status: complete ? 'VERIFIED' : [...criteria, ...gates].some(c => c?.status === 'FAIL') ? 'FAIL' : 'UNVERIFIED',
    passed_criteria: criteria.filter(c => c?.status === 'PASS').length, required_criteria: criteria.length, task_ids: owners };
}

export function deriveDevelopmentFactoryStageState(project, id) {
  const stage = project.delivery_stages?.find(s => s.id === id);
  if (!stage) fail('unknown_stage:' + id);
  const ids = [...new Set([...stage.story_ids, ...stage.required_story_ids])];
  const stories = ids.map(id => deriveDevelopmentFactoryStoryState(project, id));
  const gates = stage.q2_gates.map(id => project.q2_acceptance.find(g => g.id === id));
  const complete = stories.every(s => s.status === 'VERIFIED') && gates.every(g => g?.status === 'PASS')
    && stage.task_ids.every(id => project.tasks.find(t => t.id === id)?.status === 'VERIFIED');
  return { status: complete ? 'VERIFIED' : 'UNVERIFIED',
    missing_stories: ids.filter((id, i) => stories[i].status !== 'VERIFIED'),
    missing_gates: gates.filter(g => g?.status !== 'PASS').map(g => g?.id || 'missing') };
}
