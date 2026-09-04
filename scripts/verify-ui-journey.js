#!/usr/bin/env node
/**
 * Deterministic contract gate for the guided student/tutor journey.
 *
 * This intentionally uses the shipped HTML and a real isolated MAESTRO server
 * without adding a browser runtime to the product or installer. Visual and
 * keyboard behavior still receive a native-browser smoke check before partner
 * delivery; this gate protects the structural/data/auth boundaries in CI.
 */

import { spawn } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import net from 'node:net';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const TUTOR_TOKEN = 'ui-journey-contract-token';

function fail(message) {
  throw new Error(message);
}

function requireMatch(source, pattern, message) {
  if (!pattern.test(source)) fail(message);
}

function requireElementIds(html, ids) {
  for (const id of ids) {
    const escaped = id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    requireMatch(html, new RegExp(`\\bid=["']${escaped}["']`), `missing guided-journey element #${id}`);
  }
}

function requireFunctions(html, names) {
  for (const name of names) {
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    requireMatch(html, new RegExp(`(?:async\\s+)?function\\s+${escaped}\\s*\\(`), `missing guided-journey function ${name}()`);
  }
}

function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(error => error ? reject(error) : resolve(port));
    });
  });
}

async function waitForHealth(base, child, serverOutput) {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    if (child.exitCode !== null) {
      fail(`isolated UI server exited ${child.exitCode}: ${serverOutput().slice(-800)}`);
    }
    try {
      const response = await fetch(`${base}/api/health`);
      if (response.ok) return;
    } catch {
      // Server is still starting.
    }
    await new Promise(resolve => setTimeout(resolve, 50));
  }
  fail(`isolated UI server did not become healthy: ${serverOutput().slice(-800)}`);
}

async function fetchJson(base, path) {
  const response = await fetch(`${base}${path}`, {
    headers: { Accept: 'application/json', 'Accept-Language': 'en' },
  });
  const text = await response.text();
  if (!response.ok) fail(`${path} returned ${response.status}: ${text.slice(0, 200)}`);
  try {
    return JSON.parse(text);
  } catch {
    fail(`${path} did not return JSON`);
  }
}

function catalogValue(catalog, path) {
  return path.split('.').reduce((value, key) => value?.[key], catalog);
}

async function stopChild(child) {
  if (!child || child.exitCode !== null) return;
  const exited = new Promise(resolve => child.once('exit', resolve));
  child.kill('SIGTERM');
  await Promise.race([
    exited,
    new Promise(resolve => setTimeout(resolve, 1500)),
  ]);
  if (child.exitCode === null) child.kill('SIGKILL');
}

