# Registro de actuaciones y anotaciones

Este documento describe el registro de actividad del estudiante, sus anotaciones,
el cierre de la entrega y la exportación JSON autorizada al docente.

## Principio

El sistema reconstruye **actuaciones observables** y **declaraciones guardadas**.
No observa todo el pensamiento del estudiante ni el momento exacto en que
comprendió algo. Abrir un recurso no acredita lectura o comprensión; una nota
expresa lo escrito al guardarla; un tiempo registrado no mide razonamiento.

El registro es deliberadamente distinto de:

- el **ledger evaluativo** (`intento_evidencia`, `AttemptRecord`);
- los **mensajes del escenario** (`useECSLogs`);
- los **borradores** de edición.

## Separación de responsabilidades

| Concepto | Entidad | Autoridad |
| --- | --- | --- |
| Registro de actividad | `registro_intento`, `registro_evento` | Servidor |
| Sesiones de uso | `registro_sesion_uso` | Servidor |
| Notas y revisiones | `registro_nota`, `registro_nota_revision` | Servidor |
| Borradores de recuperación | `registro_borrador` | Cliente + servidor |
| Diagnóstico y ampliaciones | `registro_diagnostico` | Servidor |
| Entrega congelada | `registro_entrega` | Servidor |
| Recibos idempotentes | `registro_operacion` | Servidor |
| Auditoría de exportación | `registro_exportacion` | Servidor |

`intento_evidencia` sigue siendo el ledger del caso investigado. La relación se
guarda en `registro_intento.id_intento_ledger` (único) y se confirma contra el
seudónimo del actor y el `caseId`; nunca se asocia por nombre, fecha o posición.

## Identidad y curso

Cada `registro_intento` contiene:

- `id` UUID confirmado por servidor;
- estudiante autenticado (nunca elegido por el cliente);
- escenario y revisión exacta (validada contra `revision_escenario`);
- `caseId` y ledger, si corresponde;
- curso validado por matrícula, o `null` en práctica personal;
- `id_progreso` solo si pertenece al estudiante y al escenario;
- modalidad `evaluation` o `practice`, separada del estado;
- estado y fechas de ciclo de vida;
- versiones de contrato, almacenamiento, aplicación e instrumentación;
- `previous_attempt_id` al iniciar otro intento.

La creación es idempotente por `(id_estudiante, creation_key)`. Un timeout y su
reintento devuelven el mismo intento. Si el estudiante tiene varios cursos y no
se indica ninguno, el servidor responde `COURSE_SELECTION_REQUIRED` con la lista
antes de crear. Una evaluación exige curso; una práctica personal no se comparte
con docentes.

Un `401`, `403` o `5xx` al consultar un intento **no autoriza** a borrar la
referencia local ni a crear otro. Solo un `404` confirmado permite descartarla.

## Catálogo de eventos

El catálogo es cerrado y versionado (`ACTIVITY_EVENT_CATALOG`). Cada tipo declara
campos obligatorios y permitidos; un campo extra invalida el evento. Los eventos
derivados por el servidor (`note.*`, `diagnosis.*`, `session.*`, `delivery.*`)
no pueden enviarse desde el cliente.

| Grupo | Tipos |
| --- | --- |
| Ciclo | `attempt.started`, `session.started`, `session.resumed`, `session.paused`, `session.ended`, `attempt.abandoned`, `delivery.confirmed`, `technical.incident` |
| Contexto técnico | `tab.visibility.changed`, `window.focus.changed` |
| Escena | `entity.selected`, `resource.selected`, `entity.context-menu.opened`, `entity.action.chosen`, `resource.denied` |
| Herramientas | `tool.opened`, `tool.closed`, `tool.activated`, `tool.load.failed` |
| Materiales | `material.open.requested`, `material.shown`, `material.show.failed`, `material.changed` |
| Actuación técnica | `action.requested`, `action.result`, `change.applied`, `test.executed`, `aid.shown`, `feedback.shown` |
| Notas y diagnóstico | `note.saved`, `note.revised`, `note.archived`, `note.restored`, `diagnosis.sealed`, `diagnosis.amended`, `explanation.recorded` |

