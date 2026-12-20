# TalentoAndino — alcance implementado

> **Evidencia local de esta iteración.** Este documento describe el rediseño
> del backend simulado de TalentoAndino: opciones de recepción con una única
> decisión editable en `servicio/documentos.py`, almacenamiento privado y
> descarga autorizada fijos. Conserva el patrón AndinaPay
> (revisión automática por condiciones, entrega única con informe, edición
> directa y compatibilidad histórica). No constituye validación con estudiantes
> ni calificación de competencia.

**Estado:** implementado localmente en dominio, tienda e interfaz, con Portal
TalentoAndino, Administración TalentoAndino, Mis archivos y Despliegue separados
dentro del PC simulado, y validación local de pruebas, build e integración. La
integración backend/ledger acepta el flujo nuevo y conserva la lectura de los
expedientes anteriores. La especificación de diseño permanece en
[`cwe-434-talentoandino.md`](./cwe-434-talentoandino.md).

## Identidad y textos

- Catálogo: id `103`, slug `talentoandino-cargas-seguras`, caso
  `cwe-434-talentoandino`, forma `A`, línea corta `Archivos inesperados en el
  portal`.
- Título visible: `TalentoAndino: archivos inesperados`.
- La introducción presenta a TalentoAndino como una bolsa de empleo en línea
  y explica cómo se envían y revisan las postulaciones. A continuación aparece
  el incidente: `Reclutamiento encontró archivos que requieren revisión y dejó
  los nuevos envíos en espera. Investiga qué ocurrió, trata los archivos
  sospechosos y restablece la recepción de documentos válidos.`
- Recursos del caso: `En el PC de TalentoAndino puedes leer el aviso en Correo,
  ver lo que usa un postulante en Portal TalentoAndino, consultar archivos y
  registros en Administración TalentoAndino, revisar la recepción de documentos
  en Visual Studio Code y controlar el servicio en Despliegue.`
- Correo de Reclutamiento: asunto `Documentos de postulación que requieren
  revisión`, vista previa `Encontramos documentos de postulación cuyo contenido
  no coincide con el formato anunciado.` y párrafo literal `Encontramos
  documentos de postulación cuyo contenido no coincide con el formato
  anunciado. Por ahora, los nuevos envíos quedan pendientes de revisión.
  Necesitamos entender cómo llegaron esos archivos y volver a procesar las
  postulaciones válidas con seguridad.`
- La historia separa la observación histórica de lo almacenado de cualquier
  ejecución o efecto posterior: los antecedentes describen contenido observado
  que no correspondía al tipo declarado y no afirman ejecución. Los archivos de
  prueba son inertes.

Los textos literales del caso se concentran en
[`talentoandino/phases.ts`](../../../apps/frontend/src/visual/features/talentoandino/state/phases.ts),
[`TalentoAndinoPartida.tsx`](../../../apps/frontend/src/visual/features/talentoandino/components/TalentoAndinoPartida.tsx),
[`mailbox.ts`](../../../apps/frontend/src/visual/features/talentoandino/data/mailbox.ts),
[`TalentoAndinoPortalWindow.tsx`](../../../apps/frontend/src/visual/features/talentoandino/components/TalentoAndinoPortalWindow.tsx),
[`TalentoAndinoAdministracionWindow.tsx`](../../../apps/frontend/src/visual/features/talentoandino/components/TalentoAndinoAdministracionWindow.tsx),
[`TalentoAndinoDespliegueWindow.tsx`](../../../apps/frontend/src/visual/features/talentoandino/components/TalentoAndinoDespliegueWindow.tsx),
[`TalentoAndinoVsCodeWindow.tsx`](../../../apps/frontend/src/visual/features/talentoandino/components/TalentoAndinoVsCodeWindow.tsx)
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
| Comprobación | Pulsa Comprobar intervención para revisar el estado actual. | Sin comprobar / Comprobación desactualizada / `{n} de 5 condiciones cumplen` / Comprobación incompleta |
| Entrega | Explica qué ocurrió, qué cambiaste, qué pudiste comprobar y qué quedó pendiente. | Trabajo abierto / Confirmación pendiente / Entrega recibida |

1. **Encargo.** Lee el aviso directamente en Correo, sin botón de acceso en
   Partida. Los recursos se explican una sola vez bajo «Recursos del caso».
2. **Investigación.** Escribe directamente en el editor `Diagnóstico` con notas
   opcionales de Observaciones. No existe confirmación de diagnóstico, «No lo
   sé» como desbloqueo ni requisito previo para las demás herramientas.
3. **Intervención.** Escribe directamente en `Decisión de intervención` con
   notas opcionales de Acciones y el pie `Puedes revisar la recepción en Visual
   Studio Code, gestionar los archivos en Administración TalentoAndino y
   controlar el servicio en Despliegue.`.
4. **Comprobación.** El botón `Comprobar intervención` ejecuta la revisión
   automática sobre la revisión aplicada, el cambio guardado pendiente y el
   tratamiento efectivo de documentos. El resultado conserva las cinco
   condiciones, su estado `Cumple` / `No cumple` / `Sin comprobar` y el resumen;
   la condición de cambios guardados se presenta como `El portal usa los cambios
   guardados.` aunque proceda de un expediente anterior. Si el servicio cambió
   después de la última comprobación se muestra `El servicio cambió después de
   la última comprobación. Vuelve a comprobar la intervención.`. No se muestran
   rótulos de versión del servicio.
5. **Entrega.** El editor `Informe final` admite notas opcionales, muestra
   `Se guardarán tu diagnóstico, tu decisión, los cambios aplicados, tus
   comprobaciones y el informe. Después de entregar, el trabajo será de solo
   lectura.` y, si quedaron cambios guardados sin usar por el servicio, una sola
   frase: `Hay cambios guardados que el servicio todavía no usa; la entrega
   conservará los cambios aplicados.`. `Entregar` cierra una sola vez;
   `Enviando entrega…`, `Tu informe está guardado. Falta confirmar la
   recepción.`, `Reintentar confirmación` y `Entrega recibida.` reflejan el
   recibo del servidor. Un envío fallido conserva el trabajo con `No se pudo
   enviar la entrega. Tu trabajo se conserva.`.

Los estados de sesión conservan los textos `Este intento está en solo
lectura.`, `Sin conexión. Tu trabajo se conserva en este equipo.`,
`No se pudo guardar tu trabajo en este equipo.` y `No se pudo sincronizar tu
trabajo. Revisa la conexión y vuelve a intentarlo.`.

## Condiciones visibles y batería docente

