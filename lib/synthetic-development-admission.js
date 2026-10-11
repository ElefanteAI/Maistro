import { createHash } from 'node:crypto';
import { readFileSync, realpathSync } from 'node:fs';
import { resolve, relative, isAbsolute } from 'node:path';

const digest = value => createHash('sha256').update(value).digest('hex');
const same = (left, right) => JSON.stringify(left) === JSON.stringify(right);
const requireThat = (condition, code) => { if (!condition) throw new Error(`synthetic_admission:${code}`); };

/** No inference here. Only a frozen, operator-authorized synthetic run can mint
 * a process-local capability; HTTP fields alone cannot create one. */
export function createSyntheticDevelopmentAdmission({ manifestPath, runtimeSha256, root = process.cwd(), now = Date.now }) {
  const bank = realpathSync(resolve(root, 'data/benchmarks/bank-recordings'));
  const scopedRead = file => {
    const actual = realpathSync(resolve(root, file));
    const rel = relative(bank, actual);
    requireThat(rel && !rel.startsWith('..') && !isAbsolute(rel), 'outside_recordings');
    return readFileSync(actual);
  };
  const manifestRaw = scopedRead(manifestPath);
  const manifestHash = digest(manifestRaw);
  const manifest = JSON.parse(manifestRaw);
  const checkManifest = () => {
    requireThat(digest(scopedRead(manifestPath)) === manifestHash, 'manifest_changed');
    requireThat(manifest.schema === 'maestro-hermes-run-authorization-v1' && manifest.status === 'ACTIVE', 'inactive_manifest');
    // Aligned with the single-activity contract that claimHermesRunAuthorization
    // and start-hermes-development.py enforce on the same manifest: purpose
    // 'single_activity_validation' with the disclosed structured transfer scope.
    // The claimer validates the full sends/excludes contents and requested
    // limits; here the structured form is required so the legacy opaque
    // 'synthetic_cartridge_context' string alone can no longer pass.
    requireThat(manifest.purpose === 'single_activity_validation'
      && Array.isArray(manifest.data_scope?.sends) && manifest.data_scope.sends.length > 0
      && Array.isArray(manifest.data_scope?.excludes)
      && manifest.remote_service === 'nous' && manifest.qualification === false, 'unapproved_scope');
    requireThat(manifest.runtime_sha256 === runtimeSha256 && Date.parse(manifest.expires_at) > now(), 'stale_identity');
  };
  checkManifest();
  const started = new Map();
  const capabilities = new WeakMap();
  const key = (sessionId, cartridgeId) => `${sessionId}\0${cartridgeId}`;
  const recordFor = ({ sessionId, cartridgeId, cartridgeSha256, authenticated, studentId, studentLabel }) => {
    checkManifest();
    requireThat(authenticated && !studentId && !studentLabel && /^hermes-/.test(sessionId), 'ordinary_session');
    const ledger = JSON.parse(scopedRead(`${manifestPath}.claims.json`));
    requireThat(ledger.schema === 'maestro-hermes-run-claims-v1' && ledger.manifest_sha256 === manifestHash, 'invalid_ledger');
    for (const claim of ledger.claims || []) {
      const record = JSON.parse(scopedRead(claim.output_file));
      if (record.session_id !== sessionId || record.cartridge_id !== cartridgeId) continue;
      const approved = manifest.cases?.find(item => item.question === record.question_id && item.persona === record.persona);
      requireThat(record.schema === 'maestro-hermes-lesson-v2' && record.locale === 'en'
        && record.candidate_pin?.tutor_profile === 'development', 'not_development_record');
      requireThat(approved && claim.question === approved.question && claim.persona === approved.persona
        && claim.attempt >= 1 && claim.attempt <= approved.max_attempts, 'unapproved_case');
      requireThat(record.run_authorization?.manifest_sha256 === manifestHash
        && record.run_authorization?.claim?.id === claim.id, 'unbound_record');
      requireThat(record.runtime?.expected_sha256 === runtimeSha256
        && record.cartridge?.sha256 === cartridgeSha256 && approved.cartridge_sha256 === cartridgeSha256, 'cartridge_changed');
      const actor = record.learner_generator;
      requireThat(actor?.engine === 'hermes' && actor.provider === 'nous' && actor.model === 'stepfun/step-5-preview:free'
        && actor.saw_solution === false && actor.scripted_replies === false, 'not_synthetic_actor');
      return record;
    }
    throw new Error('synthetic_admission:unclaimed_session');
  };
  return {
    start(input) {
      const record = recordFor(input);
      const id = key(input.sessionId, input.cartridgeId);
      requireThat(!input.resume && !input.existingSession && !started.has(id)
        && record.messages?.length === 0 && record.turns?.length === 0, 'not_fresh');
      started.set(id, { claimId: record.run_authorization.claim.id });
    },
    turn(input) {
      const record = recordFor(input);
      const state = started.get(key(input.sessionId, input.cartridgeId));
      requireThat(state && state.claimId === record.run_authorization.claim.id, 'not_started_here');
      const turn = record.turns?.at(-1);
      requireThat(turn?.learner_generation?.ok === true && turn.learner_generation.text.trim() === input.message
        && turn.submitted_message === input.message && !turn.tutor_response, 'unbound_student_message');
      const transcript = record.messages || [];
      requireThat(transcript.at(-1)?.role === 'learner' && transcript.at(-1)?.content === input.message, 'missing_actor_receipt');
      const prior = transcript.slice(0, -1).map(item => ({ role: item.role === 'tutor' ? 'assistant' : 'user', content: item.content }));
      const history = (input.history || []).map(({ role, content }) => ({ role, content }));
      requireThat(same(prior, history), 'foreign_or_changed_history');
      const capability = Object.freeze({});
      capabilities.set(capability, { calls: 0 });
      return capability;
    },
    assert(capability) {
      checkManifest();
      const entry = capability && capabilities.get(capability);
      requireThat(entry && ++entry.calls <= 6, 'missing_or_exhausted_capability');
    },
    finish(capability) { if (capability) capabilities.delete(capability); },
  };
}