Reglas aplicadas:

- solicitud de apertura y contenido mostrado son eventos distintos;
- `material.shown` significa que el contenido terminó de cargar y se presentó;
- reabrir un recurso produce otra visita; un rerender no (guardas por
  `resourceId + revision` en la instrumentación);
- un clic sobre un mesh no duplica la selección (`stopPropagation` en `Model3D`);
- `action.requested` y `action.result` comparten `correlationId`;
- los resultados de prueba distinguen `source: student` y `origin:
  client-observation`; una batería docente no se puede declarar desde el cliente;
- no se registran coordenadas, cámara, scroll, teclas, portapapeles ni
  navegación ajena a CyberSim.

## Referencias de recursos

`ActivityResourceRef` contiene `resourceId`, `resourceKind`,
`scenarioRevisionId`, `parentResourceId`, `artifactVersion`, `label` y `locator`.
Los identificadores provienen de manifiestos y dominio; nunca de índices de array
ni de ids generados en cada render.

Ejemplos de AndinaPay:

- correo: `andinapay:mail:<mailId>`;
- adjunto: `andinapay:mail-attachment:<mailId>:<reference>`;
- archivo y revisión: `andinapay:file:app/config.py` con
  `artifactVersion = AP-H3`, padre `andinapay:repository:AP-H3`;
- revisión: `andinapay:repository:AP-H1`;
- prueba: `andinapay:test:<record>/<key>/v1:<key>`.

BibliotecaViva usa un prefijo propio para no registrar sus elementos como recursos
de AndinaPay:

- correo: `bibliotecaviva:mail:<mailId>`;
- archivo: `bibliotecaviva:file:src/historial.py` con
  `artifactVersion = R1`, padre `bibliotecaviva:project:BIBLIOTECAVIVA`;
- bloque de consulta: `bibliotecaviva:file:src/historial.py:block:buscar_prestamos`;
- revisión: `bibliotecaviva:revision:R1`;
- búsqueda: `bibliotecaviva:search:BV-018`;
- aplicación: `bibliotecaviva:tool:portal`.

Elementos de escritorio y redes usan las mismas referencias desde cualquier
vista, de modo que una nota abierta en la escena 3D continúa en Redes o en el
escritorio:

- icono de aplicación: `desktop:tool:<toolId>` (`resourceKind = tool`);
- estación de trabajo: `scene:device:<entidadId>`;
- router, servidor, switch, VPN, zona o Internet: `scene:entity:<entidadId>`.

Los fragmentos conservan archivo, revisión y líneas. Si el archivo cambia, una
nota anterior sigue apuntando a su versión original. El servidor valida las
referencias contra la revisión del escenario declarada al crear el intento.

## Modelo temporal

Cada evento aceptado guarda:

- `eventId` estable en reintentos;
- `attemptId`, `sessionId`;
- `clientSequence` (orden de producción dentro de la sesión);
- `type`, `schemaVersion`;
- `resourceRefs`, `correlationId`;
- `occurredAtClient` (UTC ISO 8601);
- `elapsedMonotonicMs` (relativo al inicio de la sesión);
- `receivedAtServer`, `serverSequence` (orden de aceptación);
- `actorRole`, `origin`, `outcome`;
- `phaseId` y contexto disponible;
- `late` cuando llegó después de la entrega o de una sesión sustituida.

`serverSequence` representa recepción, no actuación exacta. La exportación
declara sesiones, eventos tardíos, huecos e incertidumbre de orden; no reconstruye
un orden total cuando los datos solo permiten orden parcial. No se etiqueta el
tiempo de pestaña visible como atención ni el tiempo entre acciones como
pensamiento.

## Persistencia local y sincronización

IndexedDB (`cybersim-activity`) guarda por cuenta e intento:

- cola de eventos;
- operaciones pendientes (notas, diagnóstico, entrega);
- borradores;
- metadatos de recuperación.