La evaluación se implementa en
[`packages/exercises/src/talentoandino/model.ts`](../../../packages/exercises/src/talentoandino/model.ts)
con `applyTalentoAndino` sobre copias aisladas de la revisión aplicada. Para la
revisión nueva usa `mode: 'reception'` y `reception` como
`'declared_only' | 'content_validation' | 'pending_review' | 'extension_check'`.
La opción inicial `declared_only` conserva el comportamiento vulnerable que
guarda según el formato declarado; `content_validation` es la corrección y
`pending_review` y `extension_check` son distractores. Lee el tratamiento
efectivo de archivos (`documentState`) ya registrado; nunca aplica medidas por su
cuenta. La rama histórica con `policy` e `inventory` se conserva para intentos
anteriores.

1. `El portal usa las reglas y los cambios de archivos guardados` — compara la
   decisión de recepción de la revisión aplicada con la revisión guardada
   pendiente. `El portal usa la revisión guardada.` / `Hay reglas o cambios de
   archivos guardados que el portal todavía no usa.`
2. `Las postulaciones válidas conservan sus documentos` — con validación de
   contenido comprueba T01, T02, T09, T12 y T13 (admisión, límites, relación,
   marcador, propietario y reclutador asignado) y que dos cargas T01 conserven
   claves privadas distintas. Los límites se derivan de `TA_LIMITS` (5 MiB para
   hoja de vida y 2 MiB para fotografía). `Los documentos válidos se guardaron y
   se recuperaron correctamente.` / `Algún documento válido se perdió, se
   reemplazó o no pudo recuperarse.`
3. `El servicio rechaza archivos que no cumplen las reglas` — exige rechazo por
   formato declarado en T03/T10, por tamaño en T06/T07, por contenido en
   T04/T05 y pendiente por análisis no concluyente en T11. Un fallo del
   analizador se registra como incidencia neutral, no como rechazo. `El
   servicio rechazó los archivos fuera de las reglas.` / `El servicio admitió un
   archivo fuera de las reglas o no aplicó el límite correspondiente.`
4. `Los documentos solo se entregan cuando corresponde` — exige validación de
   contenido activa, acceso autorizado de propietario y reclutador para cargas
   nuevas aprobadas, estado privado y denegación de visitante, otra cuenta y
   cualquier origen directo alternativo. Un pendiente o rechazado no se
   entrega. Un bloqueo total de descargas no satisface la función legítima.
   `Los documentos quedaron disponibles solo en las condiciones permitidas.` /
   `Algún documento pudo obtenerse antes de tiempo o por un acceso no
   autorizado.`
5. `Los archivos anteriores reciben el tratamiento adecuado` — exige LG01
   privado desde el inicio, recuperable por propietario y reclutador por el
   handler, sin origen público directo, y LG02/LG03 aislados o eliminados de
   forma distinguible, sin descarga ordinaria y conservando metadatos y
   procedencia. No se exige ni se ofrece traslado de almacenamiento. Aislamiento
   y eliminación se registran como acciones distintas con efectos y códigos
   propios (`document:isolate`, `QUARANTINED` frente a `document:delete`,
   `DELETED`). `Se conservó el documento legítimo y se aislaron los archivos
   sospechosos.` / `Quedaron archivos anteriores sin tratar o se perdió el
   acceso a un documento válido.`

La revisión automática guarda una instantánea `documentState` junto a las
condiciones. `isTaReviewCurrent` la compara con el estado efectivo, por lo que
aislar o eliminar un documento invalida una comprobación anterior. Las
revisiones históricas sin esa instantánea se siguen leyendo y validando con el
estado vacío y su inventario original.

Un fallo de infraestructura produce `Sin comprobar` con el resumen `No se pudo
comprobar esta condición por un fallo del simulador.` y una incidencia con
procedencia (`client` o `server`) y condición. En el flujo de recepción la
opción inicial `declared_only` admite el archivo tras comprobar solo tamaño y
formato declarado; `pending_review` deja los envíos pendientes y `extension_check`
solo rechaza la extensión `.php`, ambos como distractores, y solo
`content_validation` analiza el contenido antes de admitir. La batería docente
(`verifyTalentoAndino`) conserva nueve comprobaciones (`TA-B1`, `TA-B2`,
`TA-Q1`–`TA-Q6`, `TA-C1`) con la semántica de recepción: rechazo por tipo,
límite o contenido, pendiente por análisis no concluyente, claves privadas
distintas, tratamiento de LG02/LG03 y bloqueo de descarga antes de admitir. La
batería histórica de `policy`/`inventario` permanece intacta para intentos
anteriores.

## Versiones y compatibilidad

- Flujo nuevo: `talentoandino-flow-3` (`TA_FLOW_VERSION`). Se conserva
  `talentoandino-flow-2` (`TA_LEGACY_FLOW_VERSION`) para intentos históricos.
- Revisión visible: `talentoandino-review-1` (`TA_REVIEW_VERSION`).
- Datos/fixtures: `talentoandino-fixtures-1`; verificador docente existente:
  `talentoandino-verifier-2`; batería docente `talentoandino-server-bqc-1`. El
  formato se discrimina por la revisión (`reception` frente a `policy`),
  manteniendo sin cambios `TA_FIXTURES_VERSION` y `TA_VERIFIER_VERSION`.
- `TA_VERSIONS` enviado al contrato incluye `flow` y no `review`;
  `TA_CASE_VERSIONS` expone ambos identificadores para consumidores internos.
- `TaRevision` admite `reception` en el flujo nuevo o `policy`/`inventory` en
  el histórico; `TA_INITIAL_REVISION` inicia en `declared_only` y
  `TA_LEGACY_INITIAL_REVISION` conserva la revisión histórica inicial.
  `taDomainState` y `talentoAndinoStateForRevision` eligen el motor según el
  formato.
- `TalentoAndinoCaseState` añade `serviceStatus` (`running`/`stopped`),
  `documentState` (`isolated`, `deleted`, `migrated`) y `documentEvents`. Los
  expedientes antiguos que carecen de esos campos se normalizan con valores
  iniciales sin migración destructiva. En recepción `migrated` permanece vacío;
  el almacenamiento privado es una garantía fija.
- La tienda acepta `select_reception` y guarda revisiones solo con `reception`.
  Los comandos históricos `select_policy` y `toggle_inventory` rechazan la
  edición en un expediente de recepción; `migrate_stored_documents` es no-op en
  el flujo nuevo. Las revisiones se guardan como borrador pendiente y el
  servicio las carga al iniciar o reiniciar desde Despliegue.
- `state.reviews` conserva `TaReview` y añade la instantánea opcional
  `documentState` en las revisiones nuevas. `work.closure` conserva
  `TaFinalClosure` con informe, diagnóstico, decisión, revisión aplicada,
  entregables, ejecuciones, revisiones automáticas, verificación docente,
  momento y versiones `{flow, review, fixtures, verifier}`.
