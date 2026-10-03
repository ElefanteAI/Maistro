import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { restoreQuestionThreads } from '../../../../../../../../lib/session-analytics.js';

const root=fileURLToPath(new URL('../../../../../../../../',import.meta.url));
const evidence=dirname(fileURLToPath(import.meta.url));
const source=join(evidence,'q2-normal-native-final-result.json');
const native=JSON.parse(await readFile(source,'utf8'));
const canonical=native.tutor_before.private_resume.questionThreads;
const events=native.export_after_restart.events;
const session={analytics:{events},openConcernPending:native.export_after_restart.open_concern_pending};
const before=structuredClone(canonical);
const valid=restoreQuestionThreads(session,canonical,null);
const result={requirement_id:'R4-Q2-CANONICAL-RESTORE-AUTHORITY',phase:'prechange_retained_case_baseline',native_result:'q2-normal-native-final-result.json',native_result_sha256:createHash('sha256').update(await readFile(source)).digest('hex'),source_sha256:createHash('sha256').update(await readFile(join(root,'lib/session-analytics.js'))).digest('hex'),canonical_restore_valid:valid,events_count:events.length,canonical_before:{threads:before.threads,unbound_deliveries:before.unbound_deliveries},restored:{threads:session.questionThreads.threads,unbound_deliveries:session.questionThreads.unbound_deliveries},unbound_rows_added:session.questionThreads.unbound_deliveries.length-(before.unbound_deliveries||[]).length,expected_retained_native:{support_rows_before:native.restart_checks.public_support_before.length,support_rows_after:native.restart_checks.public_support_after.length,history_equal:native.restart_checks.history_equal,quality_equal:native.restart_checks.quality_equal,completed_session:native.restart_checks.completed_session}};
await writeFile(join(evidence,'q2-canonical-restore-baseline-result.json'),JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify({out:'q2-canonical-restore-baseline-result.json',valid,unbound_rows_added:result.unbound_rows_added,support_rows_before:result.expected_retained_native.support_rows_before,support_rows_after:result.expected_retained_native.support_rows_after,source_sha256:result.source_sha256},null,2));