async function verifyStaticJourney(html) {
  requireMatch(
    html,
    /<link\b[^>]*href=["'](?:\.\/|\/)?vendor\/katex\/katex\.min\.css["']/i,
    'the shipped page must use the bundled KaTeX stylesheet',
  );
  if (/<(?:script|link)\b[^>]*(?:src|href)=["']https?:\/\//i.test(html)
      || /(?:@import\s+url|url\()\s*\(?["']?https?:\/\//i.test(html)) {
    fail('student UI must not load external font, stylesheet, script, or CSS assets');
  }
  if (html.includes('/api/bootstrap/pilot')) {
    fail('student UI must not reference the removed tutor-token bootstrap');
  }

  requireElementIds(html, [
    'activity-library-backdrop',
    'activity-library-dialog',
    'activity-library-title',
    'activity-library-kicker',
    'activity-library-intro',
    'activity-library-step-label',
    'activity-library-options',
    'activity-library-search',
    'activity-library-back',
    'activity-library-close',
    'activity-library-guide',
    'activity-library-owner',
    'activity-library-tutor',
    'activity-breadcrumb',
    'breadcrumb-level',
    'breadcrumb-topic',
    'breadcrumb-activity',
    'activity-library-toggle',
    'tutor-observer-note',
    'tutor-password-backdrop',
    'tutor-password-dialog',
    'tutor-password-form',
    'tutor-password-input',
    'tutor-password-error',
    'tutor-password-cancel',
    'tutor-password-submit',
  ]);

  requireFunctions(html, [
    'loadActivityCatalog',
    'openActivityLibrary',
    'closeActivityLibrary',
    'setActivityLibraryStep',
    'renderActivityLibrary',
    'requestActivityChange',
    'resolveNextActivityContext',
    'showCompletionActions',
    'startQuestion',
    'clearTutorAuthentication',
    'validateTutorToken',
    'requestTutorPassword',
    'closeTutorPasswordDialog',
  ]);

  requireMatch(html, /tutorAuthenticated:\s*false/, 'Tutor View authentication must default to false');
  requireMatch(
    html,
    /async\s+function\s+validateTutorToken\s*\(\s*\)[\s\S]{0,900}fetch\(\s*['"]\/api\/settings\/tutor-token['"][\s\S]{0,900}response\.status\s*===\s*401[\s\S]{0,250}clearTutorAuthentication\s*\(\s*\)[\s\S]{0,120}return\s+false/,
    'invalid tutor-token validation must clear authentication and stay outside Tutor View',
  );
  requireMatch(
    html,
    /async\s+function\s+setTutorView\s*\(\s*enabled\s*\)[\s\S]{0,350}await\s+ensureTutorToken\s*\(\s*\)[\s\S]{0,120}catch[\s\S]{0,80}return\s+false/,
    'Tutor View must validate authentication before it can be enabled',
  );
  requireMatch(
    html,
    /const\s+TUTOR_VIEW_PASSWORD\s*=\s*['"]1234['"]/,
    'Tutor role choice must use the approved partner-test password',
  );
  requireMatch(
    html,
    /id=["']tutor-password-input["'][^>]*type=["']password["'][^>]*autocomplete=["']current-password["']/,
    'Tutor password gate must use a real password input',
  );
  requireMatch(
    html,
    /async\s+function\s+setTutorView\s*\(\s*enabled\s*\)[\s\S]{0,450}await\s+ensureTutorToken\s*\(\s*\)[\s\S]{0,220}await\s+requestTutorPassword\s*\(\s*\)[\s\S]{0,180}state\.tutorView\s*=\s*Boolean\(enabled\)/,
    'Tutor role choice must require the password popup after token validation',
  );
  requireMatch(
    html,
    /tutorPasswordInput\.value\s*!==\s*TUTOR_VIEW_PASSWORD[\s\S]{0,450}tutor_access\.incorrect[\s\S]{0,500}closeTutorPasswordDialog\(true\)/,
    'Tutor password popup must reject a wrong password and accept the approved one',
  );
  requireMatch(
    html,
    /function\s+closeTutorPasswordDialog[\s\S]{0,550}tutorPasswordInput\.value\s*=\s*['"]["']/,
    'Tutor password must be cleared whenever the popup closes',
  );
  requireMatch(
    html,
    /function\s+isLocalOwner\s*\(\s*\)[\s\S]{0,350}state\.tutorAuthenticated\s*===\s*true[\s\S]{0,120}Boolean\(state\.tutorToken\)/,
    'local owner actions must require an authenticated tutor token',
  );

  requireMatch(
    html,
    /fetchJson\(\s*['"]\/api\/cartridges['"]\s*\)/,
    'activity library must discover the complete catalog dynamically',
  );
  const startEndpointCalls = html.match(/fetchJson\(\s*['"]\/api\/start['"]/g) || [];
  if (startEndpointCalls.length !== 1) {
    fail(`student session start must have one code path; found ${startEndpointCalls.length}`);
  }
  requireMatch(html, /\.dataset\.libraryLevel\s*=/, 'level choices must use stable data-library-level controls');
  requireMatch(html, /\.dataset\.libraryTopic\s*=/, 'topic choices must use stable data-library-topic controls');
  requireMatch(html, /\.dataset\.activityId\s*=/, 'activity choices must use stable data-activity-id controls');
  requireMatch(html, /\.dataset\.completionAction\s*=/, 'completion choices must expose a stable action contract');
  for (const action of ['next', 'choose', 'level']) {
    requireMatch(
      html,
      new RegExp(`completionAction\\s*=\\s*['"]${action}['"]`),
      `completion flow is missing the ${action} action`,
    );
  }
  requireMatch(
    html,
    /openActivityLibrary\(\s*\{\s*required:\s*true,\s*step:\s*['"]level['"]\s*\}\s*\)/,
    'a no-question launch must open the required chooser at the level step',
  );
  requireMatch(
    html,
    /resume:\s*Boolean\(savedSessionId\s*&&\s*!options\.forceNew\)/,
    'returning activities must request the saved server session',
  );
  requireMatch(
    html,
    /intro\.session_complete[\s\S]{0,300}showCompletionActions\s*\(/,
    'a resumed completed session must render continuation choices immediately',
  );
  requireMatch(
    html,
    /async\s+function\s+sendMessage\s*\(\s*\)\s*\{[\s\S]{0,500}state\.tutorView[\s\S]{0,120}return/,
    'Tutor View must stop the student message path before /api/chat',
  );
  requireMatch(
    html,
    /interactionDisabled\s*=\s*state\.paused\s*\|\|\s*state\.tutorView[\s\S]{0,300}sendBtn\.disabled\s*=\s*interactionDisabled[\s\S]{0,300}resetBtn\.disabled\s*=\s*interactionDisabled[\s\S]{0,300}messageInput\.disabled\s*=\s*interactionDisabled/,
    'Tutor View must disable message, send, and reset controls',
  );
  requireMatch(
    html,
    /async\s+function\s+resetCurrent\s*\(\s*\)\s*\{[\s\S]{0,200}state\.tutorView[\s\S]{0,80}return/,
    'Tutor View must stop the student reset path',
  );
  requireMatch(
    html,
    /body\.tutor-view[^\n{]*\.composer[\s\S]{0,160}\{[^}]*display:\s*none/,
    'Tutor View must hide the student composer',
  );
  requireMatch(
    html,
    /activityLibraryDialog[^\n]*\.focus\(\s*\{\s*preventScroll:\s*true\s*\}\s*\)/,
    'activity chooser must focus without scrolling away from its heading',
  );
  requireMatch(
    html,
    /activityLibraryDialog[^\n]*\.scrollTop\s*=\s*0/,
    'activity chooser must reset to the top when it opens',
  );
}

async function verifyServedCatalog(base) {
  const locales = await fetchJson(base, '/api/locales');
  if (locales.default !== 'en') fail('served UI locale default must remain English');
  if (!Array.isArray(locales.supported) || !['en', 'fr'].every(locale => locales.supported.includes(locale))) {
    fail('served UI locales must include English and French');
  }

  const [enCatalog, frCatalog, activities] = await Promise.all([
    fetchJson(base, '/api/locale/en'),
    fetchJson(base, '/api/locale/fr'),
    fetchJson(base, '/api/cartridges'),
  ]);
  if (!Array.isArray(activities) || activities.length === 0) fail('activity catalog is empty');

  const ids = new Set();
  const levels = new Set();
  const types = new Set();
  const privateFields = ['concept_order', 'concept_states', 'final_answer', 'solution_path', 'guardrails'];
  for (const activity of activities) {
    for (const key of ['id', 'title', 'type', 'level', 'concepts']) {
      if (activity[key] === undefined || activity[key] === null || activity[key] === '') {
        fail(`activity catalog item is missing ${key}: ${JSON.stringify(activity)}`);
      }
    }
    if (!Number.isInteger(activity.concepts) || activity.concepts < 1) {
      fail(`activity catalog ${activity.id} has an invalid public concept count`);
    }
    if (ids.has(activity.id)) fail(`activity catalog repeats ${activity.id}`);
    ids.add(activity.id);
    levels.add(activity.level);
    types.add(activity.type);
    const leaked = privateFields.filter(key => Object.hasOwn(activity, key));
    if (leaked.length) fail(`activity catalog ${activity.id} leaks ${leaked.join(', ')}`);
  }

  for (const level of levels) {
    const filtered = await fetchJson(base, `/api/cartridges?level=${encodeURIComponent(level)}`);
    const expectedIds = activities.filter(activity => activity.level === level).map(activity => activity.id);
    const actualIds = filtered.map(activity => activity.id);
    if (JSON.stringify(actualIds) !== JSON.stringify(expectedIds)) {
      fail(`level filter ${level} does not match the dynamically discovered catalog`);
    }
  }

  for (const type of types) {
    const path = `activity_library.topics.${type}`;
    for (const [locale, catalog] of [['en', enCatalog], ['fr', frCatalog]]) {
      const label = catalogValue(catalog, path);
      if (typeof label !== 'string' || !label.trim()) {
        fail(`${locale} UI catalog has no non-empty topic label for live type ${type}`);
      }
    }
  }

  return {
    activityCount: activities.length,
    levelCount: levels.size,
    topicCount: types.size,
    firstActivityId: activities[0].id,
  };
}

async function verifyTutorSecurityBoundary(base, activityId) {
  const bootstrap = await fetch(`${base}/api/bootstrap/pilot`, {
    headers: { Accept: 'application/json' },
  });
  const bootstrapBody = await bootstrap.text();
  if (bootstrap.status !== 404) {
    fail(`removed tutor bootstrap returned ${bootstrap.status} instead of 404`);
  }
  if (bootstrapBody.includes(TUTOR_TOKEN) || /tutor[_-]?token/i.test(bootstrapBody)) {
    fail('removed tutor bootstrap response exposed tutor-token material');
  }

  const validate = token => fetch(`${base}/api/settings/tutor-token`, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ token }),
  });
  const invalidValidation = await validate(`${TUTOR_TOKEN}-invalid`);
  if (invalidValidation.status !== 401) {
    fail(`invalid UI tutor token validation returned ${invalidValidation.status}`);
  }
  const validValidation = await validate(TUTOR_TOKEN);
  if (validValidation.status !== 200) {
    fail(`valid UI tutor token validation returned ${validValidation.status}`);
  }

  const invalidTutorPayload = await fetch(`${base}/api/cartridge/${encodeURIComponent(activityId)}/tutor`, {
    headers: { 'X-Maestro-Tutor-Token': `${TUTOR_TOKEN}-invalid` },
  });
  if (invalidTutorPayload.status !== 401) {
    fail(`invalid UI tutor token reached tutor payload (${invalidTutorPayload.status})`);
  }
  const tutorPayloadResponse = await fetch(
    `${base}/api/cartridge/${encodeURIComponent(activityId)}/tutor`,
    { headers: { 'X-Maestro-Tutor-Token': TUTOR_TOKEN, 'Accept-Language': 'en' } },
  );
  const tutorPayload = await tutorPayloadResponse.json();
  if (tutorPayloadResponse.status !== 200
      || tutorPayload.question_id !== activityId
      || !tutorPayload.concepts
      || typeof tutorPayload.concepts !== 'object') {
    fail(`authenticated Tutor View payload failed for ${activityId}`);
  }
}

async function main() {
  const port = await freePort();
  const base = `http://127.0.0.1:${port}`;
  let output = '';
  const server = spawn(process.execPath, ['server.js'], {
    cwd: root,
    env: {
      ...process.env,
      PORT: String(port),
      MAESTRO_STUDENT_OPENING: 'deterministic',
      MAESTRO_SESSION_INSIGHTS_ENABLED: 'false',
      MAESTRO_TUTOR_TOKEN: TUTOR_TOKEN,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  server.stdout.on('data', chunk => { output += chunk.toString(); });
  server.stderr.on('data', chunk => { output += chunk.toString(); });

  try {
    await waitForHealth(base, server, () => output);
    const pageResponse = await fetch(`${base}/`);
    if (!pageResponse.ok) fail(`/ returned ${pageResponse.status}`);
    const html = await pageResponse.text();
    await verifyStaticJourney(html);
    const catalog = await verifyServedCatalog(base);
    await verifyTutorSecurityBoundary(base, catalog.firstActivityId);
    console.log(
      `UI JOURNEY CONTRACT: GREEN (${catalog.activityCount} activities; ${catalog.levelCount} levels; ${catalog.topicCount} topics; Tutor auth closed)`,
    );
  } finally {
    await stopChild(server);
  }
}

main().catch(error => {
  console.error(`UI JOURNEY CONTRACT: RED — ${error.message}`);
  process.exit(1);
});