- `prepareTalentoAndinoSnapshot` acepta el cierre directo con formato de
  recepción y `talentoandino-flow-3`, y mantiene la lectura y el cierre de
  expedientes históricos `policy`/`inventario` con `talentoandino-flow-2`. El
  ledger reconoce ambos flujos para el cierre directo.
- `talentoAndinoStudentTests(snapshot)` exporta en flujo nuevo las operaciones
  guardadas y las revisiones automáticas con `instrumentId:
  'automatic_intervention_review'`; en legacy conserva la forma de
  `work.delivery.executions`. La batería docente no se exporta como prueba del
  estudiante.
- Las referencias guardadas con rutas anteriores (`requisitos/*.md` y
  `servicio/*.policy`) conservan su `resourceId` histórico y resuelven su
  ubicación lógica actual mediante `taResolveEditorTarget`: las políticas de
  recepción, almacenamiento y entrega apuntan a los bloques de
  `servicio/documentos.py`. Los registros históricos se muestran con
  `TA_HISTORICAL_LOGS_LEGACY` al consultar un intento con formato anterior.

## Herramientas

### Mapa de aplicaciones del PC

| Aplicación visible | Id de ventana | Propósito | Vistas |
| --- | --- | --- | --- |
| Correo | `talentoandinoCorreo` | Aviso inicial de Reclutamiento y adjunto. | Bandeja de correo. |
| Mis archivos | `archivos` | Explorador del PC de TalentoAndino con los documentos virtuales de postulación. | `Documentos`. |
| Portal TalentoAndino | `talentoandinoPortal` | Página pública de postulación a una vacante ficticia. | Formulario de postulación. |
| Administración TalentoAndino | `talentoandinoAdministracion` | Documentos y operaciones internas. | `Archivos`, `Registros`. |
| Visual Studio Code | `talentoandinoVsCode` | Documentación y código del servicio; edición acotada de recepción. | Editor y comparación de la decisión de recepción. |
| Despliegue | `talentoandinoDespliegue` | Control del servicio web. | Servicio. |

El escritorio presenta seis accesos en ese orden: Correo, Mis archivos, Portal
TalentoAndino, Administración TalentoAndino, Visual Studio Code y Despliegue.
«Mis archivos» reutiliza la ventana `archivos`, `FileExplorerIcon`,
`ModalExploradorArchivos` y sus estilos; el Tutorial conserva su acceso
«Archivos», su ventana «Explorador de archivos» y su lista de activos del
dispositivo. En TalentoAndino el explorador muestra los documentos virtuales en
`Documentos`. Cada ventana se abre, cierra, minimiza y recupera por separado
mediante la barra de tareas y `VentanaOS`; activar una ventana ya abierta la
enfoca sin duplicarla. Administración abre en `Archivos` y conserva su pestaña
al alternar ventanas dentro de la misma sesión.

`windowRequests.ts` tipa `TaPortalView = 'applications'` y
`TaAdministracionView = 'files' | 'records'`. Las solicitudes heredadas se
normalizan: `service` abre `talentoandinoDespliegue` y `checks` abre
`talentoandinoAdministracion` en `records`; las vistas `files`/`records` se
conservan y `applications` abre el portal. Las solicitudes de TalentoAndino solo
se atienden en el PC de TalentoAndino.

Los otros equipos y servidores de la oficina de TalentoAndino (`Servidor
Talento`, `Datos Talento`, `Respaldo Talento` y `Soporte Talento`) también
aparecen en `Dispositivos` y abren su propia vista de escritorio, con un fondo
morado único por equipo inspirado en el servidor morado del Tutorial. Muestran
accesos de ejemplo estáticos como los del Tutorial (`Este PC`, `Archivos`, `Apps`,
`Configuracion`, `VPN` y `Consola`) para no dejar el escritorio vacío, sin abrir
ventanas ni ejecutar acciones; el PC de TalentoAndino conserva sus seis
aplicaciones. El Tutorial mantiene sus dos escritorios, azul y morado.

La actividad conserva los identificadores de recursos existentes de archivos,
objetos, cargas, registros, pruebas y revisiones. La nueva herramienta usa
`talentoandino:tool:administracion` (`taAdministracionRef`) como referencia
propia de anotación; `exploration.ts` reconoce Administración y Despliegue como
recursos del caso.

### Mis archivos

El explorador reutilizado recibe las entradas de
[`data/pcFiles.ts`](../../../apps/frontend/src/visual/features/talentoandino/data/pcFiles.ts),
fuente única derivada de `TA_FIXTURES` (`T01` → `cv_ana.pdf` 250 KB, `T02` →
`foto.jpg` 125 KB). Cada entrada enlaza su identidad estable con el fixture y
comparte nombre, tamaño y metadatos con la operación de envío. En «Mis
archivos» se ven los documentos virtuales en «Documentos»; en el selector del
portal se ofrecen las entradas del campo que se adjunta. El explorador del
Tutorial sigue recibiendo los activos del dispositivo originales.

### Portal TalentoAndino

El portal público es una única página de postulación:

- Encabezado de marca `TalentoAndino` con el icono vigente de la aplicación y
  título principal `Postula a Asistente de Operaciones`, seguido de `Adjunta tu
  hoja de vida para que el equipo de Reclutamiento pueda revisarla.`. No hay
  navegación de una sola pestaña ni tarjetas simétricas.
- Un único formulario contiene la sección principal `Hoja de vida`
  (`PDF · Hasta 5 MiB`, `Adjuntar hoja de vida` y `Enviar hoja de vida`) y la
  acción secundaria `Añadir fotografía (opcional)`, que expande `Fotografía`
  con `JPG · Hasta 2 MiB`, `Adjuntar fotografía` y `Enviar fotografía`
  independiente. Los límites provienen de `TA_LIMITS`; la hoja de vida puede
  enviarse con la sección de fotografía cerrada.
- `Adjuntar hoja de vida` y `Adjuntar fotografía` abren un diálogo reutilizando
  `ModalExploradorArchivos` en `Documentos`, con título `Seleccionar archivo` y
  acciones `Abrir` y `Cancelar`. Inicialmente el formulario está vacío y no hay
  fila seleccionada; un clic o Enter/Espacio resalta una fila, `Abrir` confirma,
  y `Cancelar`, Escape o cerrar conservan la selección previa y devuelven el
  foco al botón que abrió el selector. Confirmar un adjunto no ejecuta el envío.
- Al confirmar, el campo muestra el nombre, el tamaño y `Cambiar archivo`; el
  archivo largo se ajusta sin desplazar los botones. Solo `Enviar hoja de vida` o
  `Enviar fotografía` ejecutan `run_portal_operation` con `upload_form`,
  `candidato-1` y la revisión aplicada. Un documento válido antes de desplegar
  la validación de contenido queda pendiente y responde `Documento recibido.
  Está en revisión.`; después de desplegar se admite y responde `Hoja de vida
  recibida.` o `Fotografía recibida.`. Los rechazos por tamaño, formato
  declarado o contenido se muestran por separado. Se mantienen los estados de
  solo lectura, doble clic, conservación de selección y sincronización
  pendiente.