Límites: 50 eventos por lote, 512 KiB por petición, 64 KiB por evento, 10 000
caracteres por nota. Los lotes se dividen por tamaño codificado;
un evento sobredimensionado se mueve a cuarentena (`dead`) y se informa, nunca se
trunca en silencio.

Estados de sincronización: `synchronized`, `pending`, `offline`, `blocked`,
`conflict`. Tratamiento HTTP:

| Código | Acción |
| --- | --- |
| 401 | detener envíos, pedir reautenticación, conservar cola |
| 403/404 | no recrear el intento automáticamente |
| 409 | conflicto: releer, conservar contenido |
| 413 | dividir lote o marcar el elemento excesivo |
| 422 | identificar el elemento inválido y continuar con los válidos |
| 429 | respetar el retraso |
| 5xx/red | reintentar con backoff y jitter, mismos IDs |

Si el registro o el expediente de AndinaPay recibe un `401`, el escenario
pausa la sincronización y ofrece **Iniciar sesión**, no **Reintentar** con el
mismo token. Puedes reanudar el mismo intento con la misma cuenta y el mismo
navegador; la cola y los borradores locales no se eliminan al pedir el acceso.

Un evento sobredimensionado o inválido se conserva en cuarentena y se muestra el
error; no bloquea indefinidamente a los siguientes.

Un reenvío con el mismo identificador, intento y contenido se confirma sin
duplicarlo, aunque haya cambiado la sesión escritora o la secuencia del envío.
El registro original no se modifica. Los cambios de contenido y las colisiones
entre intentos siguen rechazándose.

Si IndexedDB falla o se agota la cuota, el proveedor no anuncia persistencia
local, muestra un aviso persistente y bloquea el guardado en evaluación hasta
resolverlo.

## Concurrencia

En un navegador sin configuración local, el servidor permite recuperar el
intento existente del mismo escenario incluso si su modalidad no coincide con
la predeterminada del navegador. Se recuperan solo los datos confirmados. Al
reanudar, una sesión propia caducada renueva su plazo; una sesión local ya
cerrada usa un identificador nuevo, sin desplazar a otro escritor activo.

- Un solo escritor activo por intento mediante una sesión de escritura con
  generación (`fencing`) y vencimiento de 90 s, renovada por heartbeat.
- Otra pestaña recibe `WRITER_CONFLICT` y la interfaz muestra “Este intento está
  abierto en otra sesión” con “Continuar aquí”. La toma de control es explícita
  (`force`) e incrementa la generación.
- Las notas usan `expectedRevision`; un cambio concurrente devuelve `409` y no
  sobrescribe.
- Los eventos observacionales de una sesión sustituida se aceptan como tardíos
  (`late = true`) y no modifican notas, diagnóstico ni entrega.

## Notas, borradores y revisiones

- **Borrador**: texto en edición, autoguardado local con debounce (450 ms) y copia
  remota best-effort (2,5 s). No es una declaración presentada.
- **Nota guardada**: se crea con “Guardar nota”; el servidor confirma el alta,
  la interfaz vacía el texto y muestra “Anotación guardada en el servidor.”.
- **Revisión**: editar una nota existente desde la bitácora y guardar con
  contenido distinto crea una revisión inmutable con texto, recurso, autor, hora,
  revisión anterior y contexto. Guardar sin cambios no crea revisión vacía.
- **Etiqueta**: cada revisión guarda `observation` o `action`; la interfaz usa
  «Observaciones» y «Acciones». Cambiar solo la etiqueta crea una revisión
  cuando el intento es editable. Las notas antiguas sin etiqueta se leen como
  observaciones, sin inventar una clasificación ni crear revisiones al abrirlas.
- Una nota citada por el diagnóstico apunta a la revisión exacta.

El editor permite varias notas por recurso y la nota general; cada nota queda
asociada al recurso desde el que se abrió. No exige clasificar
observación/hipótesis/conclusión. El texto libre es suficiente para guardar.

## Entregables desde notas (AndinaPay y BibliotecaViva)

