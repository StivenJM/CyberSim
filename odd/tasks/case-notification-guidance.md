# Automatic guidance notifications for AndinaPay and BibliotecaViva

Objective: add a shared, bounded notification system for the two investigated cases that reports responsibilities and observed results without solving the exercise, reusing the existing case state, checkpoints and receipts, and without depending on the «Siguiente» button.

- Branch: `new-branch`
- Delivery: work-unit commits on the feature branch; push/PR/merge remain human decisions.
- Test runner: `pnpm --filter @cybersim/frontend test`, `pnpm --filter @cybersim/frontend run typecheck`, Playwright e2e specs under `apps/frontend/tests/e2e`.
- Route: inline. The two case derivations share one ledger, one presentation contract and one set of tests; they are not independent units with disjoint surfaces, so the parallel-writer reason does not hold.

## Specs

- **S1 (scope).** Only `cwe-321-andinapay` and `cwe-89-bibliotecaviva` receive notifications. Other exercises keep their current behavior.
- **S2 («Siguiente» untouched).** The button keeps its current markup and behavior. No notification, check or transition reads or writes the ECS notification index.
- **S3 (semantics).** Orange means a pending situation, responsibility or check. Green means a confirmed concrete fact, and states whether a product was «Recibido/Registrado» or whether a technical result supports a claim («Comprobado»). Presenting a diagnosis, preparing an intervention or delivering the expediente is never reported as correctness, approval or resolution.
- **S4 (AndinaPay orientation).** The exact AP-01..AP-06 titles and texts in the user request are emitted when their conditions hold, in flow order: `Aviso por revisar`, `Causa y alcance por establecer`, `Diagnóstico recibido` + `Respuesta pendiente`, `Intervención registrada` + `Efectos por comprobar`, `Versión técnica recibida` + `Informe pendiente`, `Entrega completa`.
- **S5 (BibliotecaViva orientation).** The exact BV-01..BV-06 titles and texts are emitted in flow order: `Reporte por revisar`, `Comportamiento por explicar`, `Diagnóstico recibido` + `Respuesta pendiente`, `Intervención registrada` + `Resultados por contrastar`, `Versión técnica recibida` + `Informe pendiente`, `Entrega completa`.
- **S6 (no false wins).** Opening mail, opening files or revisions, selecting a configuration, finding a literal, saving notes, typing words, accumulating clicks/notes or staying idle never produces a green or advances a pending state.
- **S7 (confirmed persistence).** Diagnosis, technical delivery, report and closure facts require the existing persistence mechanism: a sealed diagnosis, server receipts and the final receipt. An optimistic browser-only state never shows confirmed reception; it shows `Confirmación pendiente` / `Informe recibido; cierre pendiente` when applicable.
- **S8 (version freshness).** A relevant AndinaPay configuration change that leaves earlier checks stale emits `Configuración modificada` once per new configuration; it marks results as belonging to the previous state. A newly applied BibliotecaViva revision with searches from an earlier revision emits `Nueva revisión aplicada` once per applied revision. Saving a BibliotecaViva revision without applying it only keeps the local editor message `Cambios guardados. El portal continúa usando la revisión aplicada` and never confirms an intervention or correction.
- **S9 (student tests vs evaluator battery).** AndinaPay result messages come only from the student-chosen checks stored in `testHistory`, each limited to the evaluated configuration and records. BibliotecaViva result messages come only from `origin: 'student'` executions; preloaded seeds are antecedents and never attributed to the student. The evaluator battery (`work.review`, `work.verification`) never triggers a notification and is never run by this feature.
- **S10 (BibliotecaViva result facts).** Foreign loans produce `Préstamos ajenos en el resultado`; query errors produce `Búsqueda con error`; technical failures are reported as environment incidents distinct from intervention results; empty rows never confirm a correction. `Comportamiento comprobado` appears only when the student-selected routine and report searches of the applied revision show expected routine functioning and no loans from another person. Otherwise the available factual results and reception of evidence are shown without a verdict.
- **S11 (identity and history).** Notifications are derived from persisted case evidence with stable IDs, stored per case and attempt under `:notifications`, and keep event time, notification, current pending state and supporting revision/configuration. Reloads, remounts, view changes, retries and repeated identical states never duplicate a message or create a fictional timeline; missing historical timestamps stay empty.
- **S12 (panel).** The existing right-side Logs panel hosts a notifications section that preserves the logs, annotation tools and Bitácora; it shows title, text and a readable state, keeps history, and reuses the new-message indicator when collapsed. It works from every game view and never closes windows or interrupts the investigation.
- **S13 (legacy notice).** The old initial notice card is suppressed only for these two cases so the new orientation notice is not duplicated; nothing else about the ECS notification flow changes.
- **S14 (incomplete work).** A delivery with pending properties remains possible and is described as received. The «No lo sé» diagnosis is conserved as a presented diagnosis without being graded as correct.
- **S15 (no scoring).** No new score, help, inactivity reminder, progressive hint or length/analytics-based quality inference is added.