- La página no muestra identificadores técnicos, registros, pruebas, catálogo
  de ejemplos, versión en uso, contadores ni controles de Administración.
- Si el servicio está detenido, el portal muestra `El servicio web está
  temporalmente indisponible. Vuelve a intentarlo cuando se inicie.` y bloquea
  adjuntar y enviar; la tienda también rechaza las operaciones de portal
  mientras el servicio esté detenido.
- Las cargas confirmadas siguen apareciendo en Administración TalentoAndino con
  su revisión y resultado técnico; abrir «Mis archivos» o el selector no
  registra cargas.

### Administración TalentoAndino

Encabezado `Administración TalentoAndino` y subtítulo `Documentos y
operaciones internas`, con dos pestañas en orden: `Archivos` y `Registros`.

- **Archivos** (`Consulta los documentos almacenados y revisa su procedencia y
  estado.`): una sola lista compacta bajo `Archivos cargados` con los documentos
  iniciales (`TA_LEGACY`) y las cargas almacenadas durante el intento. La lista
  usa `Todavía no hay archivos cargados.` solo cuando está vacía. Cada fila
  muestra un icono según el contenido representado, el nombre y el menú de tres
  puntos; si el archivo está aislado conserva la indicación `Aislado`. Se
  retiraron de esta pestaña el desplegable `Ver detalles`, la cuenta asociada y
  los campos de identificador, referencia, perfil observado, componente activo,
  procedencia, propietario registrado, revisión, metadatos y el aviso final del
  analizador; esos datos permanecen internamente y en Registros. Una carga
  ordinaria no muestra la etiqueta `Admitido`.
- **Recepciones pendientes:** `taExecutionHasStoredFile` conserva el criterio de
  objeto almacenado y accionable; `taExecutionHasPendingReceipt` reconoce una
  carga explícitamente recibida en `pending_review` o `requires_review` con
  `handle` de recepción, sin tratarla como objeto descargable. Esa fila aparece
  una sola vez en `Archivos cargados` con `En revisión`, usa en el visor
  `Documento en revisión` y `La vista previa estará disponible cuando termine
  la revisión.`, y mantiene deshabilitadas las acciones de archivo porque el
  dominio aún no puede operar sobre ella. Las cargas aceptadas conservan su
  vista previa normal; rechazadas y fallos técnicos no crean filas. La identidad
  es el id de ejecución: dos envíos intencionales del mismo archivo se muestran
  por separado, una transición posterior de la misma ejecución actualiza la
  fila y reconstruir o cambiar de ventana no la duplica.
- **Vista previa:** la pestaña usa dos columnas (aproximadamente 40 % para la
  lista y 60 % para el visor) en ventana ancha y apila el visor debajo de la
  lista en ventana estrecha, sin desplazamiento horizontal. El panel derecho se
  titula `Vista previa`; al entrar sin selección muestra `Selecciona un archivo
  para ver su contenido.`. El nombre de cada fila es un botón accesible con
  `aria-pressed`, seleccionable con clic o teclado. La selección usa el
  identificador interno del documento (`LG01`–`LG03` o el id de ejecución), por
  lo que dos archivos con el mismo nombre se seleccionan por separado.
- **Representaciones del visor:** la elección depende del contenido representado
  y no solo de la extensión. Una hoja de vida válida (`pdf-complete`) muestra
  una página blanca sintética con nombre ficticio, título del perfil y secciones
  breves de `Experiencia` y `Formación`. Una fotografía válida
  (`jpeg-complete`) muestra una representación SVG de foto de postulación. Un
  archivo con contenido representado como script (`pagina.php` y el `foto.jpg`
  del incidente con perfil `script`) muestra el aviso rojo `No se puede
  previsualizar este archivo.` con `El contenido no se puede mostrar como un
  documento o una imagen.` y el recuadro oscuro monoespaciado `Fragmento del
  archivo` con un texto inerte de pocos bytes, desordenado y sin formato
  reconocible (incluye marcas como `endstream`, `endobj` y `32 0 obj`). Los archivos
  incompletos, de tipo desconocido o sin recurso de muestra usan `No hay una
  vista previa disponible para este archivo.` sin aspecto de script. El
  fragmento es texto estático escapado por React; no se carga contenido original
  en iframes ni se interpreta como HTML o código.
- **Consulta y acciones en Archivos:** seleccionar un archivo registra
  `material.shown` con la referencia existente (`taObjectRef` o `taUploadRef`),
  conserva la referencia para anotaciones en la fila y el visor y no repite el
  registro por re-renderizaciones, cambios de tamaño o apertura del menú. Aislar
  el archivo seleccionado conserva su vista previa y muestra `Aislado`; eliminar
  el seleccionado limpia la selección y vuelve al texto inicial; eliminar otro
  archivo conserva la selección; cancelar o fallar una acción conserva la vista
  abierta. Los intentos de solo lectura mantienen la vista previa y deshabilitan
  solo las acciones que modifican archivos.
- Al final de cada fila hay un único botón de tres puntos horizontales con
  nombre accesible `Acciones para {nombre del archivo}`. El menú muestra
  exactamente `Aislar` y `Eliminar`, en ese orden, para documentos iniciales y
  cargados; si el archivo ya está aislado se muestra `Aislado` y `Aislar` queda
  deshabilitado. El menú se abre y recorre con teclado, cierra con Escape y
  devuelve el foco al botón. `Aislar`/`Eliminar` abren el modal de confirmación
  con `Cancelar` y `Aceptar` y los textos literales de aislamiento y
  eliminación; cerrar o cancelar deja el estado intacto. Las actuaciones sobre
  documentos no pasan por el borrador de código ni reinician el servicio.
