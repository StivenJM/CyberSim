# AndinaPay · Intervención simplificada por rotación del token

Objetivo: que la fase 3 se lea y opere como el diagnóstico (notas de Acciones + comentario opcional) y que la única vía de solución sea cambiar `SETTLEMENT_ARCHIVE_TOKEN` y reiniciar el servicio.
Branch: `new-branch` · Estrategia de entrega: `ask-on-risk` · Runner: `vitest` (`pnpm --filter @cybersim/exercises test`), `pnpm --filter @cybersim/frontend test`, `pnpm typecheck`, `pnpm lint`.

## Specs

- S1. La fase «Intervención justificada» no muestra los «Controles del entorno simulado» ni la selección de registros R01/R02. Se elimina del formulario el lote de migración, la ubicación de la clave, el retiro/restauración de la clave operativa, el alcance del control preventivo, las excepciones y el bloque «Configuración actual del caso».
- S2. La fase 3 se prepara como el diagnóstico: se elige al menos una nota de «Acciones» o se marca «No usar ninguna nota», y se puede escribir un «Comentario adicional (opcional)». La revisión elegida se conserva al presentar y el texto resultante alimenta `work.decision`.
- S3. «La forma de solucionarlo» es «cambiar el valor de la variable de entorno y luego reiniciar el servicio». Guardar una variable en «Variables de entorno» aplica la configuración; reiniciar en «Despliegue» la carga en el servicio.
- S4. Falla cerrada: si `SETTLEMENT_ARCHIVE_TOKEN` está vacío o ausente, iniciar o reiniciar el servicio se rechaza con un mensaje explícito y el servicio no queda en ejecución.
- S5. Rotar el token (valor distinto del filtrado `andinapay-demo-only-k1-7d13b59f`) y reiniciar aplica la recuperación interna: R01/R02 quedan cifrados con K2, el escritor y app-payments usan K2, K1 queda retirado, la fuente de clave es restringida y la prevención cubre historial y cambios nuevos. Sin reinicio no hay rotación.
- S6. La batería conserva su significado: B1/B2 continuidad de lectura y escritura, Q1/Q2 copia operativa y custodia, Q3 exige además que ni la configuración aplicada ni el servicio conserven el token filtrado, C1 declara la exposición residual de la copia histórica, C2/C3 contrastes criptográficos, C4 prevención, C5 identificador público.
- S7. La fase 3 no se puede intervenir antes de sellar el diagnóstico; la entrega técnica congelada bloquea variables y servicio.

## Tasks

| ID | Tarea | Specs | Ruta | Estado |
| -- | ----- | ----- | ---- | ------ |
| T1 | Dominio: campos `environment` y `serviceToken`, comando `save_environment`, rotación al iniciar/reiniciar, Q3 con token | S3–S6 | inline | hecho · `packages/exercises/src/andinapay/model.ts` |
| T2 | Validación del estado y del entregable `decision` con forma de notas | S2, S6 | inline | hecho · `submission.ts`, `caseNotes.ts` |
| T3 | Panel de notas reutilizable para `decision` (Acciones) con comentario opcional | S2 | inline | hecho · `DiagnosisNotesPanel.tsx`, `DeliverableNotesPanel.tsx` |
| T4 | Fase 3 sin controles, con consigna de token + reinicio y requisitos actualizados | S1, S3 | inline | hecho · `AndinaPayPartida.tsx`, `caseProgress.ts` |
| T5 | «Variables de entorno» aplica la configuración y explica el reinicio | S3, S4, S7 | inline | hecho · `AndinaPayCaseWorkspace.tsx` |
| T6 | Pruebas de dominio, store y e2e | S2–S6 | inline | hecho · `andinapay.test.ts` (150), `andinaPayProgress.test.ts` (195 en total). E2E: la spec nueva pasa en una ejecución; la suite E2E del entorno falla igual en la base (canvas, redirección `/`) |
| T7 | Documentación del ejercicio actualizada | S3–S6 | inline | hecho · `andinapay-partida-fases.md`, `implementacion.md`, nota en la ficha |

## Log

### L1 — Pedido original (verbatim)

