# MAESTRO — current work

> **Question answered:** What is the current goal, verified status, controlled task queue and next product result?
> **Type:** Mutable current-state snapshot
> **Authority:** Sole documentation authority for active engineering priorities and resume context
> **Updated:** 2026-10-03T00:02:45.403Z; source retained, affected verification pending; dashboard and queue reconciled.

## Delivery contract

**Goal ID:** MAESTRO-WIN-EN-RELEASE.
**Done when:** One exact frozen Windows-English candidate passes the separate150-interaction and96-lesson qualification, effective source-faithful teaching, truthful Student→authenticated Tutor→save→restart→reopen, signed x64/ARM64 installers on pristine native Windows environments, and verified downloads/checksums with clear installation/use instructions. The operating factory must carry the work to this delivery; factory/source/task counts are not product acceptance.
**Teaching rule:** ONE connected booklet route. Recognize valid intermediate/alternative mathematics and guide toward the booklet process. Do not require an unused method, infer intent from mathematical syntax, or claim reasoning/mastery from a correct result or delivered help. Unsupported mathematics remains unverified. Cartridge owns mathematics and teaching reference; engine owns evolving claims, questions, assistance, completion and reporting; LLM adapts the explanation.
**Non-goals:** French pedagogical release, mobile release, replacement factory, unrelated architecture work, method catalogue, paid inference or added credits. Preserve bilingual shape, working transport/evaluator, frozen candidates, accepted evidence and the approved S4Q17 correction.
**SDD authority:** Existing specifications/product contracts define acceptance. [project-control.json](../../data/development-factory/project-control.json) is this owner’s structured task/evidence source; the dashboard below is its checked projection. Factory events retain original executions/reviews. Imported evidence never invents an execution. The engineering skill owns the execution procedure.