- **Registros** (`Consulta los eventos del portal y la actividad registrada
  durante este intento.`): una bitácora compacta bajo `Registros` que mezcla
  registros históricos y actividad del intento, ordenada por timestamp real
  descendente con empates estables y eventos sin fecha al final. Cada fila
  presenta `Fecha y hora` formateada con `es-EC`/`America/Guayaquil` (por
  ejemplo `18 dic 2026, 02:54`), `Qué ocurrió` con un título humano y, si
  aporta, una frase breve de detalle, y `Archivo` como texto normal (omitido si
  no hay archivo). Usa fondo común, separadores suaves y textos legibles:
  `Documento recibido`/`En revisión`, `Documento guardado`, `Documento
  rechazado`, `No se pudo procesar el documento`, `Contenido revisado` con
  coincidencia o discrepancia declarada, `Archivo aislado`, `Archivo eliminado`,
  `Cambios guardados` o `Cambios aplicados` según la operación real, y `Evento
  registrado` para operaciones desconocidas. Los eventos de guardado y despliegue
  no muestran `revision.label`, números de versión ni etiquetas de revisión como
  detalle. Los filtros principales son `Archivo` (opciones con nombres de
  archivo, valores internos) y `Tipo de evento` (etiquetas en español);
  `Solicitud` queda como filtro secundario y se retiró el filtro de revisión.
  `Ver detalles` expande un único evento a la vez y muestra el contexto de la
  ejecución y una sección `Datos técnicos` cerrada por defecto con timestamp
  original, ID, solicitud, operación, referencia interna, motivo bruto, contenido
  original representado y líneas originales del log en texto monoespaciado; los
  campos visibles `Revisión` y `Revisión probada` se retiraron de la vista
  ordinaria. Las anotaciones y referencias de recurso se conservan; al entrar a
  Registros el panel vuelve arriba. Los expedientes anteriores mantienen sus
  registros originales y su correlación técnica sin mostrar `Revisión inicial`.
- La pestaña «Pruebas del portal» se retiró con sus formularios y mensajes; las
  ejecuciones históricas siguen consultables en Registros y `Comprobar
  intervención` permanece en Partida.

### Despliegue

Ventana independiente del PC de TalentoAndino. Muestra `Servicio web de
TalentoAndino`, el estado real `En ejecución`, `Detenido` o `Reiniciando…` y las
acciones `Iniciar`, `Detener` y `Reiniciar`, habilitadas según estado y permisos.
Muestra `Hay cambios guardados pendientes de cargar.` cuando hay una revisión
guardada sin aplicar y `El servicio ya usa los cambios guardados.` al iniciar o
reiniciar si se cargaron, sin etiquetas de versión ni numeraciones internas. Los
borradores sin guardar se conservan. Un fallo de reinicio conserva la revisión
guardada, muestra el estado efectivo y permite reintentar. Al detener el servicio
el portal queda temporalmente indisponible.
La sección `Almacenamiento`, el botón `Trasladar archivos al almacenamiento
privado` y sus mensajes se retiraron; el almacenamiento privado es una garantía
desde el inicio.

### Visual Studio Code

El árbol nuevo del proyecto es:

```text
talentoandino/
  documentacion/
    servicio.md
  servicio/
    documentos.py
  web/
    postulacion.html
  README.md
```

`README.md` orienta con la frase literal «Aquí está el código que usa el portal
al recibir, guardar y entregar documentos. Puedes cambiar cómo se revisan los
nuevos envíos desde `servicio/documentos.py`.». El incidente ya se explica en el
correo y no existe `documentacion/incidente.md` en el proyecto.
`documentacion/servicio.md` describe en lenguaje sencillo el envío desde el
portal, la decisión de admisión, la entrega solo autorizada y que la revisión de
contenido se representa con el catálogo inerte del escenario.
`web/postulacion.html` declara hoja de vida PDF y fotografía JPG.

El único archivo editable es `servicio/documentos.py`, mostrado como `Python`.
Su texto se genera desde el motor del caso y desde `TA_LIMITS`: los límites de
5 MiB y 2 MiB se escriben una sola vez. Contiene `recibir_documento()`,
`guardar_documento()` y `descargar_documento()`; al elegir una opción cambia
únicamente el bloque final de `recibir_documento()`, sin resaltarlo en azul por
defecto. El panel derecho muestra el título `Recepción de documentos` y
**cuatro opciones** sin explicaciones, como en BibliotecaViva; el estudiante
debe leer el bloque de código que cambia al seleccionar cada una:

- `Opción 1` (inicial): `return guardar_documento(archivo, campo, postulacion)`,
  comportamiento vulnerable que solo comprueba tamaño y formato declarado.
- `Opción 2`: bloque de comprobación de contenido con
  `analizar_contenido(archivo, campo)`, admisión con `guardar_documento(...)`,
  pendiente con `dejar_pendiente_de_revision(...)` y rechazo con `El contenido
  del archivo no cumple las reglas`; es la corrección.
- `Opción 3`: `return dejar_pendiente_de_revision(archivo, campo, postulacion)`,
  distractor que deja todos los envíos pendientes.
- `Opción 4`: comprobación redundante de extensión `.php` antes de guardar;
  distractor que sigue admitiendo contenido incompatible oculto en PDF.

El panel no muestra pestañas ni secciones de Almacenamiento o Descarga, ni
bloques de solo lectura explicativos, ni los textos de estado, alcance o
pregunta que se retiraron; esas funciones permanecen visibles en el código y solo
se conservan título, opciones y acciones, con un único mensaje cuando hay una
situación que atender. No existe la etiqueta `Configuración inicial` ni un texto
permanente que repita el estado interno. Las comprobaciones de tamaño y tipo
declarado siguen visibles en todas las opciones.

`Guardar cambios` requiere borrador y `Descartar borrador` solo elimina el
borrador; el editor no expone un segundo control de aplicación. Un solo control
`Ver cambios` / `Volver al código` aparece solo con diferencias reales y muestra
el diff del bloque de recepción modificado con filas verdes para lo añadido y
rojas para lo eliminado, como en BibliotecaViva. Los únicos mensajes de estado
son `Hay cambios sin guardar.` con borrador pendiente,
`Cambios guardados. Reinicia el servicio desde Despliegue para aplicarlos.` si
hay cambios guardados y el servicio está en ejecución, o `Cambios guardados.
Inicia el servicio desde Despliegue para aplicarlos.` si está detenido; tras
aplicar los cambios no queda un mensaje permanente. Guardar emite un único evento
de bitácora sin `revision.label` visible y los errores conservan `No se
pudieron guardar los cambios.`.

Los expedientes históricos con formato de políticas muestran la representación
original `.policy` (y `requisitos/*.md`) en modo de consulta, sin controles de
recepción, con el aviso `Expediente histórico: se muestra la representación
original de sus archivos.`.

### Correo y notificaciones

El aviso conserva remitente, ID, fecha, adjuntos y referencias, con el nuevo
asunto y texto de Reclutamiento. El adjunto describe la comprobación de tamaño y
tipo declarado, el contenido observado que no coincidía, que no hay evidencia de
ejecución posterior, que los sospechosos siguen en almacenamiento privado con
los nuevos envíos pendientes y que las hojas de vida legítimas deben seguir
disponibles para sus usuarios autorizados. Las notificaciones se reducen al
aviso inicial `Nuevo mensaje de Reclutamiento` y a la confirmación `Aviso
consultado` por intento. Se conservan prefijos/IDs históricos para que el hook
compartido resuelva avisos antiguos.

## Brechas frente a las guías de autoría