- «Partida» prepara el diagnóstico, la justificación de intervención, la
  interpretación y el informe eligiendo la revisión actual de una nota principal
  y, cuando corresponde, notas de apoyo. No hay un segundo editor de texto.
- La etiqueta no demuestra ejecución: las acciones técnicas se contrastan con el
  estado del simulador y su registro.
- La presentación envía al expediente una copia recuperable con texto, tipo,
  referencias, `noteId` y número de revisión. El servidor comprueba que esas
  revisiones pertenecen al intento vinculado y que su contenido coincide; una
  selección alterada se rechaza.
- La copia se congela al confirmar el producto. Editar la nota después no cambia
  la entrega presentada; la bitácora permite abrir la versión actual por separado.
- El texto presentado admite hasta 5000 caracteres. Si la selección lo supera, la
  presentación se bloquea con un aviso; nunca se recorta en silencio.
- Guardar una nota, cambiar su etiqueta o acumular notas no completa una fase. El
  avance depende de la presentación confirmada por el servidor.

## Diagnóstico y entrega

- El estudiante guarda notas sobre los elementos seleccionados; la asociación
  entre nota y elemento se conserva automáticamente en cada revisión. No existe
  un paso adicional para «adjuntar», «citar» o «conservar referencias» en los
  casos que usan este flujo. La familiarización requiere consultar el aviso, sin
  una lista separada de fuentes ni un número mínimo de notas. El diagnóstico
  mantiene su selección explícita de notas o la elección de no adjuntar ninguna.
- Los campos históricos `evidence`, `diagnosisEvidence` y los archivos ya
  conservados siguen siendo legibles/exportables para no perder intentos previos;
  no son requisitos del nuevo flujo. Las nuevas notas y entregas conservan sus
  elementos asociados en `resourceRefs`, sin pedir al estudiante que los gestione.
- En AndinaPay y BibliotecaViva, el diagnóstico se prepara con una lista única de
  casillas de Observaciones, sin distinción entre nota principal y apoyos. Se
  selecciona al menos una nota, salvo que el estudiante marque explícitamente
  «No usar ninguna nota en este diagnóstico». Esta opción vacía y deshabilita la
  selección. BibliotecaViva ofrece además declarar «No lo sé», que se conserva
  como diagnóstico presentado sin notas y sin certificar su corrección.
- El comentario adicional es opcional en ambos modos y se conserva separado de
  las copias de notas (`notes`, `additionalText`, `omitNotes`). El texto compuesto
  completo respeta el límite del expediente, sin truncamiento. Las entregas
  anteriores con `principal` y `supporting` mantienen su compatibilidad.
- La elección explícita sin notas puede presentarse sin comentario. Se registra
  `withoutNotes` en el diagnóstico del ledger; texto vacío presentado es distinto
  de diagnóstico pendiente (`null`). Esto permite continuar, sin acreditar la
  calidad ni la suficiencia de la explicación. La copia consultable y exportable
  conserva esta elección y las revisiones exactas, cuando se seleccionaron notas.
- El diagnóstico inicial se sella una sola vez. Antes de presentarlo se muestra
  una revisión y se advierte que la versión quedará conservada.
- Si el intento está vinculado al ledger, el servidor exige que el ledger tenga
  un diagnóstico sellado (`LEDGER_DIAGNOSIS_REQUIRED`).
- Las ampliaciones y explicaciones posteriores se guardan como registros nuevos;
  nunca reemplazan el diagnóstico inicial.
- La entrega requiere que el ledger esté entregado (`LEDGER_NOT_DELIVERED`).
- Al confirmar se crea un snapshot inmutable con notas y revisiones incluidas,
  diagnóstico, eventos, recursos, sesiones, acciones técnicas y límites. El
  recibo contiene `deliveryId`, `attemptId`, `deliveredAtServer`,
  `snapshotVersion`, `contentHash` y corte.
- Después de entregar, la copia es de solo lectura. Los eventos tardíos se
  separan como `lateSupplement` y no reescriben el pasado.
