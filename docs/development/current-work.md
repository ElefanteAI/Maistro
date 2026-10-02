# MAESTRO — current work

> **Question answered:** What is the current goal, verified status, controlled task queue and next product result?
> **Type:** Mutable current-state snapshot
> **Authority:** Sole documentation authority for active engineering priorities and resume context
> **Updated:** 2026-10-02T23:04:38.372Z; actual native failure and independent diagnosis reconciled with task queue.

## Delivery contract

**Goal ID:** MAESTRO-WIN-EN-RELEASE.
**Done when:** One exact frozen Windows-English candidate passes the separate150-interaction and96-lesson qualification, effective source-faithful teaching, truthful Student→authenticated Tutor→save→restart→reopen, signed x64/ARM64 installers on pristine native Windows environments, and verified downloads/checksums with clear installation/use instructions. The operating factory must carry the work to this delivery; factory/source/task counts are not product acceptance.
**Teaching rule:** ONE connected booklet route. Recognize valid intermediate/alternative mathematics and guide toward the booklet process. Do not require an unused method, infer intent from mathematical syntax, or claim reasoning/mastery from a correct result or delivered help. Unsupported mathematics remains unverified. Cartridge owns mathematics and teaching reference; engine owns evolving claims, questions, assistance, completion and reporting; LLM adapts the explanation.
**Non-goals:** French pedagogical release, mobile release, replacement factory, unrelated architecture work, method catalogue, paid inference or added credits. Preserve bilingual shape, working transport/evaluator, frozen candidates, accepted evidence and the approved S4Q17 correction.
**SDD authority:** Existing specifications/product contracts define acceptance. [project-control.json](../../data/development-factory/project-control.json) is this owner’s structured task/evidence source; the dashboard below is its checked projection. Factory events retain original executions/reviews. Imported evidence never invents an execution. The engineering skill owns the execution procedure.