## Tasks

- T1 — shared notification types, ledger and hook; AP facts; S1-S4, S6-S8, S11-S12. Inline. Done: `src/visual/features/case-notifications/{types,ledger,scope,useCaseNotifications,andinaPayNotifications,legacyNotice}.ts`.
- T2 — BV facts; S5, S9-S10, S14. Inline. Done: `bibliotecaVivaNotifications.ts`.
- T3 — panel integration, legacy notice dedupe, editor message; S12-S13. Inline. Done: `EventLogsPanel.tsx`, `TarjetaLogNuevo.tsx`, `BibliotecaVivaVsCodeWindow.tsx`, `CaseNotificationsList.tsx`.
- T4 — unit tests for the 12 requested validations; S3-S15. Inline. Done: `tests/caseNotifications.test.ts` (20 tests).
- T5 — Playwright visual walkthroughs and screenshots for both cases; S12. Inline. Done: `tests/e2e/case-notifications.spec.ts`, screenshots in `test-results/case-notifications/`.
- T6 — technical documentation. Inline. Done: `docs/architecture/avisos-orientacion-casos.md` and the cross-link in `docs/architecture/registro-actividad-y-anotaciones.md`.

## Log

**L1 (verbatim request).** Implementa un sistema de notificaciones automáticas para los ejercicios AndinaPay y BibliotecaViva de CyberSim, siguiendo este plan. … (full request quoted in the session; key constraints: keep «Siguiente» untouched, do not solve the exercise, reuse existing states/receipts, no inactivity reminders or new scores, exact texts AP-01..AP-06 and BV-01..BV-06, preserve student and evaluator test separation, no duplicates on reload/retry, panel history, visual verification of one walkthrough per case, report triggers and limitations.)

**L2 (decision).** Notifications are a derived, persisted ledger: facts are computed deterministically from the existing case snapshot and server receipts, then merged into a per-attempt ledger that keeps stable IDs, first-seen time, pending/attended status and the supporting revision. No second phase engine, expediente or source of truth is created.

**L3 (decision).** Pending confirmation and closure states are derived from `persistence.pendingCheckpoint`, checkpoint receipts and `finalReceipt`; the new text is informational and does not attribute missing knowledge to the student.

**L4 (decision).** AndinaPay configuration identity is a stable hash of the technical configuration fields, so stale-check notices are scoped once per configuration without relying on note edits or React refs.

**L5 (evidence).** `pnpm --filter @cybersim/frontend test` → 23 files, 173 tests pass. `pnpm --filter @cybersim/frontend run typecheck` → exit 0. `npx playwright test tests/e2e/case-notifications.spec.ts` → 2 passed; screenshots reviewed for both cases. `biome check` on every changed source and test file → clean. The existing `andinapay-partida.spec.ts` delivery test fails on stale labels ("Sellar diagnóstico inicial", "Informe de alcance y cierre") that no longer exist in the current Partida; it is a pre-existing failure at HEAD, verified by grepping the current components. The other existing AndinaPay/BibliotecaViva specs pass against a local dev server without a backend; with the Docker stack running, the fake e2e token is rejected by the real backend and the registry shows its auth-required gate, which is environmental.

**L6 (limitation).** `gentle-ai.exe` is blocked by the machine's application-control policy, so the native receipt-driven review could not be executed. No review receipt is claimed.