- Las guías de fases y de orientación piden un acceso permanente a «Pedir
  orientación» y registro de ayudas solicitadas/mostradas; el ejercicio conserva
  la orientación de uso en encargo, recursos y correo, pero no incorpora ese
  flujo ni un almacén de exposición a ayudas. Queda pendiente para una tarea de
  diseño específica.
- Las ejecuciones acotadas sobre el catálogo inerte del caso ya no tienen una
  pantalla dedicada; las históricas se consultan en Registros y la comprobación
  final permanece en Partida. No existe un diseñador libre de pruebas ni
  validación de documentos reales, lo que coincide con la limitación del
  analizador y no demuestra competencia general de análisis de archivos.
- El almacenamiento privado y la autorización de descarga son garantías fijas
  del modelo y no tareas de configuración; el estudiante no puede cambiarlas ni
  trasladar archivos. La única edición de código es el bloque de recepción.
- El flujo actual admite explicación y entrega parcial, pero no separa una
  predicción previa de la interpretación posterior en el formulario de Partida.
  La interpretación histórica se conserva en los datos sin convertirla en peaje
  obligatorio.
- La evaluación automática por cinco condiciones sigue siendo un contraste
  interno y no una rúbrica de aprobación; la valoración del razonamiento y del
  informe permanece docente.
- No se ejecutó pilotaje con estudiantes en esta iteración; las pruebas de
  software no sustituyen la validación educativa ni el juicio docente.
- Los intentos históricos se conservan sin migración destructiva; las
  anotaciones y referencias usan los mismos identificadores de recurso que antes
  y resuelven su ubicación lógica en el editor nuevo.

## Pruebas y validaciones ejecutadas — 18 de diciembre de 2026

| Comprobación | Resultado |
| --- | --- |
| `pnpm lint` | Aprobado; 830 archivos revisados en 1,51 s, sin errores ni advertencias |
| `pnpm typecheck` | Aprobado en los 5 paquetes del workspace |
| `pnpm test:unit` | scenario-contract 27, attempt-ledger 30, exercises 237, backend 82 y frontend 243 pruebas aprobadas |
| `pnpm test:components` | 32 archivos, 155 pruebas aprobadas en 27,24 s; incluye editor con cuatro opciones sin descripciones, diff verde/rojo, sin resaltado azul ni etiquetas de configuración inicial, mensajes únicos de borrador y cambios guardados según estado del servicio, portal público, Administración con vista previa, bitácora sin campos de revisión y registro antiguo con log original, flujo compartido de recepción pendiente, Despliegue, escritorio con vistas moradas únicas por equipo y accesos de ejemplo estáticos, explorador reutilizado y Partida con avisos de comprobación desactualizada y cambios pendientes |
| `pnpm test:infra` | 7 pruebas aprobadas (151,97 ms) |
| `pnpm test:integration:safety` | 3 pruebas aprobadas (117,95 ms) |
| `pnpm test:integration:fast` | 10 pruebas frontend (2,99 s) y 52 backend (8,48 s) aprobadas |
| `pnpm build` | Aprobado en 57,49 s; Vite 15,46 s con aviso habitual de tamaño de bundle (2,79 MB) |
| `node infra/integration/run.mjs` | `passed` en 32 963 ms (presupuesto 180 s; objetivo 120 s); backend 9 archivos/63 pruebas y frontend 2 archivos/10 pruebas |

La validación se ejecutó localmente en Windows. Las pruebas de componentes
cubren la interacción DOM simulada, el árbol y código visible de Visual Studio
Code, la edición acotada de recepción con cuatro opciones sin descripciones,
sin pestañas de Almacenamiento/Descarga ni `Solo lectura`, sin los textos de
estado, alcance o pregunta, sin resaltado azul por defecto y con diff verde para
lo añadido y rojo para lo eliminado, la retirada de
`documentacion/incidente.md` y de la etiqueta `Admitido`, el comportamiento
vulnerable inicial, el estado pendiente como distractor y en el portal, los
estados de error,
solo lectura y sincronización. La prueba de Administración cubre además la
selección accesible y con teclado, la vista previa de hoja de vida, fotografía
válida y script, dos archivos `foto.jpg` con contenido distinto, la vista no
disponible, la conservación de selección al cancelar o aislar, la limpieza al
eliminar el archivo seleccionado, el registro único de consulta, las recepciones
pendientes con estado `En revisión` y acciones deshabilitadas, la actualización
de una transición pendiente→aceptada sin duplicar, la exclusión de rechazos y
fallos del inventario, la bitácora descendente con fechas humanas y filtros en
español, `content_inspection` legible sin abrir detalles, `Datos técnicos`
cerrado por defecto con log original y un solo evento expandido. La regresión de
flujo compartido usa un almacén real para enviar desde Portal, ver la recepción
pendiente en Archivos y Registros y conservar una sola fila tras cambiar de
ventana. Las pruebas de componentes verifican además que no aparezcan
`Configuración inicial`, `Versión inicial`, `Revisión inicial` ni `Versión en
uso` en el editor, Despliegue, Partida, Portal, Registros, Correo y
notificaciones, que un expediente antiguo conserve su log original sin mostrar
`Revisión inicial`, que la Bitácora de TalentoAndino muestre `Cambios guardados`/`Cambios aplicados` sin numeración de versión mientras otros escenarios conservan sus textos, y que la comprobación desactualizada y la entrega con cambios guardados pendientes usen los mensajes literales solicitados. Las
pruebas de escritorio comprueban que los servidores de TalentoAndino se incluyen
en `Dispositivos`, que cada equipo secundario recibe un fondo morado único, que
muestra los seis accesos de ejemplo estáticos y que esos escritorios no exponen
acciones. Las pruebas de dominio cubren recepción
antes y después del despliegue, análisis no concluyente, fallo del analizador
como incidencia, claves privadas, permisos, ausencia de traslado y lectura de
expedientes históricos. La revisión visual
manual del layout ancho/estrecho, la apariencia real de ventanas y el pilotaje
con estudiantes quedan como comprobaciones manuales o educativas pendientes. No
se ejecutó CI remoto ni se hizo push o merge.

## Límites reales

- El analizador representa solo el catálogo inerte del caso; no inspecciona
  PDF/JPEG reales ni promete detección universal. La observación de contenido
  sospechoso es histórica del caso y no afirma ejecución ni efecto posterior.
- La valoración del razonamiento y del informe sigue siendo docente. El
  simulador no emite una calificación de competencia profesional.
- La separación visual entre Portal, Administración, Mis archivos y Despliegue,
  el ajuste responsivo y la legibilidad real de las tablas requieren revisión
  manual en navegador; las pruebas de componentes no miden layout real.

## Actualización — recorrido del estudiante, Partida compartida, Comprobación y avisos

