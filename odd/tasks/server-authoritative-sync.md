# Server-authoritative sync for expediente and bitácora

Objective: make the server the single source of truth for the case file and the activity log, keep local storage only as a durable outbox plus a read-only projection, remove every user-visible conflict prompt, and reconcile automatically on entry and reconnect.

- Branch: `new-branch`
- Delivery: work-unit commits on the feature branch; push/PR/merge remain human decisions.
- Test runner: `pnpm --filter @cybersim/frontend test`, `pnpm --filter @cybersim/frontend run typecheck`, Playwright e2e specs under `apps/frontend/tests/e2e`.

## Specs

- **S1 (server truth).** When the server returns a case evidence snapshot or a note, that snapshot is adopted as the truth. Local storage is a read-only projection plus a durable outbox of operations that the server has not confirmed.
- **S2 (no conflict UI).** Entering the case days later, or from another browser, never shows "Hay otra versión del expediente" nor asks the student to choose between local and server. There is no manual "restore server copy" decision in the case UI.
- **S3 (automatic rebase).** A queued operation whose base revision is stale is re-based to the latest server revision and retried with a fresh operation id, up to a bounded number of attempts. The student is not asked to resolve it.
- **S4 (idempotent replay).** If the server already applied the queued operation (its operation id appears in the receipts), the client adopts the server result and clears the outbox entry without duplicating the product.
- **S5 (sealed and frozen products).** The server keeps enforcing that a sealed diagnosis cannot be replaced and that a frozen technical delivery cannot be rewritten. A stale submission that the server rejects causes the client to adopt the server version.
- **S6 (notes append).** A note revision conflict is resolved by appending a new revision on top of the latest server revision; the text is never discarded and no conflict prompt is shown.
- **S7 (drafts last-write-wins).** Annotation drafts are last-write-wins. The most recent available draft is presented; no "use the remote version" banner is shown.
- **S8 (queue discipline).** One flush runs at a time, operations drain in creation order, retryable failures back off with jitter, and a permanently rejected operation is quarantined instead of blocking the whole queue.
- **S9 (local is disposable).** Clearing local storage never loses server data. A reload or a new browser reconstructs the case and the bitácora from the server, then replays only the outbox.
- **S10 (transparent status).** Sync is communicated only as a non-blocking status (offline/error/retrying). Normal saving and reconciliation are silent.

## Research and decision

1. **Optimistic Offline Lock** (Fowler, 2003): detects a conflicting commit and rolls back / asks the user to resolve. Rejected as the user-facing behavior because it is exactly the reported failure.
2. **Transactional outbox + idempotency keys + server-authoritative last-write-wins** (Microsoft Azure Architecture Center / PowerSync offline-first guide): durable outbox, FIFO drain, idempotency key per write, client takes the server result. Chosen: transparent, survives lost responses, no duplicate products, local is disposable.
3. **CRDTs** (Yjs / Automerge): concurrent edits merge automatically. Rejected because merges are not meaningful for a sealed diagnosis, a frozen delivery, or an audited evidence ledger.
4. **Event sourcing**: append-only client events plus server projection. Rejected because the registry already provides an append-only event log; a second event layer would duplicate replay/snapshot/schema costs.

**Decision:** server-authoritative aggregate + durable outbox + idempotency keys + automatic rebase (option 2), with the existing server-side monotonic rules for sealed/frozen products. Local storage is only a projection and an outbox. No user-visible conflict decision.

## Risk register — 32 situations that can break the flow

Status legend: **fixed** (code + test in this change), **already covered** (existing behavior verified in this change), **deferred** (documented, out of the current implementation scope).