- Un timeout no duplica la entrega: la operación es idempotente por
  `operationId` y la entrega es única por intento.

## Avisos de orientación de los casos

AndinaPay y BibliotecaViva muestran una conversación de orientación y hechos
observados en el panel derecho, sin etiquetas de estado ni contadores. Se deriva
del expediente persistido y de sus recibos, se guarda por intento y nunca depende
del botón «Siguiente». La separación entre pruebas del estudiante y batería del
verificador se mantiene. Ver
[avisos de orientación de los casos](avisos-orientacion-casos.md).

## Sincronización con el servidor

El servidor es la fuente de verdad del expediente y del registro de actividad.
La copia local es una proyección de solo lectura más una cola durable de
operaciones pendientes; nunca compite con el servidor.

- Al entrar, si el servidor tiene una revisión del expediente, esa revisión se
  adopta. Una copia local antigua no produce un conflicto visible: se reemplaza
  por la del servidor.
- Las ediciones locales que todavía no se confirmaron se conservan en una cola
  durable (`outbox`) con un `operationId` idempotente. La cola se drena en orden
  FIFO; un reintento nunca duplica un producto.
- Si la revisión base de una operación quedó atrás, el cliente la reancla a la
  última revisión del servidor y la reenvía con un `operationId` nuevo. La
  reconciliación es automática y no requiere una decisión del estudiante.
- Si el servidor ya aplicó la operación (su `operationId` aparece en los
  recibos), el cliente adopta el resultado sin reenviarla.
- El servidor sigue imponiendo las reglas del dominio: el diagnóstico inicial no
  se reemplaza y la entrega técnica congelada no se reescribe. Una presentación
  obsoleta que el servidor rechaza hace que el cliente adopte esa verdad.
- Las revisiones de notas son apéndices: ante una versión más reciente, el
  cliente agrega una revisión nueva sobre la última del servidor. El texto no se
  descarta y no se muestra un diálogo de conflicto.
- Los borradores de anotación usan el último valor escrito. Al abrir la nota se
  presenta la copia más reciente disponible, sin preguntar cuál usar.
- Los eventos del registro son apéndices con secuencia por sesión. Un conflicto
  de secuencia se renumera y se reintenta; un evento inválido se mueve a
  cuarentena y no bloquea el resto de la cola.
- La interfaz solo informa un estado no bloqueante: sin conexión o error con
  reintento automático. El guardado normal y la reconciliación son silenciosos.

El registro de las 32 situaciones evaluadas y su estado vive en
[`odd/tasks/server-authoritative-sync.md`](../../odd/tasks/server-authoritative-sync.md).

## Contrato JSON

Nombre: `cybersim-registro-{scenarioSlug}-{attemptId}-{exportTimestampUTC}.json`.

Secciones: `export`, `context`, `coverage`, `resources`, `sessions`, `events`,
`notes`, `diagnosis`, `technicalActions`, `delivery`, `lateSupplement`,
`interpretation`.

`export.exportKind` es `in-progress` o `delivered`. El hash es
`sha256-stable-json`; identifica contenido, no autoría ni inalterabilidad
absoluta. Un intento activo se etiqueta como parcial y declara su corte. La
exportación se genera en backend desde datos persistidos, con transacción de
lectura repetible para el intento activo y snapshot para el entregado. Se
registra la solicitud autorizada en `registro_exportacion`.

No se exportan contraseñas, tokens reales, cookies, datos de otros estudiantes,
borradores no guardados, claves de servicios reales, prompts internos, soluciones
ocultas ni materiales docentes restringidos. Las claves sintéticas del ejercicio
sí pueden aparecer cuando el caso lo requiere.

## Acceso docente

- El docente debe ser el profesor actual del curso asociado al intento.
- La asociación al curso se validó al crear; que el estudiante salga después no
  borra el registro histórico.
- Otro docente con el mismo estudiante en otro curso no obtiene el intento.
- Las prácticas personales quedan fuera.
- El docente solo lista metadatos mínimos y descarga el JSON; no escribe ni se
  hace pasar por el estudiante.

