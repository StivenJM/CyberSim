# TalentoAndino — alcance implementado

> **Evidencia local de esta iteración.** Este documento describe el rediseño de
> TalentoAndino con el patrón AndinaPay (revisión automática por condiciones,
> entrega única con informe, edición directa y compatibilidad histórica). No
> constituye validación con estudiantes ni calificación de competencia.

**Estado:** implementado localmente en dominio, tienda e interfaz aislada; la
integración del controlador/ledger del backend y las pruebas compartidas se
delegan al orquestador de la tarea común. La especificación de diseño permanece
en [`cwe-434-talentoandino.md`](./cwe-434-talentoandino.md).

## Identidad y textos

- Catálogo: id `103`, slug `talentoandino-cargas-seguras`, caso
  `cwe-434-talentoandino`, forma `A`, línea corta `Archivos inesperados en el
  portal`.
- Título visible: `TalentoAndino: archivos inesperados`.
- Introducción visible: `TalentoAndino recibe hojas de vida y fotografías por su
  portal. Reclutamiento encontró una página inesperada y archivos que no
  reconoce. Te encargaron investigar qué ocurrió y proteger los documentos sin
  interrumpir las postulaciones.`
- Recursos del caso: `En el PC de TalentoAndino encontrarás el aviso en Correo,
  los archivos y registros en el portal y el código del sevicio web de Talento
  Andino en Visual Studio Code.`

Los textos literales del caso se concentran en
[`talentoandino/phases.ts`](../../../apps/frontend/src/visual/features/talentoandino/state/phases.ts),
[`TalentoAndinoPartida.tsx`](../../../apps/frontend/src/visual/features/talentoandino/components/TalentoAndinoPartida.tsx),
[`mailbox.ts`](../../../apps/frontend/src/visual/features/talentoandino/data/mailbox.ts)
y [`talentoAndinoNotifications.ts`](../../../apps/frontend/src/visual/features/case-notifications/talentoAndinoNotifications.ts).

## Recorrido implementado del estudiante

Partida abre siempre en `Encargo` y ofrece las cinco actividades sin bloqueos,
sin índice derivado y sin salto automático de pestaña. La pestaña elegida se
respeta ante respuestas del servidor y guardados. Los estados literales de las
actividades son:

| Actividad | Descripción visible | Estados |
| --- | --- | --- |
| Encargo | Lee el aviso para conocer el incidente y los recursos disponibles. | Aviso sin consultar / Aviso consultado |
| Investigación | Explica qué crees que ocurrió y en qué observaciones te apoyas. Puedes cambiar tu diagnóstico si encuentras algo nuevo. | Sin diagnóstico registrado / Diagnóstico guardado |
| Intervención | Explica qué decidiste cambiar y por qué. | Decisión sin registrar / Decisión registrada |
| Comprobación | Pulsa Comprobar intervención para revisar la versión en uso. | Sin comprobar / Comprobación desactualizada / `{n} de 5 condiciones cumplen` / Comprobación incompleta |
| Entrega | Explica qué ocurrió, qué cambiaste, qué pudiste comprobar y qué quedó pendiente. | Trabajo abierto / Confirmación pendiente / Entrega recibida |

1. **Encargo.** Lee el aviso directamente en Correo, sin botón de acceso en
   Partida. Los recursos se explican una sola vez bajo «Recursos del caso».
2. **Investigación.** Escribe directamente en el editor `Diagnóstico` con notas
   opcionales de Observaciones. No existe confirmación de diagnóstico, «No lo
   sé» como desbloqueo ni requisito previo para las demás herramientas.
3. **Intervención.** Escribe directamente en `Decisión de intervención` con
   notas opcionales de Acciones y el pie `Puedes cambiar las reglas en Visual
   Studio Code y revisar los archivos anteriores en el portal.`.
4. **Comprobación.** El botón `Comprobar intervención` ejecuta la revisión
   automática sobre la revisión aplicada y el cambio guardado pendiente. El
   resultado conserva las cinco condiciones, su estado `Cumple` / `No cumple` /
   `Sin comprobar` y el resumen literal.
5. **Entrega.** El editor `Informe final` admite notas opcionales, muestra el
   texto fijo de cierre, `Versión en uso: {versión}.` y el aviso de cambio
   guardado pendiente. `Entregar` cierra una sola vez; `Enviando entrega…`,
   `Tu informe está guardado. Falta confirmar la recepción.`,
   `Reintentar confirmación` y `Entrega recibida.` reflejan el recibo del
   servidor. Un envío fallido conserva el trabajo con `No se pudo enviar la
   entrega. Tu trabajo se conserva.`.

Los estados de sesión conservan los textos `Este intento está en solo
lectura.`, `Sin conexión. Tu trabajo se conserva en este equipo.`,
`No se pudo guardar tu trabajo en este equipo.` y `No se pudo sincronizar tu
trabajo. Revisa la conexión y vuelve a intentarlo.`.

