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
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import net from 'node:net';
import vm from 'node:vm';
import { discoverCartridgeEntries } from '../lib/cartridge-discovery.js';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const TUTOR_TOKEN = 'configured-ui-tutor-token';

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

function shippedFunction(html, name) {
  const match = html.match(new RegExp(`      (?:async )?function ${name}\\([^]*?\\n      \\}`));
  assert.ok(match, `missing shipped ${name}`);
  return match[0];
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
    'lens-details',
    'lens-details-title',
    'lens-details-copy',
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
    'hasExplicitEmptyProgress',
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
  const emptyProgress = vm.createContext({ Number });
  vm.runInContext(shippedFunction(html, 'hasExplicitEmptyProgress'), emptyProgress);
  const emptyCases = [
    [{ lit_count: 0, analytics: { turns: 0 } }, true, 'legacy numeric zero'],
    [{ lit_count: 0, analytics: { turns: { student: 0 } } }, true, 'nested numeric zero'],
    [{ lit_count: 0, analytics: { turns: { student: 1 } } }, false, 'nested nonzero'],
    [{ lit_count: 0 }, false, 'missing analytics'],
    [{ lit_count: 0, analytics: null }, false, 'null analytics'],
    [{ lit_count: 0, analytics: { turns: { student: '0' } } }, false, 'malformed nested count'],
    [{ lit_count: '0', analytics: { turns: { student: 0 } } }, false, 'malformed lit count'],
    [{ lit_count: 1, analytics: { turns: { student: 0 } } }, false, 'nonzero lit count'],
  ];
  for (const [intro, expected, label] of emptyCases) {
    assert.equal(emptyProgress.hasExplicitEmptyProgress(intro), expected, `empty-session guard: ${label}`);
  }
  requireMatch(
    html,
    /async\s+function\s+setTutorView\s*\(\s*enabled\s*\)[\s\S]{0,350}await\s+ensureTutorToken\s*\(\s*\)[\s\S]{0,120}catch[\s\S]{0,80}return\s+false/,
    'Tutor View must validate authentication before it can be enabled',
  );
  assert.doesNotMatch(html, /TUTOR_VIEW_PASSWORD|['"]1234['"]/, 'Tutor UI must not contain a hard-coded login credential');
  requireMatch(
    html,
    /id=["']tutor-password-input["'][^>]*type=["']password["'][^>]*autocomplete=["']current-password["']/,
    'Tutor password gate must use a real password input',
  );
  requireMatch(
    html,
    /async\s+function\s+setTutorView\s*\(\s*enabled\s*\)[\s\S]{0,250}await\s+requestTutorPassword\s*\(\s*\)[\s\S]{0,250}await\s+ensureTutorToken\s*\(\s*\)[\s\S]{0,180}state\.tutorView\s*=\s*Boolean\(enabled\)/,
    'Tutor role choice must collect the password before requiring authentication, and authenticate before entering Tutor View',
  );
  requireMatch(
    html,
    /if\s*\(!state\.tutorAuthenticated\)[\s\S]{0,100}saveTutorToken\(els\.tutorPasswordInput\.value\)[\s\S]{0,100}if\s*\(!await validateTutorToken\(\)\)[\s\S]{0,120}return;/,
    'A fresh local Tutor login must validate the supplied credential with the server, not only the client password check',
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
    /async\s+function\s+sendMessage\s*\([^)]*\)\s*\{[\s\S]{0,500}state\.tutorView[\s\S]{0,120}return/,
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

async function verifyMessageRecovery(html) {
  // Execute the shipped request/composer functions with simulated HTTP results.
  // No copied implementation, browser automation, provider calls or real chats.
  const extract = name => shippedFunction(html, name);
  const code = ['fetchJson', 'sendMessage', 'updatePauseUI', 'hasActiveStudentWork', 'applyAuthoritativeSessionStatus'].map(extract).join('\n');
  const catalogs = Object.fromEntries(await Promise.all(['en', 'fr'].map(async locale => [
    locale, JSON.parse(await readFile(join(root, 'data', 'i18n', 'ui', `${locale}.json`), 'utf8')),
  ])));
  const response = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body });
  const success = () => response(200, {
    response: 'A bounded tutor reply.', lit_count: 1, total_concepts: 5,
    concept_states: { goal: 'LIT' }, input_affordances: [], mode: 'ollama',
  });
  const deferred = () => {
    let resolve, reject;
    const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
    return { promise, resolve, reject };
  };
  function harness(fetchResult, locale = 'en') {
    const requests = [], messages = [];
    const state = {
      currentId: 'activity-a', sessionId: 'session-a', locale, messageDrafts: new Map(),
      paused: false, tutorView: false, sending: false, questionLoading: false,
      studentHasResponded: false, lastLitCount: 0, activeProvider: 'ollama',
    };
    const els = {
      messageInput: { value: '  My calculation  ', disabled: false, focus() { this.focused = true; } },
      sendBtn: { disabled: false }, resetBtn: { disabled: false }, statusMode: {},
      affordanceRow: { querySelectorAll: () => [] },
    };
    const context = vm.createContext({
      state, els, Headers, URLSearchParams, _activeRequestToken: 1,
      window: { location: { hostname: '127.0.0.1', search: '' } },
      document: {
        body: { classList: { contains: name => name === 'student-deploy' } },
        // updatePauseUI queries the ask/help affordance button (learner_action
        // UI contract); a null result exercises its guarded path.
        getElementById: () => null,
      },
      t: key => catalogValue(catalogs[locale], key),
      isTutorApiUrl: () => false,
      fetch: async (...args) => { requests.push(args); return fetchResult(...args); },
      appendMessage: (role, text) => { messages.push({ role, text }); },
      showTypingIndicator: () => { state.typing = true; },
      hideTypingIndicator: () => { state.typing = false; },
      ...Object.fromEntries([
        'renderConcepts', 'updateProgress', 'renderAffordances', 'updateDegradedBanner',
        'updateKPIs', 'updatePedagogyBadge', 'updateTestInsightsPanel', 'loadTutorDashboard',
        'loadCurrentSessionInsight', 'showCompletionActions', 'loadSessionHistory',
      ].map(name => [name, () => {}])),
    });
    vm.runInContext(code, context);
    return { context, state, els, requests, messages };
  }
  const released = h => {
    assert.equal(h.state.sending, false);
    assert.equal(h.state.typing, false);
    for (const key of ['sendBtn', 'resetBtn', 'messageInput']) assert.equal(h.els[key].disabled, false, `${key} remained disabled`);
  };
  for (const locale of ['en', 'fr']) {
    for (const [status, error] of [[503, 'tutor_turn_failed'], [409, 'turn_in_progress'], [409, 'session_changed']]) {
      const localized = locale === 'fr' ? 'Tes progrès sont conservés. Réessaie.' : 'Your earlier progress is saved. Please try again.';
      const h = harness(async () => response(status, { error, message: localized, recoverable: true }), locale);
      await h.context.sendMessage();
      assert.equal(h.requests.length, 1, 'recoverable HTTP error automatically retried a POST');
      assert.equal(h.els.messageInput.value, '  My calculation  ', 'failed learner draft was lost');
      assert.equal(h.state.studentHasResponded, false, 'failed turn was marked accepted');
      assert.equal(h.state.lastLitCount, 0);
      assert.deepEqual(h.messages, [{ role: 'tip', text: localized }], 'internal error code appeared as a tutor turn');
      assert.equal(new Headers(h.requests[0][1].headers).get('Accept-Language'), locale);
      assert.equal(JSON.parse(h.requests[0][1].body).locale, locale);
      released(h);
    }
    for (const kind of ['transport', 'unreadable']) {
      const h = harness(async () => {
        if (kind === 'transport') throw new TypeError('Failed to fetch');
        return { ok: true, status: 200, json: async () => { throw new SyntaxError('Unexpected token PRIVATE'); } };
      }, locale);
      await h.context.sendMessage();
      assert.equal(h.requests.length, 1, 'ambiguous submission was automatically retried');
      assert.equal(h.els.messageInput.value, '  My calculation  ');
      assert.equal(h.state.studentHasResponded, false);
      assert.deepEqual(h.messages, [{ role: 'tip', text: catalogs[locale].errors[kind === 'transport' ? 'connection_failed' : 'reply_unconfirmed'] }]);
      released(h);
    }
  }

  const waiting = deferred();
  const h = harness(() => waiting.promise);
  const first = h.context.sendMessage();
  assert.equal(h.state.sending, true);
  assert.equal(h.context.hasActiveStudentWork(), true, 'pending draft bypasses activity-leave confirmation');
  assert.equal(h.els.messageInput.disabled, true);
  assert.equal(h.messages.length, 0, 'pending draft looked like accepted conversation');
  await h.context.sendMessage();
  assert.equal(h.requests.length, 1, 'Enter submitted the same pending message twice');
  waiting.resolve(success());
  await first;
  assert.deepEqual(h.messages.map(item => item.role), ['user', 'assistant']);
  assert.equal(h.state.studentHasResponded, true);
  assert.equal(h.state.lastLitCount, 1);
  assert.equal(h.els.messageInput.value, '');
  assert.equal(h.state.messageDrafts.size, 0);
  released(h);

  for (const outcome of ['success', 'error']) {
    const late = deferred();
    const stale = harness(() => late.promise);
    const oldTurn = stale.context.sendMessage();
    // startQuestion owns a new token, session, composer and loading state.
    stale.context._activeRequestToken++;
    stale.state.currentId = 'activity-b';
    stale.state.sessionId = 'session-b';
    stale.state.sending = true;
    stale.els.messageInput.value = 'New activity draft';
    if (outcome === 'success') late.resolve(success());
    else late.reject(new TypeError('connection lost'));
    await oldTurn;
    assert.equal(stale.els.messageInput.value, 'New activity draft', 'stale result overwrote another activity draft');
    assert.equal(stale.messages.length, 0, 'stale result contaminated another activity conversation');
    assert.equal(stale.state.lastLitCount, 0);
    assert.equal(stale.state.sending, true, 'stale finally released a newer request');
    assert.equal(stale.els.sendBtn.disabled, true);
    assert.equal(stale.state.messageDrafts.has('session-a:activity-a'), outcome === 'error');
  }
  const rendering = harness(async () => success());
  rendering.context.renderConcepts = () => { throw new Error('render failed PRIVATE'); };
  await rendering.context.sendMessage();
  assert.equal(rendering.els.messageInput.value, '', 'accepted message was restored for accidental resubmission');
  assert.equal(rendering.messages.at(-1).text, catalogs.en.errors.reply_display_failed);
  released(rendering);
  requireMatch(extract('startQuestion'), /messageDrafts\.set[\s\S]*messageDrafts\.get/, 'activity changes must save and restore session-specific drafts');
  for (const locale of ['en', 'fr']) {
    const elements = new Map();
    const analytics = {
      mastery: { total: 7, lit: 2, percent: 29, last_concept_delta: 0 },
      turns: { student: 4, productive: 4, idle: 0, idle_ratio: 0, current_idle_streak: 0, turns_per_lit_concept: 2 },
      modes: { current: 'ollama' }, quality: {}, last_turn_flags: {},
    };
    const badges = vm.createContext({
      state: { sessionAnalytics: analytics },
      document: { getElementById: id => {
        if (!elements.has(id)) elements.set(id, { style: {}, textContent: '', className: '' });
        return elements.get(id);
      } },
      t: (key, values = {}) => String(catalogValue(catalogs[locale], key)).replace(/\{(\w+)\}/g, (_, name) => values[name]),
      formatQualityStatus: value => value,
      updateTutorLens() {},
    });
    vm.runInContext(extract('updateKPIs'), badges);
    badges.updateKPIs();
    assert.equal(elements.get('kpi-turns-tag').textContent, catalogs[locale].kpi.messages_recorded);
    assert.equal(elements.get('kpi-momentum-tag').textContent, catalogs[locale].kpi.teaching_unassessed,
      'participation counters must not certify useful teaching');
    assert.doesNotMatch(elements.get('kpi-momentum-tag').className, /tag-good/);
    analytics.mastery.last_concept_delta = 1;
    badges.updateKPIs();
    assert.equal(elements.get('kpi-momentum').textContent, '+1', 'verified progress remains visible');
    analytics.last_turn_flags.desync = true;
    badges.updateKPIs();
    assert.equal(elements.get('kpi-momentum-tag').textContent, catalogs[locale].kpi.review_reply,
      'known reply failure must override a favorable gain');
    analytics.last_turn_flags.desync = false;
    analytics.modes.current = 'guardrail';
    badges.updateKPIs();
    assert.equal(elements.get('kpi-momentum-tag').textContent, catalogs[locale].kpi.review_reply);
  }
  for (const locale of ['en', 'fr']) {
    const details = { hidden: true, textContent: '' };
    const elements = {
      lensEvidenceCard: {}, lensEvidenceTitle: {}, lensEvidenceCopy: {},
      lensMoveCard: {}, lensMoveTitle: {}, lensMoveCopy: {},
      lensWatchCard: {}, lensWatchTitle: {}, lensWatchCopy: {},
      lensDetails: details, lensDetailsTitle: {}, lensDetailsCopy: details,
    };
    const context = vm.createContext({
      state: {
        locale,
        sessionAnalytics: {
          turns: { student: 2 }, last_turn_flags: {}, quality: {},
          tutor_debrief: {
            demonstrated: [{ description: 'verified idea', turn: 1, support_status: 'evidence_after_logged_support' }],
            support: [{ description: 'available help', turn: 1, subsequent_evidence_turn: null }],
            unresolved_support: [{ description: 'unresolved idea', turn: 2, reason: 'tutor_support_unavailable' }],
            unassessed: [{ description: 'unassessed idea' }, { description: 'another unassessed idea' }],
            follow_up: [{ description: 'unresolved idea', reason: 'observed_difficulty_needs_check' }],
            interpretation_uncertainty_count: 1,
            coverage: 'recorded_events_only_not_causal_or_exhaustive',
          },
        },
      },
      els: elements,
      t: (key, values = {}) => String(catalogValue(catalogs[locale], key)).replace(/\{(\w+)\}/g, (_, name) => values[name]),
    });
    vm.runInContext(`${shippedFunction(html, 'setLensDecision')}\n${shippedFunction(html, 'updateTutorLens')}`, context);
    context.updateTutorLens();
    assert.equal(details.hidden, false, `${locale} Tutor details should be visible`);
    assert.match(details.textContent, /unresolved idea/);
    assert.match(details.textContent, /unassessed idea/);
    assert.match(details.textContent, /another unassessed idea/);
    assert.match(details.textContent, /evidence after recorded help|preuve après un soutien consigné/i);
    assert.match(details.textContent, /check the recorded difficulty|vérifier la difficulté consignée/i);
    assert.doesNotMatch(details.textContent, /tutor_support_unavailable/);
    assert.doesNotMatch(details.textContent, /observed_difficulty_needs_check/);
    assert.match(details.textContent, /1/);
    assert.match(details.textContent, /recorded|consign|consigné/i);
    assert.match(elements.lensWatchCopy.textContent, /system limitation|limite du système/i);
    assert.doesNotMatch(elements.lensWatchCopy.textContent, /tutor_support_unavailable/);
  }
  console.log('UI MESSAGE RECOVERY: GREEN (EN/FR 503/409, transport ambiguity, retained drafts, no duplicate posts, stale activity isolation)');
  console.log('TUTOR EVIDENCE DISPLAY: GREEN (EN/FR factual counters, open unresolved/unassessed items, limits, no implied teaching approval, failure overrides gain)');
}

async function verifyHistoryDebriefs(html) {
  const extract = name => shippedFunction(html, name);
  const labels = {
    'tutor_lens.debrief_demonstrated_item': 'Recorded evidence (turn {turn}): {concept} — {status}.',
    'tutor_lens.debrief_status_after_support': 'evidence after recorded help',
    'tutor_lens.debrief_status_independence_unassessed': 'independence not assessed',
    'tutor_lens.debrief_support_pending': '{concept}: event on turn {turn}; no later evidence recorded',
    'tutor_lens.debrief_support_followed': '{concept}: event on turn {turn}; evidence recorded on turn {later}',
    'tutor_lens.debrief_unresolved_item': 'Still unresolved (turn {turn}): {concept} — {reason}',
    'tutor_lens.debrief_follow_up_item': 'Follow-up: {concept} — {reason}',
    'tutor_lens.debrief_unassessed_item': 'Not assessed: {concept} — this is not an error or proof of mastery.',
    'tutor_lens.debrief_reason_observed_difficulty': 'check the recorded difficulty',
    'tutor_lens.debrief_reason_unknown': 'reason not specified',
    'tutor_lens.debrief_not_recorded': 'not recorded',
    'history.debrief_unavailable': 'Recorded lesson details are unavailable.',
    'history.debrief_no_items': 'No recorded debrief items are available.',
    'history.debrief_failed': 'Lesson details could not be loaded.',
  };
  const t = (key, values = {}) => String(labels[key] || key).replace(/\{(\w+)\}/g, (_, name) => values[name]);
  const copy = { textContent: 'loading' };
  const historyList = { querySelector: () => copy };
  const state = { tutorView: true, tutorAuthenticated: true, studentId: 'student-a', historyRequestId: 1 };
  const els = { historyList };
  const baseReport = {
    analytics: { tutor_debrief: {
      demonstrated: [{ description: 'strategy', turn: 1, support_status: 'evidence_after_logged_support' }],
      support: [{ description: 'available help', turn: 1, subsequent_evidence_turn: null }],
      unresolved_support: [{ description: 'difficulty', turn: 2, reason: 'observed_difficulty_needs_check' }],
      follow_up: [{ description: 'difficulty', reason: 'observed_difficulty_needs_check' }],
      unassessed: [{ description: 'unused method' }],
    } },
  };
  const context = vm.createContext({ state, els, t, CSS: { escape: value => value }, console: { error() {} } });
  vm.runInContext(`${extract('historyDebriefReason')}\n${extract('renderHistoryDebrief')}\n${extract('loadSessionHistoryDebriefs')}`, context);
  const before = JSON.stringify(state);
  context.renderHistoryDebrief(copy, baseReport);
  assert.match(copy.textContent, /strategy/);
  assert.match(copy.textContent, /evidence after recorded help/);
  assert.match(copy.textContent, /available help/);
  assert.match(copy.textContent, /check the recorded difficulty/);
  assert.match(copy.textContent, /unused method/);
  assert.doesNotMatch(copy.textContent, /observed_difficulty_needs_check/);
  assert.equal(JSON.stringify(state), before, 'history debrief rendering changed active session state');

  let fetches = 0;
  let resolveReport;
  const pending = new Promise(resolve => { resolveReport = resolve; });
  context.fetchJson = async () => { fetches += 1; return pending; };
  copy.textContent = 'loading';
  const request = context.loadSessionHistoryDebriefs([{ session_id: 'session-a', cartridge_id: 'activity-a' }], 1, 'student-a');
  state.historyRequestId = 2;
  resolveReport(baseReport);
  await request;
  assert.equal(fetches, 1);
  assert.equal(copy.textContent, 'loading', 'stale history response overwrote newer history state');

  state.tutorView = false;
  state.historyRequestId = 3;
  await context.loadSessionHistoryDebriefs([{ session_id: 'session-b', cartridge_id: 'activity-a' }], 3, 'student-a');
  assert.equal(fetches, 1, 'Student mode fetched private saved debrief data');
  state.tutorView = true;
  state.tutorAuthenticated = false;
  await context.loadSessionHistoryDebriefs([{ session_id: 'session-c', cartridge_id: 'activity-a' }], 3, 'student-a');
  assert.equal(fetches, 1, 'unauthenticated history fetched private saved debrief data');
  console.log('TUTOR HISTORY DEBRIEF: GREEN (authenticated report details, no transcript, Student/auth isolation, stale-response guard)');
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
  const authored = discoverCartridgeEntries().find(entry => entry.cartridge.question_id === activityId)?.cartridge;
  assert.deepEqual(tutorPayload.concept_order, authored.concept_order, 'Tutor payload must preserve authored graph order');
  assert.equal(new Set(tutorPayload.concept_order).size, tutorPayload.concept_order.length);
  assert.deepEqual([...Object.keys(tutorPayload.concepts)].sort(), [...tutorPayload.concept_order].sort());
  assert.equal(tutorPayload.meta.tutor_only, true);
  for (const concept of Object.values(tutorPayload.concepts)) {
    for (const key of ['evidence_keywords', 'evidence_validations', 'numeric_validation', 'validation_pattern']) {
      assert.equal(Object.hasOwn(concept, key), false, `Tutor support leaked private validator ${key}`);
    }
  }
  const payloads = {};
  for (const locale of ['en', 'fr']) {
    const tutorResponse = await fetch(`${base}/api/cartridge/${activityId}/tutor`, {
      headers: { 'X-Maestro-Tutor-Token': TUTOR_TOKEN, 'Accept-Language': locale },
    });
    assert.equal(tutorResponse.status, 200);
    const support = await tutorResponse.json();
    assert.deepEqual(support.concept_order, authored.concept_order, `${locale} Tutor order drifted`);
    assert.equal(support.meta.locale, locale);
    for (const token of ['', TUTOR_TOKEN]) {
      const studentResponse = await fetch(`${base}/api/cartridge/${activityId}`, {
        headers: { 'X-Maestro-Response-Plane': 'student', 'X-Maestro-Tutor-Token': token, 'Accept-Language': locale },
      });
      assert.equal(studentResponse.status, 200);
      const student = await studentResponse.json();
      for (const key of ['concepts', 'concept_order', 'concept_states', 'final_answer', 'solution_path', 'guardrails']) {
        assert.equal(Object.hasOwn(student, key), false, `${locale} Student plane leaked ${key} with ${token ? 'valid' : 'no'} Tutor auth`);
      }
      payloads[locale] = { student, support };
    }
  }
  const unauthenticated = await fetch(`${base}/api/cartridge/${activityId}/tutor`);
  assert.equal(unauthenticated.status, 401, 'private graph requires authentication');
  console.log('TUTOR GRAPH API: GREEN (authored order; EN/FR private hydration; Student plane remains graph-free)');
  return payloads;
}

async function verifyTutorHydration(html, payloads) {
  const failures = [];
  const check = async (name, action) => {
    try { await action(); } catch (error) { failures.push(`${name}: ${error.message.split('\n')[0]}`); }
  };
  const code = ['loadTutorSupport', 'loadCurrentSessionInsight', 'renderConcepts', 'renderConceptListInto',
    'updateFocusPanel', 'getActiveConceptId', 'renderTutorSupport', 'friendlyConceptText', 'escapeHtml',
    'setTutorView', 'clearTutorAuthentication', 'applyAuthoritativeSessionStatus'].map(name => shippedFunction(html, name)).join('\n');
  const deferred = () => { let resolve; const promise = new Promise(yes => { resolve = yes; }); return { promise, resolve }; };
  const element = () => ({
    children: [], textContent: '', className: '',
    get innerHTML() { return this.content || ''; },
    set innerHTML(value) { this.content = value; this.children = []; },
    appendChild(child) { this.children.push(child); },
    querySelectorAll() { return this.children; },
    classList: { add() {}, remove() {}, toggle() {} }, addEventListener() {},
  });
  function harness(locale = 'en') {
    const { student, support } = payloads[locale];
    const order = support.concept_order;
    assert.ok(order.length >= 4, 'hydration fixture needs distinct completed, blocked and unlit nodes');
    const state = {
      locale, tutorView: true, tutorAuthenticated: true, tutorToken: TUTOR_TOKEN,
      tutorViewEpoch: 0, tutorInsightRequest: 0,
      currentId: student.question_id, currentCartridge: structuredClone(student), sessionId: 'tutor-session-a',
      tutorSupport: null, _prevConceptStates: {}, sessionEvents: [],
      conceptStates: Object.fromEntries(order.map((id, index) => [id, index === 0 ? 'LIT' : index < 3 ? 'BLOCKED' : 'UNLIT'])),
      sessionAnalytics: { mastery: { lit: 1, total: order.length, active_concept_id: order[2],
        active_concept_description: support.concepts[order[2]].description, pending_evidence_count: 1 } },
    };
    const els = Object.fromEntries(['conceptList', 'testConceptList', 'focusChip', 'focusTitle', 'focusCopy', 'tutorSupportCopy'].map(key => [key, element()]));
    const context = vm.createContext({
      state, els, _activeRequestToken: 1, console: { error() {} },
      document: { createElement: element, body: element(), querySelectorAll: () => [] },
      sessionStorage: { removeItem() {} },
      t: (key, values = {}) => `${key} ${Object.values(values).join(' ')}`.trim(),
      fetchJson: async () => structuredClone(support),
      ensureTutorToken: async () => true, requestTutorPassword: async () => true,
      updatePauseUI() {}, updateTestInsightsPanel() {}, updateTutorLens() {}, updateKPIs() {},
      loadTutorDashboard() {}, renderActivityLibrary() {},
    });
    vm.runInContext(code, context);
    return { state, els, context, support, order };
  }
  for (const locale of ['en', 'fr']) {
    await check(`${locale} private graph hydration and authoritative frontier`, async () => {
      const h = harness(locale), before = JSON.stringify(h.state.currentCartridge);
      await h.context.loadTutorSupport();
      assert.equal(h.els.conceptList.children.length, h.order.length);
      assert.equal(h.els.testConceptList.children.length, h.order.length);
      for (const [index, id] of h.order.entries()) {
        assert.ok(h.els.conceptList.children[index].innerHTML.includes(h.context.escapeHtml(h.support.concepts[id].description)));
      }
      assert.ok(h.els.focusCopy.textContent.includes(h.context.friendlyConceptText(h.support.concepts[h.order[2]].description)), 'focus ignored analytics frontier');
      assert.ok(h.els.focusCopy.textContent.includes('tracker.pending_evidence_copy'));
      assert.equal(JSON.stringify(h.state.currentCartridge), before, 'private graph was merged into Student cartridge');
      await h.context.setTutorView(false);
      assert.equal(h.state.tutorSupport, null);
      assert.equal(h.els.conceptList.children.length, 0, 'Student role retained private graph cards');
      assert.equal(h.els.testConceptList.children.length, 0);
      assert.equal(h.els.tutorSupportCopy.textContent, 'tutor_actions.support_empty');
    });
  }
  await check('support-only active frontier before analytics', async () => {
    const h = harness();
    h.state.sessionAnalytics = null;
    await h.context.loadTutorSupport();
    assert.equal(h.context.getActiveConceptId(), h.order[1], 'active fallback must use authenticated graph order');
    assert.notEqual(h.els.tutorSupportCopy.textContent, 'tutor_actions.support_empty');
  });
  await check('missing graph data is not completion', () => {
    const h = harness();
    h.state.sessionAnalytics = { mastery: { lit: 1, total: h.order.length, completed: false } };
    h.context.renderConcepts();
    assert.notEqual(h.els.focusTitle.textContent, 'tracker.focus_complete_title', 'loading private graph falsely announced completion');
  });
  await check('fresh session insight rerenders graph and focus', async () => {
    const h = harness();
    await h.context.loadTutorSupport();
    const states = Object.fromEntries(h.order.map((id, index) => [id, index < 3 ? 'LIT' : index === 3 ? 'BLOCKED' : 'UNLIT']));
    h.context.fetchJson = async () => ({ concept_states: states, events: [{ type: 'concept_lit' }],
      analytics: { mastery: { active_concept_id: h.order[3], active_concept_description: h.support.concepts[h.order[3]].description } } });
    await h.context.loadCurrentSessionInsight();
    assert.match(h.els.conceptList.children[2].className, /\blit\b/);
    assert.ok(h.els.focusCopy.textContent.includes(h.context.friendlyConceptText(h.support.concepts[h.order[3]].description)));
  });
  await check('authentication loss clears private graph', async () => {
    const h = harness();
    await h.context.loadTutorSupport();
    h.context.clearTutorAuthentication();
    assert.equal(h.state.tutorSupport, null, 'expired authentication retained private support');
    assert.equal(h.els.conceptList.children.length, 0, 'expired authentication retained graph cards');
  });
  for (const loader of ['loadTutorSupport', 'loadCurrentSessionInsight']) {
    for (const change of ['role', 'activity', 'session', 'activity-round-trip', 'role-round-trip']) {
      await check(`${loader} ignores stale ${change} response`, async () => {
        const h = harness(), waiting = deferred();
        h.context.fetchJson = () => waiting.promise;
        const pending = h.context[loader]();
        if (change === 'role' || change === 'role-round-trip') await h.context.setTutorView(false);
        if (change === 'role-round-trip') {
          // Exercise the shipped role transition while isolating epoch ownership
          // from newer insight requests and activity/session request tokens.
          const insightLoader = h.context.loadCurrentSessionInsight;
          const supportLoader = h.context.loadTutorSupport;
          h.context.loadCurrentSessionInsight = async () => {};
          h.context.loadTutorSupport = async () => {};
          await h.context.setTutorView(true);
          h.context.loadCurrentSessionInsight = insightLoader;
          h.context.loadTutorSupport = supportLoader;
          assert.equal(h.state.tutorViewEpoch, 2, 'role round trip must change view ownership');
          assert.equal(h.context._activeRequestToken, 1, 'role round trip must not depend on an activity change');
        }
        if (change === 'activity') h.state.currentId = 'different-activity';
        if (change === 'session') h.state.sessionId = 'different-session';
        if (change !== 'role-round-trip') h.context._activeRequestToken += change === 'activity-round-trip' ? 2 : 1;
        const freshSupport = { ...h.support, question_title: 'Most recent authenticated payload' };
        const freshAnalytics = { mastery: { active_concept_id: 'new-frontier' } };
        const freshStates = { 'new-frontier': 'BLOCKED' }, freshEvents = [{ type: 'new-event' }];
        h.state.tutorSupport = change === 'role' ? null : freshSupport;
        h.state.sessionAnalytics = freshAnalytics;
        h.state.conceptStates = freshStates;
        h.state.sessionEvents = freshEvents;
        waiting.resolve(loader === 'loadTutorSupport' ? h.support : {
          analytics: { mastery: { active_concept_id: h.order[0] } }, concept_states: { [h.order[0]]: 'LIT' }, events: [{ type: 'old-event' }],
        });
        await pending;
        assert.equal(h.state.tutorSupport, change === 'role' ? null : freshSupport, 'stale private payload replaced current support');
        assert.equal(h.state.sessionAnalytics, freshAnalytics, 'stale export replaced current analytics');
        assert.equal(h.state.conceptStates, freshStates, 'stale export replaced current graph');
        assert.equal(h.state.sessionEvents, freshEvents, 'stale export replaced current events');
      });
    }
  }
  await check('newest overlapping same-session insight wins', async () => {
    const h = harness(), older = deferred(), newer = deferred();
    h.state.tutorSupport = h.support;
    const requests = [older, newer];
    h.context.fetchJson = () => requests.shift().promise;
    const olderPending = h.context.loadCurrentSessionInsight();
    const newerPending = h.context.loadCurrentSessionInsight();
    assert.equal(h.state.tutorInsightRequest, 2);
    assert.equal(h.context._activeRequestToken, 1);
    assert.equal(h.state.tutorViewEpoch, 0);
    const fresh = {
      analytics: { mastery: { active_concept_id: h.order[3], active_concept_description: h.support.concepts[h.order[3]].description } },
      concept_states: Object.fromEntries(h.order.map((id, index) => [id, index < 3 ? 'LIT' : index === 3 ? 'BLOCKED' : 'UNLIT'])),
      events: [{ type: 'newer-event' }],
    };
    newer.resolve(fresh);
    await newerPending;
    older.resolve({ analytics: { mastery: { active_concept_id: h.order[0] } },
      concept_states: { [h.order[0]]: 'BLOCKED' }, events: [{ type: 'older-event' }] });
    await olderPending;
    assert.equal(h.state.sessionAnalytics, fresh.analytics, 'older same-session export replaced newer analytics');
    assert.equal(h.state.conceptStates, fresh.concept_states, 'older same-session export replaced newer graph');
    assert.equal(h.state.sessionEvents, fresh.events, 'older same-session export replaced newer events');
    assert.match(h.els.conceptList.children[2].className, /\blit\b/);
    assert.ok(h.els.focusCopy.textContent.includes(h.context.friendlyConceptText(h.support.concepts[h.order[3]].description)));
  });
  await check('a delayed enable cannot reverse a newer Student role choice', async () => {
    const h = harness(), waiting = deferred();
    h.state.tutorView = false;
    h.context.ensureTutorToken = () => waiting.promise;
    const oldEnable = h.context.setTutorView(true);
    await h.context.setTutorView(false);
    waiting.resolve(true);
    assert.equal(await oldEnable, false);
    assert.equal(h.state.tutorView, false);
  });
  await check('an obsolete role continuation cannot reload private panels', async () => {
    const h = harness(), entered = deferred(), waiting = deferred();
    let loads = 0;
    h.context.loadCurrentSessionInsight = () => { entered.resolve(); return waiting.promise; };
    h.context.loadTutorDashboard = () => { loads++; };
    h.context.loadTutorSupport = async () => { loads++; };
    const oldEnable = h.context.setTutorView(true);
    await entered.promise;
    await h.context.setTutorView(false);
    h.context.loadCurrentSessionInsight = async () => {};
    await h.context.setTutorView(true);
    assert.equal(loads, 2);
    waiting.resolve();
    assert.equal(await oldEnable, false);
    assert.equal(loads, 2);
  });
  // Structural grid placement is deterministic; actual fit still needs browser review.
  requireMatch(html, /\.chat-card\s*\{[^}]*grid-template-rows:\s*auto\s+auto\s+auto\s+minmax\(0,\s*1fr\)\s+auto\s+auto/, 'chat grid must reserve separate observer/status/log/composer rows');
  for (const [name, row] of [['tutor-observer-note', 2], ['degraded-banner', 3], ['chat-log', 4], ['affordance-row', 5], ['composer', 6]]) {
    requireMatch(html, new RegExp(`\\.chat-card \\.${name}\\s*\\{[^}]*grid-row:\\s*${row}\\b`), `${name} must have its own chat grid row`);
  }
  requireMatch(html, /\.kpi-grid\s*\{[^}]*repeat\(auto-fit,\s*minmax\(/, 'KPI cards must adapt to available width');
  if (failures.length) fail(`TUTOR HYDRATION: RED (${failures.length} checks)\n${failures.join('\n')}`);
  console.log('TUTOR HYDRATION: GREEN (EN/FR private graph, active frontier, auth cleanup, stale response isolation, structural grid placement)');
}

async function verifyTutorPasswordSubmission(html) {
  const code = ['saveTutorToken', 'clearTutorAuthentication', 'validateTutorToken', 'submitTutorPassword']
    .map(name => shippedFunction(html, name)).join('\n');
  const makeElement = () => ({
    textContent: '', value: '', classList: { remove() {}, toggle() {} },
    setAttribute() {},
  });
  async function run(status) {
    const state = { tutorToken: '', tutorAuthenticated: false, tutorView: false, tutorViewEpoch: 0, tutorViewIntent: 0, tutorSupport: null };
    const stored = new Map();
    let closedAs = null;
    const els = { tutorPasswordInput: makeElement(), tutorPasswordError: makeElement() };
    els.tutorPasswordInput.value = TUTOR_TOKEN;
    const context = vm.createContext({
      state, els, t: key => key,
      fetch: async (_url, options) => {
        assert.equal(JSON.parse(options.body).token, TUTOR_TOKEN, 'dialog must submit the entered configured token');
        return { status, ok: status === 200 };
      },
      sessionStorage: { setItem: (key, value) => stored.set(key, value), removeItem: key => stored.delete(key) },
      document: { body: { classList: { remove() {}, toggle() {} } }, querySelectorAll: () => [] },
      updatePauseUI() {}, renderConcepts() {}, renderActivityLibrary() {},
      isLocalOwner: () => false,
      closeTutorPasswordDialog: accepted => { closedAs = accepted; },
    });
    vm.runInContext(code, context);
    await context.submitTutorPassword();
    return { state, stored, closedAs, error: els.tutorPasswordError.textContent };
  }
  const accepted = await run(200);
  assert.equal(accepted.state.tutorToken, TUTOR_TOKEN);
  assert.equal(accepted.state.tutorAuthenticated, true);
  assert.equal(accepted.closedAs, true, 'valid server response must accept the dialog');
  const rejected = await run(401);
  assert.equal(rejected.state.tutorToken, '', '401 must clear rejected token from client state');
  assert.equal(rejected.state.tutorAuthenticated, false);
  assert.equal(rejected.state.tutorView, false, '401 must leave Tutor View locked');
  assert.equal(rejected.stored.has('maestro.tutor_token'), false, '401 must clear persisted token');
  assert.notEqual(rejected.closedAs, true, '401 must keep the password dialog open');
  assert.equal(rejected.error, 'tutor_access.incorrect');
  console.log('TUTOR LOGIN: GREEN (configured token 200 accepted; invalid token 401 cleared and locked)');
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
    await verifyMessageRecovery(html);
    await verifyHistoryDebriefs(html);
    const catalog = await verifyServedCatalog(base);
    const tutorPayloads = await verifyTutorSecurityBoundary(base, catalog.firstActivityId);
    await verifyTutorPasswordSubmission(html);
    await verifyTutorHydration(html, tutorPayloads);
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
