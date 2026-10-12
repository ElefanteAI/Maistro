import { createHash, randomUUID } from 'node:crypto';
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDevelopmentFactoryLedger } from '../lib/development-factory-ledger.js';
import {
  deriveDevelopmentFactoryStageState,
  deriveDevelopmentFactoryStoryState,
  readDevelopmentFactoryProject,
  resolveDevelopmentFactoryWorkspace,
} from '../lib/development-factory-project.js';

const HOST = '127.0.0.1';
const DEFAULT_PORT = 4317;
const MAX_BODY = 8192;
const MAX_EVIDENCE = 1024 * 1024;
const UI_PATH = fileURLToPath(new URL('./development-factory-project-ui.html', import.meta.url));
const hash = value => createHash('sha256').update(value).digest('hex');
const text = value => typeof value === 'string' && value.trim().length > 0;
const safeField = (value, fallback = 'Por confirmar') => text(value) ? value : fallback;

function parseArgs(args) {
  let port = DEFAULT_PORT;
  let workspaceRoot = process.cwd();
  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === '--port') {
      const value = Number(args[++i]);
      if (!Number.isInteger(value) || value < 1 || value > 65535) throw new Error('invalid_port');
      port = value;
    } else if (args[i] === '--workspace') {
      const value = args[++i];
      if (!text(value)) throw new Error('invalid_workspace');
      workspaceRoot = resolve(value);
    } else throw new Error('unknown_argument');
  }
  return { port, workspaceRoot };
}

function json(res, status, value) {
  const body = JSON.stringify(value);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(body),
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
  });
  res.end(body);
}

function safeError(res, status, code) {
  json(res, status, { error: code });
}

function readControl(context) {
  const ledger = openDevelopmentFactoryLedger({
    directory: context.directory,
    evidenceRoot: context.workspaceRoot,
  });
  const events = ledger.read();
  const snapshot = ledger.snapshot();
  const control = readDevelopmentFactoryProject({
    directory: context.directory,
    workspaceRoot: context.workspaceRoot,
    events,
    ...snapshot,
  });
  if (!control || control.warnings.length) throw new Error('project_unreconciled');
  return { control, events };
}