## Condiciones visibles

La evaluación se implementa en
[`packages/exercises/src/talentoandino/model.ts`](../../../packages/exercises/src/talentoandino/model.ts)
con `applyTalentoAndino` sobre copias aisladas de la revisión aplicada. Lee las
acciones de inventario ya aplicadas y nunca aplica medidas por su cuenta.

1. `El portal usa las reglas y los cambios de archivos guardados` — compara la
   política e inventario de la revisión aplicada con la revisión guardada
   pendiente. `El portal usa la revisión guardada.` / `Hay reglas o cambios de
   archivos guardados que el portal todavía no usa.`
2. `Las postulaciones válidas conservan sus documentos` — comprueba T01, T02,
   T09, T12 y T13 (admisión, límites, relación, marcador, propietario y
   reclutador asignado) y que dos cargas T01 conserven identidades distintas.
   `Los documentos válidos se guardaron y se recuperaron correctamente.` /
   `Algún documento válido se perdió, se reemplazó o no pudo recuperarse.`
3. `El servicio rechaza archivos que no cumplen las reglas` — usa la petición
   directa al receptor, no el filtro del formulario; exige rechazo por tipo o
   tamaño de T03/T04/T05/T10/T11/T06/T07. Distingue un fallo del analizador
   como incidencia neutral, no como rechazo. `El servicio rechazó los archivos
   fuera de las reglas.` / `El servicio admitió un archivo fuera de las reglas
   o no aplicó el límite correspondiente.`
4. `Los documentos solo se entregan cuando corresponde` — impide recuperar un
   pendiente antes de resolver, exige acceso autorizado de propietario y
   reclutador para cargas nuevas aprobadas y deniega visitante, otra cuenta y
   cualquier origen directo alternativo. Un bloqueo total de descargas no
   satisface la función legítima. `Los documentos quedaron disponibles solo en
   las condiciones permitidas.` / `Algún documento pudo obtenerse antes de
   tiempo o por un acceso no autorizado.`
5. `Los archivos anteriores reciben el tratamiento adecuado` — exige LG01
   trasladado y recuperable por propietario y reclutador por el handler, sin el
   origen público anterior, y LG02/LG03 aislados sin descarga ordinaria
   conservando metadatos y procedencia. `Se conservó el documento legítimo y se
   aislaron los archivos sospechosos.` / `Quedaron archivos anteriores sin
   tratar o se perdió el acceso a un documento válido.`

Un fallo de infraestructura produce `Sin comprobar` con el resumen `No se pudo
comprobar esta condición por un fallo del simulador.` y una incidencia con
procedencia (`client` o `server`) y condición. Las variantes de almacenamiento
se aceptan por sus efectos (S1 y S2 son válidas); cambiar solo reglas deja
pendiente el inventario anterior.

## Versiones y compatibilidad

- Flujo nuevo: `talentoandino-flow-2` (`TA_FLOW_VERSION`).
- Revisión visible: `talentoandino-review-1` (`TA_REVIEW_VERSION`).
- Datos/fixtures: `talentoandino-fixtures-1`; verificador docente existente:
  `talentoandino-verifier-2`; batería docente `talentoandino-server-bqc-1`.
- `TA_VERSIONS` enviado al contrato incluye `flow` y no `review`;
  `TA_CASE_VERSIONS` expone ambos identificadores para consumidores internos.
- `state.reviews` conserva `TaReview` (`reviewId`, `at`, `verifierVersion`,
  `dataVersion`, revisión aplicada y guardada, `configurationSignature`,
  condiciones, incidencias y revisión secuencial). `isTaReviewCurrent` mantiene
  vigente una revisión al editar notas, pestaña o borrador y la invalida al
  guardar otro cambio pendiente o aplicar otra revisión.
- `work.closure` conserva `TaFinalClosure` con informe, diagnóstico, decisión,
  revisión aplicada, entregables, ejecuciones, revisiones automáticas,
  verificación docente, momento y versiones `{flow, review, fixtures, verifier}`.
- Los expedientes históricos se leen con `reviews: []` y `closure: null`. La
  rama histórica `diagnosis → technical → report` permanece congelada, permite
  completar el informe y no se reinterpreta. Una entrega final presentada es de
  solo lectura.
- `talentoAndinoStudentTests(snapshot)` exporta en flujo nuevo las operaciones
  guardadas y las revisiones automáticas con `instrumentId:
  'automatic_intervention_review'`; en legacy conserva la forma de
  `work.delivery.executions`. La batería docente no se exporta como prueba del
  estudiante.

## Herramientas

### Visual Studio Code

