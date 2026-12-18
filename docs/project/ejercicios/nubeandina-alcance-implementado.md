# NubeAndina · alcance implementado del patrón AndinaPay

**Estado:** implementación local del flujo nuevo y de la compatibilidad histórica de NubeAndina (catálogo 105, `cwe-502-nubeandina`). Este documento describe el comportamiento verificable en el código y las validaciones ejecutadas; no sustituye la aprobación docente ni una revisión independiente. La especificación de referencia es [tres-casos-patron-andinapay.md](../../../odd/tasks/tres-casos-patron-andinapay.md) (S1–S4, S7–S10) y la ficha del caso es [cwe-502-nubeandina.md](cwe-502-nubeandina.md).

## 1. Recorrido implementado

La Partida mantiene cinco actividades accesibles desde el inicio, sin bloqueo por índice derivado ni salto automático de pestaña: **Encargo → Investigación → Intervención → Comprobación → Entrega**. La pestaña elegida se conserva al recibir guardados o respuestas del servidor y se marca con `aria-current`.

| Actividad | Interfaz implementada | Evidencia persistida |
| --- | --- | --- |
| **Encargo** | Introducción literal del caso, `Recursos del caso` explicado una sola vez y botón `Abrir Correo`. Sin `Producto esperado`, requisitos ni accesos repetidos a otras aplicaciones. | `noticeRead` y consulta del aviso en Correo. |
| **Investigación** | Editor `Diagnóstico` con `DeliverableNotesPanel variant="simplified"`, escritura directa y notas opcionales de Observaciones. | `work.diagnosisDraft` y selección de notas; sin diagnóstico sellado obligatorio en flujo nuevo. |
| **Intervención** | Editor `Decisión de intervención`, escritura directa y pie literal `Puedes guardar y aplicar los cambios de restauración en Visual Studio Code.` | `work.decision`; la revisión técnica vive en `draftRevision`, `savedRevision` y `appliedRevision`. |
| **Comprobación** | Botón `Comprobar intervención`, estado `Comprobando…`, encabezado `Condiciones de la intervención`, cuatro filas con `Cumple`, `No cumple` o `Sin comprobar`, resúmenes literales, aviso de desactualización e incidencia. | `state.reviews` con la revisión automática solicitada. |
| **Entrega** | Editor `Informe final`, notas opcionales, texto fijo de cierre, `Versión en uso: {versión}.`, aviso de cambio guardado pendiente, botón `Entregar`/`Enviando entrega…`, confirmación pendiente y `Reintentar confirmación`. | `work.closure` y ambos indicadores `artifactSubmitted`/`reportSubmitted`; recibo final en `persistence.finalReceipt`. |

La navegación a Visual Studio Code usa el escritorio existente. En el editor, `src/restore-session.ts` muestra el título `Restauración de sesiones` y alternativas `Opción 1`…`Opción 6` en el orden actual; `src/publish-session.ts` muestra `Aplicación de cambios al espacio de trabajo` y `Cuándo se aplican los cambios` con `A medida que se recuperan` / `Al terminar la restauración`; `dependencies/dependencies.lock` y el catálogo local conservan la dependencia ficticia y muestran el control `Versión de la dependencia` cuando el archivo es editable. Las acciones y estados visibles son `Versión inicial`, `Versión {n}`, `Versión en uso: {versión}.`, `Hay cambios sin guardar.`, `Cambio guardado. El servicio sigue usando {versión}.`, `El servicio ya está usando {versión}.`, `Guardar cambios`, `Aplicar cambios`, `Descartar borrador`, `Ver cambios`/`Volver al código`, `No se pudieron guardar los cambios.`, `No se pudo aplicar el cambio. El servicio sigue usando {versión}.` y `Esta entrega es de solo lectura.` La comparación solo aparece cuando hay diferencias reales del archivo seleccionado.

La aplicación NubeAndina conserva las vistas `Sesiones`, `Muestras recibidas`, `Registros` y `Servicio`. En `Sesiones` se guarda una sesión propia (`Guardar sesión`) y se retoma (`Retomar sesión`) con la revisión aplicada vigente; las ejecuciones se guardan con su revisión y origen. Los detalles de ejecución se consultan en el desplegable `Ver detalles` con `Estado anterior` y `Estado posterior`, y los resultados usan `Sesión retomada`, `La sesión fue rechazada.` o `No se pudo retomar la sesión por un fallo del simulador.` En `Servicio` se destaca `Versión en uso: {versión}.` y el estado efectivo del espacio, sin repetir tablas de revisión guardada ni datos del editor. En `Registros` se conservan los antecedentes para comparar antes y después.

El correo conserva remitente, identificador, fecha, adjuntos y referencias; su asunto, vista previa y párrafos usan los textos literales S7. Las notificaciones de NubeAndina emiten solo el aviso inicial `Nuevo mensaje de Operaciones` / `Hay un aviso sobre cambios al retomar sesiones. Puedes leerlo en Correo, en el PC de NubeAndina.` y la confirmación de lectura `Aviso consultado` / `Ya consultaste el aviso.`; las familias históricas se exportan para su resolución (`NUBEANDINA_RESOLVED_PREFIXES` y `NUBEANDINA_RESOLVED_IDS`).