function safeProject(context, control, events) {
  const p = control.project;
  const latestEvent = events.at(-1)?.sha256 || null;
  const candidateFingerprint = hash(JSON.stringify({
    source_commit: p.candidate?.source_commit || null,
    runtime_sha256: p.candidate?.runtime_sha256 || null,
    cartridge_sha256: p.candidate?.cartridge_sha256 || null,
  }));
  const rawProject = readFileSync(control.file);
  const revision = hash(Buffer.concat([rawProject, Buffer.from(`\n${latestEvent || ''}\n${candidateFingerprint}`)]));
  const tasks = p.tasks.map(task => {
    const ledgerTask = control.byId.get(task.factory_task_id || task.id);
    const storyLinks = (p.user_stories || []).filter(story => story.acceptance.some(item => item.task_id === task.id));
    const acceptance = task.acceptance.map(item => ({
      ...item,
      label: item.check,
      observable: storyLinks.flatMap(story => story.acceptance
        .filter(link => link.task_id === task.id && link.criterion_id === item.id)
        .map(link => link.observable)),
      story_titles: storyLinks.filter(story => story.acceptance.some(link => link.task_id === task.id && link.criterion_id === item.id))
        .map(story => story.title || story.id),
    }));
    const scopeFingerprint = hash(JSON.stringify({
      task: {
        id: task.id, title: task.title, status: task.status, owner: task.owner,
        depends_on: task.depends_on, outcomes: task.outcomes, strategy_id: task.strategy_id,
        acceptance: task.acceptance, blocker: task.blocker, resources: task.resources,
        human: task.human || null,
      },
      candidateFingerprint,
    }));
    return {
      id: task.id,
      factory_task_id: task.factory_task_id || null,
      title: safeField(task.human?.title, task.title),
      outcome: safeField(task.human?.outcome, task.next_action),
      area: safeField(task.human?.area, task.outcomes?.join(', ')),
      cause_status: safeField(task.human?.cause_status),
      symptom: safeField(task.human?.symptom),
      cause: safeField(task.human?.cause),
      change: safeField(task.human?.change, task.next_action),
      check: safeField(task.human?.check, acceptance.map(item => item.check).join(' · ')),
      owner: task.human?.owner || task.owner,
      blocker: task.human?.blocker === null ? 'Sin bloqueo previo' : task.human?.blocker || task.blocker,
      scope_note: safeField(task.human?.scope_note),
      next: task.human?.next || task.next_action,
      status: task.status,
      dependencies: task.depends_on,
      outcomes: task.outcomes,
      acceptance,
      evidence_ids: task.evidence,
      resources: task.resources,
      stage_ids: (p.delivery_stages || []).filter(stage => stage.task_ids.includes(task.id)).map(stage => stage.id),
      story_ids: storyLinks.map(story => story.id),
      ledger_status: ledgerTask?.status || null,
      scope_fingerprint: scopeFingerprint,
    };
  });
  const decisionsPath = join(context.directory, 'operator-decisions.jsonl');
  const decisions = readDecisionLog(decisionsPath);
  return {
    revision,
    candidate_fingerprint: candidateFingerprint,
    updated_at: p.updated_at,
    goal: { id: p.goal.id, title: p.goal.title, done_when: p.goal.done_when },
    candidate: {
      source_commit: p.candidate.source_commit,
      runtime_sha256: p.candidate.runtime_sha256,
      cartridge_sha256: p.candidate.cartridge_sha256,
    },
    active_work: p.active_work,
    next_task_id: p.next_task_id,
    human: p.human || {},
    outcomes: p.outcomes,
    q2_acceptance: p.q2_acceptance,
    blockers: p.blockers,
    resources: p.resources,
    performance: p.performance,
    stories: (p.user_stories || []).map(story => ({
      ...story,
      state: deriveDevelopmentFactoryStoryState(p, story.id),
    })),
    stages: (p.delivery_stages || []).map(stage => ({
      ...stage,
      state: deriveDevelopmentFactoryStageState(p, stage.id),
    })),
    tasks,
    evidence: [...control.evidence.values()].map(ref => ({ id: ref.id, path: ref.path, sha256: ref.sha256 })),
    history_count: p.history.length,
    archive: [
      ...p.history.map(item => ({
      task_id: item.task_id,
      title: item.title,
      status: item.recorded_status || item.original_recorded_status || item.disposition,
      evidence_ids: item.evidence || [],
      next_action: item.next_action || null,
      })),
      ...tasks.filter(task => task.status === 'DEFERRED').map(task => ({
        task_id: task.id, title: task.title, status: 'DEFERRED',
        evidence_ids: task.evidence_ids, next_action: task.next,
      })),
    ],
    decisions: decisions.map(decision => {
      const task = tasks.find(item => item.id === decision.task_id);
      const current = Boolean(task && decision.scope_fingerprint === task.scope_fingerprint
        && decision.candidate_fingerprint === candidateFingerprint);
      return { ...decision, current, validity: current ? 'vigente para el alcance y candidato actuales' : 'histórica; alcance o candidato cambió' };
    }),
    warnings: [],
  };
}

function readDecisionLog(path) {
  if (!existsSync(path)) return [];
  const raw = readFileSync(path, 'utf8');
  if (raw.length > 1024 * 1024) throw new Error('decision_log_too_large');
  const rows = raw.split(/\r?\n/).filter(Boolean).map(line => JSON.parse(line));
  if (rows.some(row => !row || !['approve', 'request_changes'].includes(row.action)
    || !text(row.task_id) || !text(row.revision) || !text(row.scope_fingerprint))) throw new Error('invalid_decision_log');
  return rows.slice(-200);
}

function requestHostMatches(req, port) {
  const hostHeader = req.headers.host;
  if (!text(hostHeader)) return false;
  try {
    const host = new URL(`http://${hostHeader}`);
    return ['127.0.0.1', 'localhost'].includes(host.hostname)
      && Number(host.port || 80) === port && host.pathname === '/' && !host.username && !host.password;
  } catch { return false; }
}

function requestOriginMatches(req, port) {
  if (!requestHostMatches(req, port) || !text(req.headers.origin)) return false;
  try {
    const host = new URL(`http://${req.headers.host}`);
    const origin = new URL(req.headers.origin);
    return origin.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(origin.hostname)
      && Number(origin.port || 80) === port && origin.origin === `http://${host.host}`;
  } catch { return false; }
}

async function requestBody(req) {
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY) throw new Error('body_too_large');
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

function containsCredentialLikeText(value) {
  return /(?:api[_-]?key|access[_-]?token|refresh[_-]?token|password|secret|authorization)\s*[:=]\s*\S+/i.test(value)
    || /Bearer\s+[A-Za-z0-9._~+/-]{12,}/i.test(value);
}