**Local project board:** [Open localhost](http://127.0.0.1:4317/). Reads this same project record every5seconds; human decisions are saved separately and never execute tasks or grant technical acceptance. Start from the active checkout with `node scripts/development-factory-dashboard-server.js --port 4317`. This is a development project view, not a released Maestro build.

<!-- project-dashboard:start -->
<!-- project-control-sha256:819e84d5749fe011aac42229d389a1c0bedeb3dddf3024c32c50845046cd6af8 -->
## Project dashboard

**Vista clara:** [Abrir el tablero visual](../../data/development-factory/project-dashboard.html). Objetivo, siguiente tarea y detalles desplegables; mismos datos verificados.

**Goal:** MAESTRO-WIN-EN-RELEASE — Deliver the finished Windows-English Maestro students and tutors can install and use.
**State:** 2/9 scoped outcomes PASS; 1/5 Q2 gates PASS. These counts are not release readiness.
**Candidate:** e25d1d19 / runtime 08995a96; recovery 1be5d24e.
**Active work:** Q2-FLOW: completar17controles afectados, sin editar código. Fuente/contexto exacto aceptados con alcance limitado; no GREEN ni lección real. Segundoúltimointento.
**Next:** Q2-FLOW (Luna implementation owner) — Luna ejecuta solo los17controles afectados con código congelado; revisión independiente. Segundo y último intento de esta estrategia.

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

- **B-Q2-FLOW / Luna implementation owner / Sol independent review:** Faltan17controles afectados; el runner anterior falló antes de ejecutarlos. Next: Luna ejecuta solo los17controles afectados con código congelado; revisión independiente. Segundo y último intento de esta estrategia.
- **B-Q2-RESTORE / Luna implementation owner / Sol independent review:** Sesión incompleta. La ayuda visible cambia1→3 aunque conversación e indicador de preguntas se conservan. Next: Después de Q2-FLOW: restaurar el estado canónico sin añadir eventos derivados; comprobar caso retenido y legado.
- **B-Q2-TEACH / Luna teaching evaluation / Sol integration:** Retained normal and novice teaching still fail; current competentT1–T4 passes only its scope. Next: Retomar la lección normal después de resolver confirmación y restauración; sin iniciar96lecciones.
- **B-HUMAN / Human teaching expert; Sol prepares samples:** Human-labeled pedagogical grader calibration is not recorded. Next: Prepare representative transcripts for expert labels; AI reviews remain explicitly AI.
- **B-WINDOWS / User/access owner plus release validation owner:** Signing and pristine native x64/ARM64 access unavailable in retained inventory; not rechecked here. Next: Resolve access when qualified artifact preparation is ready; no purchase or publication implied.
- **Budget:** Remaining subscription only; no renewal, added credits or paid-model spending. Each execution packet needs an explicit cap. Unknown telemetry is not zero.. Account snapshot 2026-10-03T00:03:25.353Z: 6% used; no extra/reset credits. This is shared account allowance, not project spend.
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
| Q2-NORMAL | R4 | Sol lesson integration owner | Q2-CONFIRM, Q2-RESTORE, Q2-RATIO, Q2-FLOW | FAILED | Reanudar solo después de corregir los dos fallos demostrados del motor; mantener modelo, ruta y criterios. |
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
| Q2-CONFIRM | R4 | Luna implementation owner | Q2-MATH, Q2-DECISION | VERIFIED | Conservar la corrección revisada; siguiente Q2-FLOW corrige la selección de enseñanza todavía desfasada. |
| Q2-RESTORE | R4 | Luna implementation owner | Q2-FLOW | WAITING | Después de Q2-FLOW: restaurar el estado canónico sin añadir eventos derivados; comprobar caso retenido y legado. |
| Q2-FLOW | R4 | Luna implementation owner | Q2-CONFIRM | ACTIVE | Luna ejecuta solo los17controles afectados con código congelado; revisión independiente. Segundo y último intento de esta estrategia. |

**Latest cycle:**
- **Goal:** MAESTRO-WIN-EN-RELEASE
- **Verified progress:** ACK33/33conservado. Contexto actual corregido en fuente/replayexacto; estado correcto sin error/crédito/finalización inventados.
- **Problems:** Faltan17controles afectados; el runner anterior falló antes de ejecutarlos. Reapertura1→3yQ2real siguenpendientes.
- **Resources:** 0llamadasmodeloproducto/externas;7HTTPsimuladas. Ingeniería/tokens/coste desconocidos.
- **Performance:** CandidateHTTP3calls vsbaseline2; no mediciónrealdeganancia/speed.33ACKhistóricosreusablesencontratointacto, no17 nuevos inventados.
- **Decision:** Conservar fuente acotada2cc13bajo revisión. Verificaciónsolo2/2; sin otro parche. Después RESTORE y realQ2.
- **Next action:** Luna ejecuta solo los17controles afectados con código congelado; revisión independiente. Segundo y último intento de esta estrategia.

**History:** 73 prior factory tasks retained with their original attempts, reviews and identities; none is an automatic next action. Use factory:report -- --history.
**Review cadence:** Before a task starts, after its stopping check, after independent review, and before every handoff/interruption. Update changed evidence and states together; no completion from activity counts.
**Cycle:** Goal | Verified progress | Problems | Resources | Performance | Decision | Next action
<!-- project-dashboard:end -->

## Resume checkpoint

- **Task:** Q2-FLOW ACTIVE verificationonlyattempt2/2. Source2cc13frozen; nofurtherproductedit. Claim1c7bfba5at23:59:45Z/deadline2026-10-03T00:09:45Z. Source/rawHTTPgainreviewed; independent17missingafterharnessfailure. Then RESTORE and actualQ2.
- **Baseline:** Sourcee25d1d199467acf3082763a0ff7659d62a625300/runtime08995a96; Q2V7/hash5482ddd7/modelGemma4fixed. Lastactualnativewasd60562c6/runtime3e28e427, incompleteT2. Canonical2679dirty andinstalledsnapshotpreserved.
- **Evidence:** ACKreview96b5a8f9/33controls1faeac61retainown-cue/mathscope. FLOWrawbefore09d5c38d/after361e7390andreviewfe77dcdf: no staleT1priorityinT2, confirmation2, unknownmath/noerrors/nocomplete. Independent17unexecuted;33notrerun. WrongtagFALSIFIEDreceipt retainedsupersededbyactualrawprompt/review89287.
- **Verified:** Mathematicalscopedcontrols; ratio13/13 plusactualnative1/counts2/2preserved. ACKowncue/source/state33/33reviewed. Old10/10and12/12remainlimited; nofullQ2teachingorcompletedreopenclaim.
- **Decisions:** Fulloutboundcapture09d5c38d andindependentreview89287e40 demonstraterealpromptT2prioritizesoldT1questiondespitevalidACK. Earlierwrongtagrefutationandstaticbranchclaimremainretainedbutnotauthoritative. Oneorchestratorconsumerpatch2cc13underreviewremovesonlyvalidstagedcurrenttargetfromteachingview;noearlycommit/guardchange. Actualmodelcausality/wholelessonunverified. Separatecanonicalrestore1→3remains.
- **Resources:** Currentsourcecomparison0model/externalcalls,2HTTPsimulated. Source/33controlsbefore23:31:37deadline; laterreceipt/finalization exceeds600000msendtoend, disclosednotqualifiedresourceperformance. Engineeringtokens/costunknown. Lastactual2Tutorcalls5328tokens,51.349s/8.435s;474306ms>420000cap retainednonconforming. Noextra credits.
- **Blockers:** Q2-FLOW→Q2-RESTORE→actualQ2normal/Tutor/completedreopen→personas/reuse→freeze→separate150/96→Windows. Humanlabels/signing/pristinenativeaccess later; do notblockcurrentengineering. No96campaignnow.
- **Next action:** Luna oneconsumerchange andaffectedpositive/negative+exactHTTPchecks; independentSolreview. Then fixcanonicalrestore and runactualStudent→Tutor→save→ownedrestart→reopen. No proxy-onlycompletion.
- **Invalidation:** e25d1d1recoverablesource; privateGitHubhandoff next. Originalnativefailure32a8ec7a/decision026412cd retainedimmutable; b4/150pass appliesb4only. Formerdurabletransporttwofailedstrategy remainsclosed. A taskrename doesnot resettwofailures.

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