1. **Student enters days later with a stale `serverRevision` and local content that differs.** Fixed: `connect` adopts the server snapshot instead of setting `conflict`.
2. **Local storage was cleared; the server has the whole case.** Already covered: `connect` loads the server evidence and reconstructs the case; `CasePersistence.test.ts` covers an empty browser.
3. **A queued draft has a stale `expectedCaseRevision`.** Fixed: the pending operation is rebased to the latest server revision with a fresh operation id and retried.
4. **A queued sealed diagnosis has a stale base.** Fixed: rebase first; if the server already has that checkpoint or rejects the frozen change, adopt the server.
5. **The response to a submission was lost after the server committed.** Already covered: the receipt check treats the operation as applied and adopts it (`loseNextResponse` test).
6. **Two browsers of the same student edit the case.** Fixed: drafts are last-write-wins against the server; sealed products are first-valid-wins; no conflict prompt.
7. **The server already sealed a diagnosis and the local copy still shows it unsealed.** Fixed: adopting the server snapshot wins; the local stale flag is discarded.
8. **The local technical delivery is stale relative to a frozen server delivery.** Fixed: the server rejects the rewrite; the client adopts the frozen server version.
9. **The local report draft is newer than the server report.** Fixed: it is preserved as an unsent outbox draft only when it is based on the current server revision; otherwise the server wins (S1).
10. **The server has no evidence yet and the local copy has legacy sealed state.** Already covered: legacy products are downgraded to drafts, backed up locally, and pushed to the server.
11. **Network failure during submission.** Already covered: the pending operation stays in local storage, status is offline, and retry is automatic.
12. **Server 5xx during submission.** Already covered: retry with backoff; the outbox is never discarded.
13. **401 because the session expired mid-sync.** Already covered: the registry requires sign-in; the case outbox is kept and replayed after login.
14. **403/404 because the ledger or activity attempt is gone.** Already covered: the client does not silently create a second attempt; it reports the blocked state.
15. **The activity attempt belongs to another case.** Already covered: `CASE_MISMATCH` surfaces as a blocked state instead of writing into the wrong case.
16. **The activity attempt is open in another writer session.** Already covered: the writer lease returns `WRITER_CONFLICT`; the student can continue here and the outbox replays.
17. **Double-click or duplicate submit.** Already covered: one operation id per submission, a pending snapshot, and server-side idempotency.
18. **Same operation id replayed with a different payload.** Fixed: rebase uses a fresh operation id, and the server keeps `OPERATION_PAYLOAD_CONFLICT` for genuine mismatches.
19. **A note revision conflict.** Fixed: the client fetches the latest revision and appends a new revision; no conflict prompt.
20. **An annotation draft exists only on the server.** Fixed: opening the annotation uses the newest available draft (server or local) without a banner.
21. **An annotation draft exists only locally.** Already covered: the local draft is shown and dual-written to the server.
22. **The server rejects a note batch with 409.** Fixed: the note operation is rebased; events are re-sequenced or quarantined instead of blocking.
23. **The event batch has a sequence conflict.** Fixed: re-stamp the outgoing batch and retry; quarantine only after repeated rejection.
24. **A permanently invalid event.** Already covered: it is moved to the dead-letter store and the queue continues.
25. **Local storage is unavailable (private mode / quota).** Already covered: the registry falls back to memory and reports non-durability; the server remains authoritative.
26. **Local storage is cleared between sessions.** Already covered: the case and the bitácora are reconstructed from the server; only unsent outbox entries are lost.
27. **The student logs out and another student logs in on the same browser.** Already covered: storage keys are scoped by student/attempt; the old local copy is archived.
28. **The scenario revision or content hash changed.** Already covered: the server returns a version mismatch; the client must not merge incompatible content.
29. **The student closes the tab within the draft debounce.** Fixed: on the next entry, the last confirmed server snapshot is authoritative; if the edit was based on that revision it is pushed as an outbox draft.
30. **The flush timer and the online event fire together.** Already covered: a single `flushingRef` guard serializes the drain.
31. **The delivery confirmation runs while operations are pending.** Already covered: `prepareDelivery`/`confirmDelivery` flush first and refuse to confirm while pending; the UI explains the server state.
32. **The conflict banner blocks the Partida page.** Fixed: the banner and its two actions are removed; sync state is silent except offline/error.

## Tasks

