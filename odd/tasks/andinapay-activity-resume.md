# AndinaPay activity resume and replay
Branch: `new-branch` · Test runners: backend Vitest, frontend Playwright.
Delivery: one local review slice (`single-pr` if later requested), 395 authored lines. No push or PR; earlier auth changes are separate.

## Specs
- S1 — «ahora mismo tengo ese error y no sé de que se trata pero tienes que revisarlo en la página web en [http://127.0.0.1:5173](http://127.0.0.1:5173) en AndinaPay y ver por qué se produce el error para que lo soluciones». Diagnose the quarantine warning. An unchanged event that was already written must be acknowledged after re-stamping, without rewriting or duplicating it. Different contents or a different attempt must remain rejected.
- S2 — «salir y volver en un tiempo, o salir y volver en otra máquina». Resume the same attempt from a browser with no saved local mode. Reopen a closed local writer session without silent takeover; an active other writer must still require explicit takeover.
- S3 — «quiero que veas los casos del flujo y haz que funcione bien todo». Verify initial entry, confirmed replay, delayed return, clean browser recovery, and active writer conflict. Keep existing auth, durable local queue and quarantined records intact. A new browser only gets server-confirmed data.

## Tasks
- [x] T1 — S1: replay acknowledges immutable event content without duplicating it; cross-attempt/changed-content checks pass. Route: inline; commit `1c0db747c96ecd10745fe61759369f08e07d9279`.
- [x] T2 — S2–S3: cold-browser resume, delayed writer renewal and explicit ownership conflict verified. Route: inline; commit `1c0db747c96ecd10745fe61759369f08e07d9279`.

## Log
- L1 — «Sigue teniendo el mismo error, es que como te digo parece que hay errores en el flujo que no llega a considerar todas las alternativas, quiero que tú mismo te tomes un tiempo para pensar en todo lo que puede hacer el usuario, por ejemplo salir y volver en un tiempo, o salir y volver en otra máquina, y así mezclando esos factores el flujo no saldrá como esperas, de ahí mira todas las opciones y comprueba qué está pasando, quiero que hagas el flujo resistente y bien pensado para todos los casos que pueden producir errores. Entonces, quiero que veas los casos del flujo y haz que funcione bien todo, ahora mismo tengo ese error y no sé de que se trata pero tienes que revisarlo en la página web en [http://127.0.0.1:5173](http://127.0.0.1:5173) en AndinaPay y ver por qué se produce el error para que lo soluciones».
- L2 — Local browser: real login and AndinaPay navigation showed the server-confirmed case and explicit other-writer dialog. Did not take over the user's session. The screenshot warning is a separate per-event quarantine path. Existing unstaged auth fixes are kept unchanged.
- L3 — RED: backend emitted `eventId: reused with different content` for stable event under a new sequence, returned no resume metadata for mode mismatch, and did not renew the original writer after three days. Playwright confirmed both browser failures.
- L4 — GREEN: 18 focused backend tests; 8 browser tests; workspace typecheck passed; unit suites passed (92 backend, 130 frontend, 146 packages; 6 backend integration tests skipped). Backend loopback tests needed sandbox approval. Independent probes verified unchanged persisted event hashes and active-writer conflict. Did not run a two-physical-machine or database race simulation.
- L5 — Committed only this work unit on `new-branch`; prior auth fixes remain uncommitted. Existing quarantined events are not replayed or deleted. Native review preflight follows for the committed range only.