Conserva `servicio/recepcion.policy`, `servicio/almacenamiento.policy` y
`servicio/entrega.policy` con cabeceras `Recepción de documentos`,
`Almacenamiento` y `Descarga de documentos`, y los grupos `Validación del
archivo`, `Tamaño`, `Disponibilidad durante el análisis`, `Nombre del archivo
guardado`, `Ubicación de los archivos` y `Acceso a la descarga`. Las
alternativas, valores internos y fragmentos del DSL se conservan. Editar no
requiere diagnóstico sellado; los límites son permiso de escritura e intento no
congelado.

El borrador parte de `draft ?? savedRevision ?? appliedRevision` conservando
política e inventario completos. `Guardar cambios` requiere borrador; `Aplicar
cambios` requiere revisión guardada sin borrador; `Descartar borrador` solo
elimina el borrador. Un solo control `Ver cambios` / `Volver al código` aparece
solo con diferencias reales. Guardar y aplicar emiten un único evento de
bitácora por operación y los errores conservan los textos
`No se pudieron guardar los cambios.` y `No se pudo aplicar el cambio. El
servicio sigue usando {versión}.`.

### Portal TalentoAndino

Conserva `Postulaciones`, `Archivos`, `Registros`, `Pruebas del portal` y
`Servicio`.

- `Postulaciones` usa `Hoja de vida` y `Fotografía`, muestra formato y tamaño,
  envía archivos del catálogo inerte y registra la operación automáticamente.
  No abre el selector del equipo anfitrión.
- `Archivos` usa `Ver detalles`, `Clasificar`, `Preparar aislamiento`,
  `Preparar traslado`, `Quitar del borrador`, `Aislamiento preparado`, `Traslado
  preparado`, `Aislado` y `Trasladado`. El detalle agrupa procedencia,
  propietario, metadatos y clasificación; un archivo aislado conserva sus
  metadatos. El borrador parte de la revisión pendiente guardada o de la
  aplicada con política e inventario completos; el estado efectivo y las
  operaciones usan la revisión aplicada.
- `Pruebas del portal` mantiene recepción, descarga e inspección y la secuencia
  de comprobación durante el análisis; cada ejecución se guarda con su
  revisión, origen y resultado sin formulario de expectativa, selección para
  entrega, omisiones ni interpretación obligatoria.
- `Servicio` muestra `Reglas e inventario en uso: {versión}.`, permite aplicar
  la revisión guardada con `Aplicar cambios` (deshabilitado con borrador
  pendiente) y descartar el borrador. Aplicar desde aquí ejecuta el mismo
  comando de dominio que Visual Studio Code.

### Correo y notificaciones

El aviso conserva remitente, ID, fecha, adjuntos y referencias, con asunto
`Páginas y archivos que no reconocemos en el portal`, vista previa y párrafos
literales. Las notificaciones se reducen al aviso inicial `Nuevo mensaje de
Reclutamiento` / `Hay un aviso sobre archivos inesperados. Puedes leerlo en
Correo, en el PC de TalentoAndino.` y a la confirmación `Aviso consultado` /
`Veo que ya consultaste el aviso. Puedes seguir investigando los otros
elementos, ayudanos a resolver este incidente.` por intento. Se conservan
prefijos/IDs históricos para que el hook compartido resuelva avisos antiguos.

## Pruebas y validaciones ejecutadas

| Comprobación | Resultado |
| --- | --- |
| `pnpm --filter @cybersim/exercises exec vitest run tests/talentoandino.test.ts tests/talentoandino-case.test.ts` | 2 archivos, 36 pruebas aprobadas |
| `pnpm --filter @cybersim/frontend exec vitest --run tests/talentoAndino.test.ts tests/components/talento-andino-partida.component.test.tsx tests/components/talento-andino-editor.component.test.tsx tests/components/talento-andino-portal.component.test.tsx` | 4 archivos, 29 pruebas aprobadas |
| `pnpm --filter @cybersim/backend exec vitest --run --config vitest.integration.config.ts tests/integration/evidence/talentoandino-evidence.integration.test.ts` | 8 pruebas aprobadas, incluidas cierre directo, evidencia y rechazo de alteraciones |
| `pnpm test:unit`, `pnpm test:components`, `pnpm test:infra`, `pnpm test:integration:safety` | Aprobados en la validación final del repositorio |
| `node infra/integration/run.mjs` | `passed` en 27 830 ms (presupuesto 180 s; objetivo 120 s); backend 61 pruebas y frontend 10 pruebas |
| `pnpm lint`, `pnpm typecheck`, `pnpm build` | Aprobados |

El catálogo compartido, la navegación, el controlador de evidencias y el ledger
quedaron integrados por el orquestador; `exerciseCatalog.test.ts` y el resto de
pruebas compartidas aprueban con las fases y textos nuevos.

## Límites reales

- El analizador representa solo el catálogo inerte del caso; no inspecciona
  PDF/JPEG reales ni promete detección universal.
- La valoración del razonamiento y del informe sigue siendo docente. El
  simulador no emite una calificación de competencia profesional.
- La integración backend/ledger y la actualización de pruebas compartidas
  quedan pendientes en la tarea común del orquestador.