- [x] T1 — Feature document, research, and risk register. Route: inline.
- [x] T2 — Case evidence: server-authoritative `connect`, automatic rebase, idempotent replay, no `conflict` status. Specs: S1, S3, S4, S5, S9.
- [x] T3 — Partida UI: remove the conflict banner and restore button; neutral sync status. Specs: S2, S10.
- [x] T4 — Activity registry: rebase note/diagnosis/delivery operations on 409; never block the queue. Specs: S6, S8.
- [x] T5 — Activity registry: drafts last-write-wins; remove the remote-draft banner. Specs: S7.
- [x] T6 — Activity registry: event 409 re-sequencing and quarantine. Specs: S8.
- [x] T7 — Architecture documentation updates. Specs: S1–S10.
- [x] T8 — Tests: unit tests, typecheck, lint, targeted e2e. Specs: all.

## Log

### L1 — Original request (verbatim)

> Mira este mensaje de que hay otra versión pendiente de la bitácora, tienes que eliminarlo, y justamente lo que me está ahorita permitiendo darme cuenta es de que el flujo está mal implementado actualmente, se supone que todo está en el servidor, y lo que se pone en local es simplemente para presentación, pero realmente la fuente de verdad es lo que queda guardado en el servidor. Siempre que apenas se ingresa, cada interacción como ya había dicho todo eso de la bitácora se iba guardando en el servidor y el flujo de sincronización con la parte local debe tener un proceso correcto de sincronización corrigiendo todo este tipo de detalles, porque ahora veo que yo ingreso aquí a los días y me aparece ese fallo porque tal vez hubo algún problema cargando lo antiguo y tratando de sincronizarse con lo nuevo que interactuo.
>
> Por favor haz por lo menos 30 preguntas de situaciones que podrían romper el flujo, y solucionalas, recuerda que yo quiero que sea transparente para el usuario esto del flujo de sincronización, lo que yo pido es que la bitácora se vaya guardando en el servidor siempre, si necesitas tenerlo en local para presentarlo en algún lugar entonces puedes hacer una copia de solo lectura pero el servidor es quien tiene la fuente de verdad y eso se apila.
>
> Respecto a las 30 preguntas que hagas de problemas en el flujo, quiero que consultes en internet viendo la mejor opción que tenemos, por lo menos consulta 3 opciones y evalúa y escoge la mejor, obviamente tomando en cuenta las condiciones de construcción que te di hace rato.

### L2 — Research evidence

- Martin Fowler, *Optimistic Offline Lock* (2003): detects a conflict and rolls back the transaction; the user resolves it. https://martinfowler.com/eaaCatalog/optimisticOfflineLock.html
- PowerSync, *Demystifying Offline-First Architecture Jargon*: durable outbox, FIFO drain, idempotency keys, server-authoritative state, last-write-wins, CRDT trade-offs, effectively-once delivery. https://docs.powersync.com/resources/architecture-guides/offline-first-architecture
- CRDT option: Yjs/Automerge (referenced by the same guide) for concurrent text; rejected because sealed products and an evidence ledger must not be merged automatically.
- Event sourcing option (referenced by the same guide): append-only events + projections; rejected as a second event layer over the existing registry.

### L3 — Design decision

Adopt the server-authoritative aggregate with a durable client outbox, idempotency keys, and automatic rebase. Local storage is a projection and an outbox, never a competing authority. No CRDT, no manual conflict UI.

### L4 — Implementation and evidence

- AndinaPay and BibliotecaViva `connect` adopt the server revision, keep the durable outbox, and rebase stale operations on `409` with a fresh `operationId`. `fail` never sets `conflict`.
- Partida screens no longer render "Hay otra versión del expediente", "Reintentar sincronización" or "Conservar respaldo local y cargar versión del servidor". Only offline/error produce a neutral, non-blocking notice.
- Registry notes, diagnoses and deliveries rebase on `409`; the queue quarantines an irreconcilable operation and continues. Event batches re-sequence and retry on `409`.
- Annotation drafts are last-write-wins and the remote-draft banner is gone.
- Verification: typecheck passes; Vitest 153/153; Biome clean on the changed files; Playwright e2e `activity-resume`, `activity-reauth`, `activity-3d-selection`, `anotaciones`, `andinapay-notes-deliverables`, `bibliotecaviva-anotaciones` 12/12; `bibliotecaviva` 3/3 with one worker.
- Known baseline failure: the `andinapay-partida.spec.ts` tests that do not mock `/api/registro` fail on the base commit because the registry auth gate covers the page.