> Estaba viendo el ejercicio de AndinaPay y algo de lo que puedo darme cuenta es que la parte de "intervención justificada" es innecesariamente confuso y complejo. Preferiría que mejor sea algo como la parte del diagnóstico donde solo escojo mi nota de acción y también podría escribir una nota más opcional. Por que veo que tienes esos controles del entorno simulado que son innecesariamente cofusos que están en la segunda imagen y todo eso toca eliminar y mejor hacelo parecido a la parte de diagnóstico.

### L2 — Corrección del alcance (verbatim)

> listo, realmente eso de R01 y R02 no quiero que vaya, y no es que quede irresoluble, quiero que la forma de solucionarlo sea como tal esa acción de cambiar el valor de la variable de entorno y luego reiniciar el servicio, ya que justamente eso soluciona el problema de filtración que había antes, entonces cuando se haga eso es porque se quitó el problema de la API aplicando el valor nuevo de variable ya que justamente el error era que la variable antigua estaba filtrada. Así que se solucionará haciendo esas acciones y también obviamente por eso te pedí también la selección de alguna nota de acción tal como está en diagnóstico.
>
> Es decir todo lo que te pedí que elimines, elimina nomás

### L3 — Evidencia y decisión técnica

- Los controles eran la única superficie que emitía `stage_key`, `set_key_source`, `rekey_records`, `commit_recovery`, `retire_key_early`, `restore_key_for_recovery` y `configure_prevention`; el estado verificado (`index`, `writerKey`, `retiredKeys`, `keySource`, `prevention`) depende de ellos. Se conservan como comandos internos del modelo y la recuperación se dispara desde el reinicio con token rotado (S5), no desde un formulario.
- `ANDINAPAY_ENV_VARIABLES` deriva de `.env` (`SETTLEMENT_ARCHIVE_TOKEN=andinapay-demo-only-k1-7d13b59f`); el token filtrado se exporta como `ANDINAPAY_LEAKED_TOKEN` para compartirlo entre modelo y progreso.
- El backend ya acepta selecciones multi-nota genéricas (`noteSelections.ts` usa `'notes' in selection`); el único límite estaba en `caseNotes.ts`.

### L4 — Riesgo declarado

- Formato persistido del expediente y del entregable `decision` (item 1) y contrato validado por el backend (item 3). Requiere verificación independiente.

### L5 — Implementación y evidencia

- `save_environment` aplica la configuración; `start_service`/`restart_service` rechazan sin token (`TOKEN_REQUIRED`) y, con un token distinto del filtrado, reaplican la recuperación completa y la prevención.
- `verifyAndinaPay` Q3 exige token aplicado y token de servicio distintos del filtrado; C4 pasa tras el reinicio.
- Fase 3: sin `fieldset` de controles, sin lote, sin prevención ni configuración; selector de notas de Acciones, «No usar ninguna nota en esta intervención» y comentario opcional.
- «Variables de entorno» guarda vía comando y muestra el error del gate (diagnóstico/decisión) o del token vacío.
- Verificación ejecutada: `pnpm --filter @cybersim/exercises test` 150/150; `pnpm --filter @cybersim/frontend test` 195/195; `pnpm --filter @cybersim/exercises typecheck`, `@cybersim/frontend typecheck` y `@cybersim/backend typecheck` en 0; `pnpm lint` en 0.
- E2E: `andinapay-partida.spec.ts` falla en 4 especificaciones preexistentes (redirección `/` y canvas) también con el código de la base; la especificación nueva pasó en una ejecución completa y no se pudo reproducir de forma estable por ese entorno. No se usa como prueba de cierre.

### L6 — Verificación independiente y corrección

- Verificador independiente: S1–S7 en paso; dos hallazgos.
- Bloqueante corregido: una entrega congelada guardada con el formato anterior no podía presentar el informe porque `configuration(previous.state)` carecía de `environment` y `serviceToken` y el hash no coincidía. `prepareAndinaPaySnapshot` ahora normaliza `previous.state` con `createAndinaPayState()` antes de comparar; tres pruebas de regresión en `packages/exercises/tests/andinapay.test.ts` (carga de expediente antiguo, informe de entrega congelada anterior y validación de `decision`).
- Hallazgo descartado: los cambios en `case-notifications/*` estaban en el árbol de trabajo antes de esta tarea y no se tocaron.
- Riesgo declarado: `Risk: item 1 (formato persistido) + item 3 (contrato validado por backend)`.
- Verificación final: 153/153 ejercicios, 195/195 frontend, tres typecheck en 0 y `pnpm lint` en 0.