function createApp({ port, workspaceRoot }) {
  const routed = resolveDevelopmentFactoryWorkspace({
    workspaceRoot,
    directory: join(workspaceRoot, 'data/development-factory'),
  });
  const context = { workspaceRoot: routed.workspaceRoot, directory: routed.directory, port };
  const server = createServer(async (req, res) => {
    if (req.method === 'GET' && !requestHostMatches(req, port)) return safeError(res, 403, 'loopback_host_required');
    const url = new URL(req.url || '/', `http://${HOST}:${port}`);
    if (req.method === 'GET' && url.pathname === '/health') return json(res, 200, { ok: true });
    if (req.method === 'GET' && url.pathname === '/') {
      try {
        const html = readFileSync(UI_PATH);
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'content-length': html.length,
          'cache-control': 'no-store', 'x-content-type-options': 'nosniff',
          'content-security-policy': "default-src 'self'; connect-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; img-src 'self' data:; base-uri 'none'; frame-ancestors 'none'" });
        return res.end(html);
      } catch { return safeError(res, 503, 'ui_unavailable'); }
    }
    if (req.method === 'GET' && url.pathname === '/api/project') {
      try {
        const { control, events } = readControl(context);
        return json(res, 200, safeProject(context, control, events));
      } catch { return safeError(res, 503, 'project_unavailable_or_unreconciled'); }
    }
    if (req.method === 'GET' && url.pathname === '/api/evidence') {
      try {
        const evidenceId = url.searchParams.get('id');
        if (!text(evidenceId) || url.searchParams.size !== 1) return safeError(res, 400, 'invalid_evidence_reference');
        const { control } = readControl(context);
        const ref = control.evidence.get(evidenceId);
        if (!ref) return safeError(res, 404, 'evidence_not_found');
        const path = resolve(context.workspaceRoot, ref.path);
        const data = readFileSync(path);
        if (data.length > MAX_EVIDENCE) return safeError(res, 413, 'evidence_too_large');
        const body = data.toString('utf8');
        if (body.includes('\u0000')) return safeError(res, 415, 'evidence_not_text');
        return json(res, 200, { id: ref.id, path: ref.path, sha256: ref.sha256, text: redactCredentials(body) });
      } catch { return safeError(res, 503, 'evidence_unavailable'); }
    }
    if (req.method === 'POST' && url.pathname === '/api/decisions') {
      if (!requestOriginMatches(req, port)) return safeError(res, 403, 'loopback_origin_required');
      try {
        const body = await requestBody(req);
        if (!body || typeof body !== 'object' || Array.isArray(body)
          || !['approve', 'request_changes'].includes(body.action)
          || !text(body.task_id) || !text(body.revision) || !text(body.scope_fingerprint)
          || !text(body.candidate_fingerprint) || !text(body.note) || body.note.length > 1000
          || containsCredentialLikeText(body.note)) return safeError(res, 400, 'invalid_decision');
        const { control, events } = readControl(context);
        const current = safeProject(context, control, events);
        const task = current.tasks.find(item => item.id === body.task_id);
        if (!task) return safeError(res, 404, 'task_not_found');
        if (body.revision !== current.revision || body.scope_fingerprint !== task.scope_fingerprint
          || body.candidate_fingerprint !== current.candidate_fingerprint) return safeError(res, 409, 'stale_project_revision');
        const decision = {
          decision_id: randomUUID(),
          created_at: new Date().toISOString(),
          task_id: task.id,
          action: body.action,
          note: body.note.trim(),
          revision: current.revision,
          scope_fingerprint: task.scope_fingerprint,
          candidate_fingerprint: current.candidate_fingerprint,
          statement: 'Decision recorded; execution does not start.',
        };
        appendFileSync(join(context.directory, 'operator-decisions.jsonl'), `${JSON.stringify(decision)}\n`, { encoding: 'utf8', mode: 0o600 });
        return json(res, 201, { decision });
      } catch (error) {
        if (error.message === 'body_too_large') return safeError(res, 413, 'body_too_large');
        return safeError(res, 400, 'invalid_decision_payload');
      }
    }
    return safeError(res, 404, 'not_found');
  });
  return server;
}

function redactCredentials(value) {
  return value
    .replace(/((?:api[_-]?key|access[_-]?token|refresh[_-]?token|password|secret|authorization)\s*[:=]\s*)([^\s,;"']+)/gi, '$1[redacted]')
    .replace(/(Bearer\s+)[A-Za-z0-9._~+/-]{12,}/gi, '$1[redacted]');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const options = parseArgs(process.argv.slice(2));
    const server = createApp(options);
    server.listen(options.port, HOST, () => {
      process.stdout.write(`Development Factory dashboard listening at http://${HOST}:${options.port}\n`);
    });
    server.on('error', () => {
      process.stderr.write('Development Factory dashboard could not start.\n');
      process.exitCode = 1;
    });
  } catch {
    process.stderr.write('Development Factory dashboard configuration is invalid.\n');
    process.exitCode = 1;
  }
}

export { createApp, parseArgs, safeProject };