## 2. Condiciones visibles y revisión automática

La evaluación usa `restoreSession` y fixtures S01–S09 sobre copias aisladas; acepta estrategias admisibles por propiedades (por ejemplo N3, N4 o N6 con publicación preparada, sin depender del identificador ni de la versión de dependencia) y rechaza estrategias que sólo actualizan la dependencia.

| Condición | Cumple | No cumple |
| --- | --- | --- |
| `La aplicación usa la configuración guardada` | `La aplicación usa la revisión guardada.` | `Hay un cambio guardado que la aplicación todavía no usa.` |
| `Las sesiones legítimas se pueden retomar` | `Las sesiones válidas recuperaron sus datos y conservaron sus permisos.` | `Alguna sesión válida perdió datos o no pudo retomarse.` |
| `Las sesiones inválidas se rechazan sin cambios` | `Las sesiones inválidas se rechazaron y el espacio quedó intacto.` | `Alguna sesión inválida produjo cambios o recibió permisos que no le correspondían.` |
| `Una restauración interrumpida deja intacto el espacio` | `Cuando se interrumpió la restauración, el espacio anterior quedó intacto.` | `La interrupción dejó cambios parciales en el espacio.` |

Una excepción real del simulador produce `Sin comprobar` con el resumen `No se pudo comprobar esta condición por un fallo del simulador.` y una incidencia con procedencia `client` o `server`. La interrupción controlada usa `faultAfterFirstField` sobre una restauración válida: una publicación `staged` conserva el estado anterior; una publicación `eager` deja cambios parciales aunque el restaurador sea admisible. Un borrador sin guardar no cambia la versión comprobada; guardar otro cambio o aplicar otra revisión quita vigencia a la revisión automática.

Cada `NdReview` guarda `reviewId`, momento, versión del verificador y de datos, revisión aplicada, revisión guardada pendiente, firma estable de la configuración (diff/commit/dependencia + revisión guardada), condiciones, incidencias y número secuencial. El servidor valida revisiones y ejecuciones guardadas contra revisiones conocidas, rechaza condiciones inventadas, revisiones desconocidas, resultados alterados y ejecuciones no reproducibles, y conserva las incidencias declaradas por el cliente con su procedencia.

## 3. Entrega única y compatibilidad histórica

- **Flujo nuevo (`nubeandina-flow-2`, `nubeandina-review-1`):** `checkpoint: 'report'` acepta un informe no vacío sin diagnóstico sellado, sin decisión escrita, sin ejecuciones manuales y sin comprobaciones previas. El servidor ejecuta `verifyNubeAndina` sobre la revisión aplicada aunque el resultado sea desfavorable, construye `work.closure` con informe, diagnóstico, decisión, revisión aplicada, entregables/notas, ejecuciones, revisiones automáticas, verificación docente, momento y versiones `{flow, review, fixtures, verifier}`, y marca ambos indicadores en el mismo cierre. No se fabrica `AttemptRecord.diagnosis`.
- **Versiones:** `NUBEANDINA_CASE_VERSIONS` añade `flow: 'nubeandina-flow-2'`; las versiones enviadas al contrato (`NubeAndinaPersistence`) incluyen `flow` y no incluyen `review`, que no es campo de `AttemptVersionSet`. Se conservan `fixtures: 'nubeandina-fixtures-1'`, `verifier: 'nubeandina-verifier-1'` y la batería docente existente.
- **Pruebas del estudiante:** `nubeAndinaStudentTests(snapshot)` devuelve, en flujo nuevo, las operaciones guardadas por el estudiante (incluidas sesiones propias) y las revisiones automáticas con `instrumentId: 'automatic_intervention_review'`, firma/versión de datos, entrada, resultado observado, momento y versión efectiva. En expedientes históricos conserva el mapeo de `work.delivery?.executions`. La batería docente no se exporta como prueba del estudiante.
- **Compatibilidad:** los expedientes históricos siguen leyendo `sealedDiagnosis`, `delivery`, `supersededDeliveries` y `reopenCount`; la técnica histórica congelada mantiene su bloqueo, permite completar el informe sin crear `closure` nueva y conserva `reopen_technical` en la tienda. En flujo nuevo la interfaz no muestra ni usa la reapertura técnica. `normalizeSnapshot` integra `reviews: []` y `closure: null` para expedientes anteriores.
- **Bloqueos:** en flujo nuevo la edición de herramientas depende del permiso de escritura, del intento abierto/no congelado y del recurso editable, no de un diagnóstico sellado. Guardar/aplicar/descartar y registrar ejecuciones quedan bloqueados en intentos congelados o de solo lectura. `discard_draft` tiene guardia de congelado.

## 4. Integración compartida

La integración común ya quedó conectada:

- `LevelSelectionMenuList.tsx` incluye `cwe-502-nubeandina` entre los casos que abren `/fases-partida` al iniciar o continuar.
- `VistaOficina.tsx` ya no redirige a Partida por la introducción de NubeAndina; la barra lateral abre Oficina directamente y la navegación normal conserva la cámara. Solo «Abrir Correo» enfoca el PC desde Partida.
- `escenarioEjercicios.ts` publica el título y la descripción literales del caso.
- `useCaseNotifications.ts` utiliza `NUBEANDINA_RESOLVED_IDS` y los prefijos históricos.
- `CaseEvidenceController.ts` conecta `nubeAndinaStudentTests(snapshot)` para exportar las operaciones del estudiante y su revisión automática con procedencia separada de la batería docente.
- El ledger y el contrato permiten el cierre directo con `work.closure` sin diagnóstico sellado inventado, manteniendo la entrega técnica histórica congelada.

## 5. Validaciones ejecutadas

Fecha de ejecución: 2026-12-17. Todas las pruebas se ejecutaron en local con Vitest, lint, typecheck y build; no se usó E2E ni Playwright.

- `pnpm exec biome check --write` sobre los archivos modificados: sin correcciones pendientes.
- `pnpm --filter @cybersim/exercises exec vitest run tests/nubeandina.test.ts tests/nubeandina-case.test.ts`: 2 archivos, 29 pruebas aprobadas.
- `pnpm --filter @cybersim/frontend exec vitest --run tests/nubeandinaSavedSession.test.ts tests/nubeAndina.test.ts tests/nubeAndinaNotifications.test.ts tests/components/nube-andina-partida.component.test.tsx tests/components/nube-andina-editor.component.test.tsx tests/components/nube-andina-app.component.test.tsx`: 6 archivos, 28 pruebas aprobadas.
- `pnpm --filter @cybersim/backend exec vitest --run --config vitest.integration.config.ts tests/integration/evidence/nubeandina-evidence.integration.test.ts`: 6 pruebas aprobadas, incluidas cierre directo, evidencia, rechazo de alteraciones y compatibilidad de intento abierto.
- `pnpm --filter @cybersim/frontend exec vitest --run tests/integration/three-cases-persistence.integration.test.ts`: recuperación de respuesta perdida, recarga del cierre y confirmación pendiente para los tres casos.
- `pnpm test:unit`, `pnpm test:components`, `pnpm test:infra`, `pnpm test:integration:safety`: aprobados.
- `node infra/integration/run.mjs`: `passed` en 27 830 ms (presupuesto 180 s; objetivo 120 s), 61 pruebas backend y 10 frontend aprobadas.
- `pnpm lint`, `pnpm typecheck`, `pnpm build`: aprobados.

Cobertura añadida: evaluador de las cuatro condiciones (estrategias N3/N6/N4 con publicación preparada, actualización aislada de dependencia, interrupción con publicación por partes, cambio guardado pendiente, incidencia con procedencia), cierre único con versión inicial y sin diagnóstico sellado, validación de revisiones/ejecuciones alteradas, revisión vigente frente a borrador y desactualizada al guardar/aplicar, compatibilidad con técnica histórica congelada e informe pendiente, guardar/retomar sesión propia antes y después de aplicar, bloqueo de solo lectura y congelado, textos literales de Partida/editor/aplicación/correo/notificaciones y ausencia de reapertura técnica y formularios obsoletos en flujo nuevo.

## 6. Referencias de código

- Dominio y preparación del servidor: [model.ts](../../../packages/exercises/src/nubeandina/model.ts), [case.ts](../../../packages/exercises/src/nubeandina/case.ts).
- Tienda y fases: [caseProgress.ts](../../../apps/frontend/src/visual/features/nubeandina/state/caseProgress.ts), [phases.ts](../../../apps/frontend/src/visual/features/nubeandina/state/phases.ts), [engine.ts](../../../apps/frontend/src/visual/features/nubeandina/engine.ts).
- Interfaz: [NubeAndinaPartida.tsx](../../../apps/frontend/src/visual/features/nubeandina/components/NubeAndinaPartida.tsx), [NubeAndinaVsCodeWindow.tsx](../../../apps/frontend/src/visual/features/nubeandina/components/NubeAndinaVsCodeWindow.tsx), [NubeAndinaAppWindow.tsx](../../../apps/frontend/src/visual/features/nubeandina/components/NubeAndinaAppWindow.tsx), [NdExecutionView.tsx](../../../apps/frontend/src/visual/features/nubeandina/components/NdExecutionView.tsx), [NubeAndinaMailWindow.tsx](../../../apps/frontend/src/visual/features/nubeandina/components/NubeAndinaMailWindow.tsx), [NubeAndinaPersistence.tsx](../../../apps/frontend/src/visual/features/nubeandina/components/NubeAndinaPersistence.tsx).
- Datos y notificaciones: [project.ts](../../../apps/frontend/src/visual/features/nubeandina/data/project.ts), [mailbox.ts](../../../apps/frontend/src/visual/features/nubeandina/data/mailbox.ts), [nubeAndinaNotifications.ts](../../../apps/frontend/src/visual/features/case-notifications/nubeAndinaNotifications.ts).