**Local project board:** [Open localhost](http://127.0.0.1:4317/). Reads this same project record every5seconds; human decisions are saved separately and never execute tasks or grant technical acceptance. Start from the active checkout with `node scripts/development-factory-dashboard-server.js --port 4317`. This is a development project view, not a released Maestro build.

<!-- project-dashboard:start -->
<!-- project-control-sha256:ccfc4ee698bc26cb76534f84ab93e774ae63d3f281a883e2b24290b31be4180e -->
## Project dashboard

**Vista clara:** [Abrir el tablero visual](../../data/development-factory/project-dashboard.html). Objetivo, siguiente tarea y detalles desplegables; mismos datos verificados.

**Goal:** MAESTRO-WIN-EN-RELEASE — Deliver the finished Windows-English Maestro students and tutors can install and use.
**State:** 2/9 scoped outcomes PASS; 1/5 Q2 gates PASS. These counts are not release readiness.
**Candidate:** d60562c6 / runtime 3e28e427; recovery 1be5d24e.
**Active work:** La lección real se detuvo en turno2 por dos fallos del motor, revisados independientemente. Prioridad única: Q2-CONFIRM; después Q2-RESTORE y retomar la lección.
**Next:** Q2-CONFIRM (Luna implementation owner) — Luna: separar la confirmación de una duda de la evaluación matemática en su consumidor. Un cambio, controles afectados y revisión independiente; sin cambiar parser, cartucho o modelo.

## Release milestone map

| Outcome | Acceptance boundary | Status | Owner |
|---|---|---|---|
| R0 Recoverable continuity | Current source/evidence recoverable; unrelated dirty work preserved. | PASS | Sol integration owner |
| R1 Operating development factory | Safe admission, execution, evidence, review and recovery carry work to delivery. | UNVERIFIED | Sol integration owner |
| R2 Approved qualification contract | Pinned Gemma4; separate150/96; exact journeys and Windows artifacts. | PASS | Sol integration owner |
| R3 Source-grounded reusable cartridge contract | Checked booklet mathematics/one teaching route; demonstrate reuse before expansion. | UNVERIFIED | Luna implementation owner |
| R4 Effective teaching, truthful Tutor and persistence | Actual Q2 and reuse teach correctly, resolve concerns, report honestly and reopen. | FAIL | Sol integration owner |
| R5-150 150-interaction exact-candidate qualification | 150/150 on the frozen delivery candidate; b4 remains historical PASS. | UNVERIFIED | Sol qualification owner |
| R5-96 96-lesson independent qualification | 96 actual admitted lessons; no admission from a selected demo or errors. | UNVERIFIED | Sol qualification owner |
| R6 Qualified signed Windows x64/ARM64 artifacts | Exact native signed installers pass pristine architecture-specific lifecycle. | BLOCKED | Release validation owner |
| R7 Verified final delivery | Qualified downloads/checksums and clear verified instructions in authorized channel. | BLOCKED | Sol release integration owner |

### Q2 acceptance

| Gate | GREEN criterion | Current |
|---|---|---|
| Mathematics | No false errors/credit/regressions; supported current result and provenance preserved. | PASS |
| Teaching | Every critical planned need receives correct, relevant, usable booklet teaching; unresolved handoff fails. | FAIL |
| Evaluator | Representative grader agrees with human judgments; repeated identical outputs have stable justified verdicts. | UNVERIFIED |
| Reliability | Fixed model/settings; zero input/output truncation or provider failure counted as teaching; response latency measured. | UNVERIFIED |
| Tutor/reopen | Truthful completed-session screens/evidence and original chronology; zero semantic export differences. | FAIL |

### Blockers and resources

- **B-Q2-CONFIRM / Luna implementation owner / Sol independent review:** La duda sigue pendiente pese a la confirmación explícita. Prueba detenida en turno2; no hay conclusión ni lección completada. Next: Luna: separar la confirmación de una duda de la evaluación matemática en su consumidor. Un cambio, controles afectados y revisión independiente; sin cambiar parser, cartucho o modelo.
- **B-Q2-RESTORE / Luna implementation owner / Sol independent review:** Sesión incompleta. La ayuda visible cambia1→3 aunque conversación e indicador de preguntas se conservan. Next: Después: separar restauración canónica de migración de legado. Un cambio, comprobar el caso real y legado conservado; luego retomar la lección.
- **B-Q2-TEACH / Luna teaching evaluation / Sol integration:** Retained normal and novice teaching still fail; current competentT1–T4 passes only its scope. Next: Retomar la lección normal después de resolver confirmación y restauración; sin iniciar96lecciones.
- **B-HUMAN / Human teaching expert; Sol prepares samples:** Human-labeled pedagogical grader calibration is not recorded. Next: Prepare representative transcripts for expert labels; AI reviews remain explicitly AI.
- **B-WINDOWS / User/access owner plus release validation owner:** Signing and pristine native x64/ARM64 access unavailable in retained inventory; not rechecked here. Next: Resolve access when qualified artifact preparation is ready; no purchase or publication implied.
- **Budget:** Remaining subscription only; no renewal, added credits or paid-model spending. Each execution packet needs an explicit cap. Unknown telemetry is not zero.. Account snapshot 2026-10-02T21:17:56.523Z: 0% used; no extra/reset credits. This is shared account allowance, not project spend.
- **Measured:** Última prueba real:2llamadas Tutor,5.328tokens;0externas/reintentos. Respuestas51,35s y8,44s. Observación474,3s excedió el límite420s; no conforme ni calificada.. Unknowns: Consumo total de ingeniería, coste total y truncación real de entrada del modelo: desconocidos. Controles y sesiones anteriores conservan sus cifras separadas..

### Performance against baseline

| Measure | Baseline | Current | Noise / interpretation |
|---|---|---|---|
| False mathematical errors (matched scope) | 7 false errors; genuine2/2 and stale2/2 detected | 0 false errors; genuine2/2 and stale2/2 preserved | Deterministic paired controls; actual result accepted. Not whole Q2 teaching acceptance. |
| Independent unseen controls | 14/20 | 17/20; zero regressions; safety11/11 | 3existing syntax/framing limits remain; synthetic controls, not human learning. |
| Actual Q2 lesson closure | Retained personas failed | Nueva sesión normal detenidaT2:ACK reconocido vetado; ningún cierre real completo. | Current partial teaching passes; no successful completed lesson. |
| Grader validity/variance | Human calibration and repeat noise unknown | Unknown; tasks EVAL-CAL/EVAL-NOISE | AI independent review cannot substitute human labels; no invented precision. |
| Response speed | Historical b4/150 median1688ms,p955497ms | Dos llamadas medidas:51,35s y8,44s; primera carga fría posible, no comprobada. | n=2, candidato/corpus distintos; no mejora ni percentiles generalizables. |
| Cost | Historical free learner $0 reported; Tutor/Codex cost unknown | 5.328tokens en la prueba nueva, coste de proveedor local$0; desarrollo desconocido. | No paid learner calls or extra-credit purchase; tokens and dollars are separate. |

### Task board

Details: `npm run factory:report -- --task <ID>` includes acceptance, dependencies, resources, evidence, blocker and next action.

| Task | Outcome | Owner | Dependency | Status | Next action |
|---|---|---|---|---|---|
| TRACKING | R0, R1 | Sol integration owner | none | VERIFIED | Mantener el estado después de cada evidencia nueva. Prioridad: Q2-CONFIRM → Q2-RESTORE → lección real Q2-NORMAL. |
| Q2-MATH | R4 | Luna implementation owner | none | VERIFIED | Reuse accepted evidence unless its source or dependencies change. |
| Q2-NORMAL | R4 | Sol lesson integration owner | Q2-CONFIRM, Q2-RESTORE, Q2-RATIO | FAILED | Reanudar solo después de corregir los dos fallos demostrados del motor; mantener modelo, ruta y criterios. |
| Q2-PERSONAS | R4 | Luna evaluation owner | Q2-NORMAL | WAITING | Use retained normal/novice failures for diagnosis and new independent variations for transfer. |
| Q2-RATIO | R4 | Luna implementation owner | none | VERIFIED | Conservar la corrección comprobada. Resolver confirmación de dudas y duplicación de ayuda. |
| Q2-TUTOR | R4 | Sol integration owner | Q2-NORMAL | BLOCKED | Después del cierre real, comprobar cuatro progresos visibles y los mismos apoyos antes/después del reinicio. |
| Q2-REOPEN | R4 | Sol integration owner | Q2-TUTOR, Q2-RATIO | BLOCKED | Preservar el estado canónico actual; volver a probar después de completar la lección. |
| TRANSFER | R3, R4 | Luna implementation owner | Q2-PERSONAS, Q2-REOPEN, Q2-RELIABILITY, EVAL-NOISE | WAITING | Select one comparable source-backed question after Q2 acceptance; prove reuse before any wider migration. |
| EVAL-CAL | R5-96 | Sol evaluation owner | none | BLOCKED | Prepare the smallest representative labeled-review packet; request human expert judgment only for missing labels. |
| EVAL-NOISE | R5-96 | Luna evaluation owner | EVAL-CAL | WAITING | Fix dataset, rubric, grader and settings; measure repeats before interpreting a performance gain. |
| FREEZE | R3, R4 | Sol integration owner | TRANSFER | WAITING | Freeze only after Q2 and actual reuse pass; bind the qualification packets to that exact identity. |
| QUAL-150 | R5-150 | Sol qualification owner | FREEZE | WAITING | Run only the admitted exact-candidate gate; preserve the valid historical b4 pass. |
| QUAL-96 | R5-96 | Sol qualification owner | FREEZE, EVAL-NOISE | WAITING | Admit one exact-candidate pilot first; run the 96 only after its required gates pass. |
| WIN-BUILD | R6 | Luna release owner | QUAL-150, QUAL-96 | WAITING | Use existing release/build procedures; record exact artifact identities and hashes. |
| WIN-SIGN | R6 | Release owner; human supplies signing access | WIN-BUILD | BLOCKED | When build-ready, obtain only the missing signing access; sign and verify exact artifacts. |
| WIN-X64 | R6 | Release validation owner | WIN-SIGN | BLOCKED | Acquire a pristine x64 environment when artifacts are ready; use the existing validation procedure. |
| WIN-ARM64 | R6 | Release validation owner | WIN-SIGN | BLOCKED | Acquire a native pristine ARM64 environment when artifacts are ready; record exact artifact/machine proof. |
| DELIVERY | R7 | Sol release integration owner | WIN-X64, WIN-ARM64 | WAITING | Prepare the concrete package, verify its downloads/instructions, and obtain any missing external publication authority. |
| Q2-RELIABILITY | R4 | Sol integration owner; Luna measures retained run telemetry | Q2-NORMAL, Q2-PERSONAS | WAITING | Require identity, context and response instrumentation before admitting the normal run; close this evidence task only after inspecting actual normal/persona observations. |
| TRACKING-STORIES | R1 | Sol integration owner | TRACKING | VERIFIED | Mantener el estado después de cada evidencia nueva. Prioridad: Q2-CONFIRM → Q2-RESTORE → lección real Q2-NORMAL. |
| BOARD-LOCAL | R1 | Luna implementation owner | TRACKING-STORIES | VERIFIED | Mantener el estado después de cada evidencia nueva. Prioridad: Q2-CONFIRM → Q2-RESTORE → lección real Q2-NORMAL. |
| Q2-THREAD | R4 | Luna implementation owner | Q2-MATH | FAILED | Conservar la base durable y los controles válidos. Estrategia cerrada tras el segundo intento; seguir la separación de responsabilidades revisada, sin otro parche del mismo enfoque. |
| Q2-DECISION | R4 | Sol integration owner | none | VERIFIED | Diagnóstico terminado. El fallo pertenece al motor: mezcla confirmación y evaluación; luego reconstruye un estado canónico desde eventos. |
| Q2-CONFIRM | R4 | Luna implementation owner | Q2-MATH, Q2-DECISION | READY | Luna: separar la confirmación de una duda de la evaluación matemática en su consumidor. Un cambio, controles afectados y revisión independiente; sin cambiar parser, cartucho o modelo. |
| Q2-RESTORE | R4 | Luna implementation owner | Q2-CONFIRM | WAITING | Después: separar restauración canónica de migración de legado. Un cambio, comprobar el caso real y legado conservado; luego retomar la lección. |

**Latest cycle:**
- **Goal:** MAESTRO-WIN-EN-RELEASE
- **Verified progress:** Conversación e indicador/cuentas del informe conservados en reinicio real. Dos respuestas correctas; diagnóstico independiente exacto terminado.
- **Problems:** ACK reconocido bloqueado por matemática desconocida; ayuda del Tutor1→3al reabrir. Q2 incompleta; plazo del ejercicio excedido.
- **Resources:** Última prueba real:2llamadas Tutor,5.328tokens;0externas/reintentos. Respuestas51,35s y8,44s. Observación474,3s excedió el límite420s; no conforme ni calificada.
- **Performance:** Controles anteriores conservados con alcance explícito; integración realFAIL. n=2no permite estimar fiabilidad o mejora.
- **Decision:** Cerrar la estrategia de parche fallida. Conservar la base útil; separar confirmación/matemática y autoridad canónica/legado en dos cambios secuenciales.
- **Next action:** Luna: separar la confirmación de una duda de la evaluación matemática en su consumidor. Un cambio, controles afectados y revisión independiente; sin cambiar parser, cartucho o modelo.

**History:** 71 prior factory tasks retained with their original attempts, reviews and identities; none is an automatic next action. Use factory:report -- --history.
**Review cadence:** Before a task starts, after its stopping check, after independent review, and before every handoff/interruption. Update changed evidence and states together; no completion from activity counts.
**Cycle:** Goal | Verified progress | Problems | Resources | Performance | Decision | Next action
<!-- project-dashboard:end -->

## Resume checkpoint

- **Task:** Q2-CONFIRM, Luna implementation owner. Independent causal diagnosis is verified; implementation has not started. Then Q2-RESTORE, then resume the real normal lesson.
- **Baseline:** d60562c6cbe9a558f49e89954f513ae589c40640, runtime3e28e4270b4cea3f89dd8a0ce1b2b4a5aa11d70f0547c877d9e970e08966b3b0; Q2schema7.0.0/hash5482ddd7. Active .q2-usability-diagnostic / codex/q2-usability-diagnostic; source/model frozen during observation. Canonical2679 dirty work and installed snapshot preserved.
- **Evidence:** Actual session q2-normal-native-final-1790980993686, native Student→authenticated Tutor→save→owned restart→reopen. Result32a8ec7a; independent decision026412cd. StoppedT2: useful correct help and first-square feedback, but recognized acknowledgment did not reach confirmation. No completed lesson or four-progress claim.
- **Exact failures:** Orchestrator1065–1073 globally vetoes acknowledgment when a co-occurring mathematical span is unknown. Analytics263–275 reimports stripped derived support events despite valid canonical state; public support1→3and pending sourceT1→T2afterrestart. Product failures, not evaluator/provider failures.
- **Verified:** Mathematical affected/heldout controls; prior source10/10andHTTP12/12retain their exact scope. Ratio validation13/13; actual new ratio1/counts2/2and conversation survive restart. These passes do not certify the failed integration.
- **Decisions:** Preserve the working durable foundation and close its two-failed-repair strategy. Separately carry learner self-report and mathematical assessment; unknown staysunknown, contradiction staysincorrect, no mastery or automaticcompletion. Preserve valid current canonical authority; migrate only genuinelegacy. New controls must explicitly review the previous ACK+unknown expectation; do not quietly weaken or rewrite it.
- **Resources:** New actual2Tutorcalls,5168prompt+160completion=5328tokens;0external/retries,$0localprovider. Response51.349s/8.435s. Observation474306ms exceeded420000ms; nonconforming/unqualified. Factoryfinalization wallclock retained separately. Engineeringtokens/cost and backend inputtruncation unknown. No renewal/additionalcredits.
- **Blockers:** Q2-CONFIRM→Q2-RESTORE→actualQ2-NORMAL/Tutor/completedreopen→personas/reuse→freeze→separate150/96→Windows. Human grader labels and later signing/pristine native x64/ARM64 remain external dependencies; they do not block current engineering. No96campaign, modelchange or thirdclosed-strategyrepair now.
- **Next action:** Luna Q2-CONFIRM: separate help acknowledgment from mathematical evaluation; retained/unseen checks and independent review before source retention. Then Q2-RESTORE and actual completed native journey.
- **Invalidation:** Recovery commit1be5d24 contains the exact source, actual failure evidence and reconciled board. Private GitHub branch is the handoff; no mainmerge, publicrelease or tagchange. Retained b4/150PASS remains b4-only. Contradictory actual observations invalidate only affected integration proof; a renamed task does not reset the two-failure count.

## Evidence retention and conflict resolution

[Former complete checkpoint](../archive/incidents/current-work-before-sdd-2026-10-02.txt) preserves all prior snapshots, histories and closed strategies. It is historical context only; its LATEST/NEXT/authorization language is inactive. Current selection is the structured task board, never the oldest ready historical packet. All prior factory tasks are archived execution records, queryable with original statuses/attempts/reviews. They are excluded from the active queue. Each referenced evidence item now names its current use: current scoped proof/observation, diagnosis, earlier candidate only, recovery, or superseded history. Age alone neither validates nor invalidates proof.

Preserve primary dirty changes and unrelated isolated work. No project reset, main merge, tag rewrite, public release or partner message. Old external authorization is not renewed by this tracking update; admit data routing/provider use separately when a specific task needs it.

## Machine registration snapshot — separate from product acceptance

These unchanged bookkeeping counters are required by documentation policy. They report registry registration, not the independently retained b4 150 PASS or a delivered release. No generated registry was edited. Latest actual product outcomes are the milestone map above; 0/150registered is not a claim that the retained exact150 artifact failed or vanished.

| Registry field | Unchanged bookkeeping snapshot |
|---|---|
| Bank | `47` cartridges, `313` concepts |
| Source/L0 | `47/47` cleared: `41` verified, `6` adjudicated |
| L1 | `47/47` green |
| L2 | `47/47` green; 188 executions, 587 canonical turns; mechanical evidence only |
| English model evidence | `0/150` core interactions registered; `0/96` lessons registered. This is not production acceptance. |
| Exhaustive registry | `0/47` certified, `47` pending, `0` source-blocked; diagnostic, not the English release gate |
| Current certification workload | `188` sequential runs |
| French review | `0/2,659` provenance fields reviewed across `0/47` complete cartridges |

L3: `0` pass, `0` fail, `46` stale; L4: `0` pass, `0` fail, `34` stale. Registry registration differs from the separately verified 150 artifact. French pedagogical qualification is parked.

## Stop conditions

No activity-only completion. Verify each criterion and preserve candidate/evidence identity. Provider failures never become learner replies or qualified lessons. Unknown syntax never becomes a learner error. Two failed repairs close that strategy across task names; independently choose a different supported approach while preserving the release goal. Human escalation is limited to product intent, expert judgment, missing access or authority. Before any interruption, reconcile the dashboard, task record, evidence and private GitHub checkpoint.