Esta sección actualiza el alcance vigente y prevalece sobre descripciones
anteriores cuando exista diferencia (por ejemplo, la lista reducida de avisos o
la pantalla de espera de recepciones pendientes).

### Partida con los componentes compartidos de los casos investigativos

- Investigación, Intervención y Entrega usan `DeliverableNotesPanel` en su
  presentación compartida, sin `variant="simplified"`: permiten escribir texto
  directo, adjuntar notas existentes de Observaciones o Acciones y consultar lo
  guardado. Las notas siguen siendo opcionales y abrir el editor o desplegar
  cambios no depende de rellenarlas. El diagnóstico y la decisión permanecen
  editables mientras el trabajo está abierto.
- Al consultar un intento presentado, Investigación, Intervención y Entrega usan
  `PresentedDeliverablePreview` en solo lectura para diagnóstico, decisión e
  informe, con las notas adjuntas y el texto guardado. Se retiró la vista manual
  del informe por párrafos.
- Antes de entregar se muestra el texto exacto: «Se guardarán tu diagnóstico, tu
  decisión, los cambios que usa el servicio, tus comprobaciones y el informe.
  Después de entregar, podrás consultar tu trabajo.». Con cambios guardados sin
  aplicar se muestra: «Hay cambios guardados pendientes de aplicar. La entrega
  conservará los cambios que usa el servicio.».
- El cierre se confirma con el recibo real del servidor. Si el informe quedó
  guardado y falta la confirmación, la vista ofrece «Reintentar confirmación»
  sin volver a ejecutar `submit_report` ni crear otra entrega. Un fallo de
  confirmación deja una alerta persistente junto a la acción. «Entrega recibida.»
  confirma la recepción y muestra que la valoración queda pendiente del docente.
  Una intervención incompleta o parcial sigue siendo presentable.

### Recorrido comprobado por las aplicaciones del PC

1. **Correo → Administración.** El aviso de Reclutamiento plantea el incidente.
   En Archivos se compara una hoja de vida válida con los archivos del incidente
   que solo muestran aviso y fragmento inerte; Registros conserva qué se recibió
   y la observación de contenido histórica. La primera vista previa de un
   archivo del incidente activa la orientación «Herramientas del caso» sin
   nombrar archivos sospechosos ni opciones del editor.
2. **Visual Studio Code.** `servicio/documentos.py` muestra las cuatro opciones
   sin descripciones; cada opción cambia el bloque de `recibir_documento()` y la
   estrategia guardada, y el diff verde/rojo permite reconocer el efecto. El
   comportamiento aplicado y el código visible dependen de la misma revisión;
   almacenamiento privado y descarga autorizada son garantías fijas.
3. **Despliegue.** Guardar en el editor deja el cambio pendiente; el servicio
   sigue usando la revisión aplicada. Reiniciar o iniciar desde Despliegue carga
   el cambio guardado y solo entonces aparece «El servicio ya usa los cambios
   guardados.». Un borrador sin guardar se conserva y un reinicio fallido no
   confirma el cambio.
4. **Portal y Comprobación.** Tras aplicar la validación de contenido, una hoja
   de vida válida se envía desde el Portal y queda disponible; un archivo con
   contenido incompatible se rechaza. Comprobación distingue el envío del
   estudiante de la observación automática sobre casos inertes.
5. **Administración → Archivos.** La eliminación confirmada con el menú de tres
   puntos retira el archivo, conserva el documento legítimo y deja un evento en
   Registros. El aislamiento sigue disponible como contención y se muestra como
   «Aislado» en la fila y «Aislados» en Comprobación; las filas eliminadas no se
   confunden con un filtro.
6. **Cierre.** El recorrido completo (editar → guardar → reiniciar → enviar y
   comprobar → eliminar sospechosos → entregar) se cubre con tienda real y
   componentes; también se cubre retirar los archivos antes del despliegue y
   presentar una intervención parcial.

### Comprobación visible para el estudiante

`TalentoAndinoPartida.tsx` alimenta `ReviewConditionsSection` con tres grupos
acotados a actuaciones reales; los cinco contrastes técnicos internos de
`TA_REVIEW_CONDITIONS` siguen existiendo para la batería automática, pero no se
presentan como tareas del alumno.

| Grupo visible | Evidencia mostrada |
| --- | --- |
| Cambios en uso | Indica si la revisión guardada llegó a estar aplicada. Guardar sin reiniciar muestra «Hay cambios guardados pendientes de aplicar.»; la ausencia de cambios no cuenta como despliegue exitoso. |
| Recepción de documentos | Identifica el envío válido del estudiante por el Portal con la revisión aplicada y, por separado, la observación «Comprobación automática» del simulador sobre los casos inertes. Sin envío válido posterior muestra «Aún no hay un envío del Portal con los cambios en uso. Puedes enviar un documento de ejemplo desde Portal TalentoAndino.». |
| Archivos del incidente | Refleja las actuaciones confirmadas en Administración: pendientes de tratar, aislados o eliminados. Si se elimina un documento legítimo indica que se perdió una parte del funcionamiento que había que conservar. |

- El resumen de la actividad se recalcula con las tres condiciones visibles. Un
  resultado técnico satisfactorio aclara que confirma lo observado en los casos
  evaluados y no afirma que el portal carezca de otras vulnerabilidades.
- Consultar un documento o editar una nota no invalida los resultados técnicos.
  Si cambia la lógica en uso se muestra «El servicio cambió después de la
  comprobación. Puedes comprobarlo de nuevo.». Si el modelo invalida toda la
  comprobación por un cambio de inventario se explica el motivo y se mantiene la
  vía para volver a comprobar.
- Con el servicio detenido se muestra «El servicio está detenido. Puedes
  iniciarlo desde Despliegue.» y se bloquea la comprobación. Un fallo de la
  herramienta muestra «No se pudo ejecutar la comprobación. Inténtalo de nuevo.»
  como alerta persistente, sin convertirlo en un resultado negativo del trabajo.

### Vista administrativa de documentos válidos y pendientes

- La vista previa se decide por la identidad y el contenido representado del
  documento (perfil sintético conocido), no por la etiqueta de revisión. Una hoja
  de vida válida recibida por el flujo normal aparece en «Archivos cargados» con
  su nombre, sin «En revisión» ni «Admitido», y al seleccionarla muestra
  directamente la hoja de vida sintética; una fotografía válida muestra su
  representación visual.
- Si el estudiante eligió deliberadamente `pending_review`, o consulta un intento
  anterior con una carga pendiente, la fila conserva el estado real «En
  revisión», las acciones de archivo siguen restringidas y el registro muestra
  «Documento recibido»/«En revisión». La vista administrativa puede mostrar la
  representación sintética del CV válido conocido sin alterar la admisión, la
  descarga ni el estado del modelo. Se retiró la pantalla de espera «Documento
  en revisión» y el texto que prometía una vista previa futura.