## Cobertura de instrumentación

Cubierto: escena 3D (selección, menú contextual de configuración, anotación
mediante el modo global, entrada a zona), cambio de pantalla, entrada y salida
del escritorio, iconos y ventanas del escritorio, topología de redes (nodos y
zonas), controles semánticos del escritorio, correo de AndinaPay, VS Code
simulado, repositorio y diffs, banco criptográfico y resultados de prueba,
bitácora.

La anotación usa un único modo global, fuera de la simulación: el botón cuadrado
bajo el panel de registros activa el modo, resalta los elementos anotables y abre
la nota al hacer clic en uno de ellos. Escape lo desactiva. Los controles
internos de una superficie anotable (botones, enlaces, campos) conservan su
función y no se interceptan.

No cubierto a propósito: movimiento de cámara, scroll y coordenadas, teclado y
portapapeles, búsquedas antes de su envío explícito, páginas fuera de CyberSim.
La ausencia de eventos de una superficie no demuestra que el estudiante no la
visitó; solo indica que no está instrumentada.

## Integración del registro paralelo (scenario-action-diagnostics)

El worktree `codex-scenario-action-diagnostics-20261127` implementó por separado
un registro de actividad con su propio contrato, backend `/activity`, proveedor
React y panel de bitácora. Para no duplicar la captura ni la interfaz, ese
trabajo se integró como puntos de captura adicionales dentro de este registro
único:

- `interface.screen.entered` — una vez por intento y ruta navegada.
- `interface.zone.entered` — al entrar en una zona 3D, con `zoneId` y nombre.
- `interface.desktop.entered` / `interface.desktop.left` — al entrar y salir del
  modo escritorio sobre el monitor.
- `interface.control.activated` — clic en controles semánticos (`button`,
  `a[href]`, `role=button|tab|menuitem|option|treeitem`, `summary`, `select`,
  checkboxes y radios), con `controlId` estable y etiqueta visible.

Quedan fuera del alcance de esa captura los controles dentro de la propia interfaz
del registro (`data-activity-ignore`), y el adaptador `data-activity-id` /
`data-activity-scope` permite fijar referencias estables en controles nuevos.

## Migración

Migración aditiva `20261127120000_activity_registry`:

- crea las tablas `registro_*`;
- añade relaciones inversas en `estudiante`, `curso`, `progreso`,
  `revision_escenario` y `profesor`;
- no modifica datos existentes ni la tabla `intento_evidencia`.

Aplicar con `pnpm --filter @cybersim/backend run migrate:deploy` (o
`prisma migrate dev` en desarrollo).

## Cómo añadir instrumentación a otro recurso

1. Define un `resourceId` estable desde el manifiesto o dominio; incluye
   `artifactVersion` si el recurso tiene revisiones.
2. Añade la superficie a `INSTRUMENTATION_COVERAGE` (o justifica por qué queda
   fuera).
3. Emite eventos del catálogo cerrado con `record(type, [ref], payload)`, usando
   `correlationId` para comando/resultado.
4. Registra la solicitud de apertura y, sólo cuando el contenido terminó de
   cargar, el evento `material.shown`.
5. Evita duplicados en rerenders con una guarda por `resourceId + revision`.
6. Marca el contenido como anotable con `useAnnotationTarget` (o
   `data-annotation-target` en listas) usando el mismo `resourceRef`. No añadas
   botones de anotación dentro de la simulación.
7. Añade la prueba del flujo y verifica que el JSON exportado conserva la
   revisión exacta.

## Limitaciones conocidas

- No se reconstruyen clics ni notas que nunca se registraron.
- Una caída abrupta puede perder el último evento local.
- Los intentos históricos sin trazas no aparecen como si tuvieran registro.
- La vinculación tardía al ledger es explícita; si falla, el registro sigue
  válido y se reintenta.
- La verificación E2E completa depende de la base de datos y del backend de
  pruebas del repositorio.