- Las muestras históricas incompatibles conservan el aviso y el fragmento
  inerte; un documento sin representación conocida muestra «No hay una vista
  previa disponible para este archivo.». Seleccionar o previsualizar no ejecuta
  acciones ni cambia permisos. La indicación «Aislado» se conserva porque refleja
  una intervención real.

### Avisos por intento

Los ocho avisos se derivan de evidencia persistida del intento y se integran en
el mismo sistema de `talentoAndinoNotifications.ts` y `useCaseNotifications.ts`
que usan AndinaPay y BibliotecaViva. Los identificadores nuevos evitan los
prefijos históricos resueltos por el libro de avisos; la deduplicación usa el
libro por intento y por hecho confirmado, de modo que recargar o volver a una
ventana no repite el aviso visible.

| Momento y disparador | Color | Título | Texto |
| --- | --- | --- | --- |
| Al entrar, mientras el correo del caso siga sin abrirse | Naranja | Nuevo mensaje de Reclutamiento | Reclutamiento dejó un aviso sobre archivos inesperados. Puedes leerlo en Correo, en el PC de TalentoAndino. |
| Al abrir el correo del incidente por primera vez | Verde | Aviso consultado | Ya abriste el mensaje de Reclutamiento. En Administración TalentoAndino puedes consultar los archivos y los registros. |
| Al seleccionar por primera vez un archivo del incidente y mostrarse su vista previa | Naranja | Herramientas del caso | Ya puedes comparar lo que viste en Archivos con lo que aparece en Registros. Si necesitas revisar cómo se reciben los documentos, el código del servicio está en Visual Studio Code. |
| Al guardar por primera vez un cambio de recepción que queda pendiente de cargar | Naranja | Cambios guardados | Tu cambio está guardado. En Despliegue puedes revisar el estado del servicio y poner los cambios en uso. |
| Cuando Despliegue confirma que el servicio empezó a usar el cambio guardado | Verde | Cambios en uso | El servicio ya usa tus cambios. Puedes enviar un documento de ejemplo en el Portal y revisar qué ocurrió en Comprobación. |
| Al terminar una comprobación posterior al cambio con un resultado técnico válido | Naranja | Resultado disponible | Ya puedes consultar el resultado en Comprobación. Los documentos que estaban guardados durante el incidente se pueden revisar desde Administración TalentoAndino. |
| Cuando las eliminaciones confirmadas dejan retirados los documentos del incidente que el alumno debía tratar | Verde | Archivos retirados | Las eliminaciones quedaron registradas en Administración TalentoAndino. Puedes dejar constancia de lo que comprobaste y de lo que quedó pendiente en Entrega. |
| Cuando el servidor confirma la recepción de la entrega, si ese mismo recibo todavía no tiene confirmación en el historial | Verde | Entrega recibida | Tu trabajo quedó guardado. La valoración queda pendiente del docente. |

- «Herramientas del caso» orienta hacia fuentes ya declaradas sin mencionar
  archivos sospechosos, opciones del editor ni la acción que debe elegir el
  alumno. No se muestran avisos de orientación tardíos si la acción sugerida ya
  se completó por otra ruta (por ejemplo, tras guardar o aplicar un cambio).
- Un reinicio fallido, una eliminación cancelada o un fallo de guardado no
  activan confirmaciones verdes; los errores quedan como alertas persistentes
  junto a la acción afectada. Las confirmaciones breves se presentan con el
  componente accesible de toast del sistema compartido y no se duplica el mismo
  texto como aviso y panel a la vez.
- Los recursos del caso siguen accesibles desde Partida en «Recursos del caso».
  El escenario no ofrece todavía un flujo «Pedir orientación»; se mantiene
  registrado como brecha.

### Brechas actualizadas frente a las guías

- Sigue pendiente el acceso permanente a «Pedir orientación» con distinción entre
  orientación de uso y ayuda de contenido y registro de exposición conforme a la
  guía de orientación y ayudas. Los avisos actuales son orientación de uso y
  confirmaciones de hechos observados; no otorgan aprobación ni cierran fases.
- La valoración del razonamiento y del informe permanece en manos del docente;
  la comprobación técnica automática es un contraste sobre el catálogo inerte y
  no una rúbrica ni una garantía general sobre documentos reales.
- No se ejecutó pilotaje con estudiantes ni validación visual manual en
  navegador; las pruebas de componentes e integración no sustituyen esas
  comprobaciones ni miden el layout real.
- Los expedientes históricos se conservan sin migración destructiva y sin
  reemplazos globales en dominio o persistencia; la limpieza de etiquetas se
  aplica en presentación.

### Validación local de esta iteración — 18 de diciembre de 2026

| Comprobación | Resultado |
| --- | --- |
| `pnpm lint` | Aprobado; 832 archivos revisados en 1,86 s, sin errores ni advertencias |
| `pnpm typecheck` | Aprobado en los 5 paquetes del workspace |
| `pnpm test:unit` | Aprobado: scenario-contract 27, attempt-ledger 30, exercises 237, backend 82 y frontend 251 pruebas |
| `pnpm test:components` | Aprobado: 33 archivos y 161 pruebas en 42,78 s; incluye Partida con componentes compartidos y vista presentada en solo lectura, Comprobación con tres grupos y evidencia separada, portal, Administración con vista previa de CV/foto válidos y pendientes, Despliegue, editor, escritorio y recorrido completo con tienda real |
| `pnpm test:infra` | Aprobado: 7 pruebas (444,89 ms) |
| `pnpm test:integration:safety` | Aprobado: 3 pruebas (418,30 ms) |
| `pnpm test:integration:fast` | Aprobado: frontend 10 pruebas (6,66 s) y backend 52 pruebas (28,56 s) |
| `pnpm build` | Aprobado; Vite construyó en 17,82 s con el aviso habitual de tamaño de bundle (2,80 MB) |
| `node infra/integration/run.mjs` | `passed` en 25 946 ms (presupuesto 180 000 ms; objetivo 120 000 ms; `withinTarget: true`); backend 9 archivos/63 pruebas y frontend 2 archivos/10 pruebas |

La validación se ejecutó localmente en Windows. Las pruebas nuevas cubren el
recorrido editar → guardar → reiniciar → enviar y comprobar → eliminar archivos
del incidente → entregar, la variante de retiro previo al despliegue con entrega
parcial, la vista previa de documentos válidos y pendientes, los mensajes
literales de Comprobación y Entrega, y los ocho avisos con deduplicación por
recibo y por hecho. Quedan pendientes la revisión visual manual del layout y las
ventanas, el pilotaje con estudiantes, el CI remoto y cualquier push o merge; no
se ejecutó ninguno de estos últimos.
