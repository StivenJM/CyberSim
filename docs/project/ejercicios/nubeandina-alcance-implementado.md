# NubeAndina — alcance implementado

**Estado:** implementación local del caso `cwe-502-nubeandina` (catálogo 105, slug `nubeandina-sesiones-no-confiables`), con portal de eventos, Despliegue integrado con registros del servicio y compatibilidad histórica para intentos guardados. Este documento describe el comportamiento verificable en el código y las validaciones ejecutadas; no sustituye la aprobación docente ni una revisión visual en navegador. La especificación de referencia es [`cwe-502-nubeandina.md`](./cwe-502-nubeandina.md).

## Identidad y versiones

- Forma `A`; se conservan `nubeandina-fixtures-1`, `nubeandina-verifier-1`, `nubeandina-rubric-1`, `nubeandina-flow-2` y `nubeandina-review-1`.
- Las cuatro condiciones internas de la revisión automática siguen existiendo para la batería (`ND_REVIEW_CONDITIONS`): configuración guardada, sesiones válidas, sesiones inválidas e interrupción de la restauración. La vista pública de Partida usa cinco grupos acotados al trabajo del alumno.
- El modelo conserva la restauración sobre copias inertes, la verificación cerrada de S01–S09 y la batería docente existente.

## Escritorio y separación de aplicaciones

En el PC de NubeAndina el escritorio ofrece cuatro aplicaciones con nombre accesible y título de ventana: **Correo**, **NubeAndina**, **Visual Studio Code** y **Despliegue**. Ya no existe la aplicación, icono, ventana ni título «Administración NubeAndina». Las ventanas usan apertura, foco, minimización, restauración y barra de tareas del sistema existente.

`windowRequests.ts` encauza las solicitudes actuales e históricas sin abrir ventanas inexistentes:

- `records` abre **Despliegue → Registros**.
- `service` abre **Despliegue → Servicio**.
- `sessions` abre **NubeAndina**.
- Las solicitudes históricas `samples`, `evidencias` o `nubeandinaAdministracion` relacionadas con la antigua lista de evidencias abren **Despliegue → Registros** con el aviso explícito «Las evidencias preparadas ya no están disponibles como aplicación separada. Se muestran los registros del servicio.». No se inventa una asociación entre una evidencia histórica y un registro concreto.
- `serviceStatus` y el resto del estado del caso viven en el almacén compartido que consultan NubeAndina, Despliegue, Visual Studio Code y Partida.

## NubeAndina: portal de eventos y vistas de trabajo

La aplicación de trabajo conserva «NubeAndina» y «Gestión de eventos». No tiene barra de pestañas ni las vistas «Muestras recibidas», «Registros» o «Servicio», y no presenta «Mis sesiones», formularios de guardado con nombre ni botones «Guardar sesión»/«Retomar sesión».

- **Mis eventos:** encabezado «Mis eventos», texto «Consulta tus eventos y continúa organizando sus actividades.» y tres eventos con fecha, estado, lugar, resumen y acción «Abrir evento»: «Congreso de tecnología» (En preparación, 12 al 14 de noviembre de 2026), «Taller de seguridad digital» (Inscripciones abiertas, 5 de noviembre de 2026) y «Encuentro de innovación» (Borrador, 3 de diciembre de 2026). No muestra identidad de laboratorio, versión en uso, párrafo sobre org-7 ni términos internos de serialización o seguridad.
- **Espacio de trabajo del evento:** nombre, estado, fecha, lugar, resumen y acción «Volver a Mis eventos»; sección «Actividades del evento» con datos de ejemplo por área, filtro «Área» (Seguridad, Diseño, Infraestructura), selector «Resultados por página» (2, 3, 4, 5 y 10; si una vista recuperada usa otro entero admitido se añade a las opciones), contador «Mostrando X–Y de Z actividades», paginación Anterior/Siguiente y estado vacío. La lista visible cambia realmente con el filtro y el tamaño de página. El diseño se adapta a ventanas estrechas y conserva etiquetas, foco visible y regiones aria-live.
- **Guardado natural de la vista:** cada cambio de área o de resultados por página emite una sesión `WorkspaceSession` válida con `eventId` del evento, firma HMAC y filtros/preferencias, y la añade al expediente como versión. Las versiones se conservan para que las ejecuciones con referencia de sesión sigan siendo reproducibles. Las respuestas tardías de guardados anteriores no sustituyen una elección más reciente.
- **Recuperación al abrir un evento:** si el evento aún no tiene vista, se crea y guarda su vista inicial; después se ejecuta `restoreSession` mediante `executeNdSavedSession` con la revisión aplicada vigente y se registra la ejecución como operación propia. Una recuperación correcta aplica los filtros recuperados y, cuando ya existía una vista guardada, muestra «Continuaste donde dejaste tu trabajo.». Un rechazo o fallo técnico muestra «No se pudo recuperar tu vista de trabajo. Inténtalo de nuevo.», ofrece «Reintentar» y no presenta actividades ni filtros anteriores como recuperados. Un fallo de guardado muestra «No se pudo guardar tu vista de trabajo. Inténtalo de nuevo.» y permite reintentar.
- **Aislamiento y propiedad:** la búsqueda de la vista usa `eventId`, de modo que los filtros de un evento no se mezclan con los de otro. El propietario sigue siendo `org-7` y cualquier documento de otro propietario se rechaza según la política del caso.
- **Compatibilidad histórica:** las sesiones guardadas antiguas sin `eventId` no se asocian por suposición a ningún evento; permanecen en el expediente y en Registros como «Registro anterior al rediseño; sin evento asociado.». Los intentos y entregas previos no se reescriben.
- Los antecedentes y registros del servicio no reemplazan el espacio de trabajo del evento: solo las recuperaciones propias confirmadas al abrir un evento lo actualizan.
- Con el servicio detenido se muestra «El servicio está detenido. Puedes iniciarlo desde Despliegue.» y se bloquean «Abrir evento», los filtros y el guardado de la vista.

## Despliegue: servicio y registros del servicio

La aplicación se llama «Despliegue» y presenta en la cabecera el subtítulo «Servicio de NubeAndina», sin números de revisión, identificadores internos, fixtures ni estados de evaluación. La navegación usa `tablist`/`tab`/`tabpanel` con dos pestañas, «Servicio» y «Registros», con indicador activo por borde, fondo y peso además de `aria-selected`, y navegación con flechas, Inicio y Fin.

### Servicio

- Título «Servicio de NubeAndina», texto «Controla el servicio y consulta su estado actual.» y estado destacado «En ejecución», «Detenido» o «Reiniciando…» con indicador visual y texto.
- Controles «Iniciar servicio», «Detener servicio» y «Reiniciar servicio», habilitados según el estado real y bloqueados en solo lectura o durante una operación.
- Distingue un borrador sin guardar en Visual Studio Code, «Hay cambios guardados pendientes de aplicar.» y «El servicio ya usa los cambios guardados.» solo tras aplicar la revisión guardada. Un fallo muestra «No se pudo completar la operación. Inténtalo de nuevo.» y nunca se presenta como éxito.
- Las operaciones reales de inicio, detención y reinicio se registran en `serviceOperations` con resultado `success` o `error`; un fallo de la operación se registra como error cuando el almacén sigue disponible.

### Registros

- Título «Registros del servicio», texto «Consulta la actividad y los eventos recientes de NubeAndina.», búsqueda con etiqueta «Buscar en registros» y placeholder «Buscar por evento o detalle», filtro «Tipo de evento» con «Todos», «Servicio», «Vistas de trabajo», «Permisos» y «Errores», y acción «Limpiar filtros» solo cuando hay filtros activos.
- La lista se construye con datos reales del expediente: ejecuciones de restauración, vistas de trabajo guardadas y operaciones del servicio. Se ordena de la más reciente a la más antigua por fecha real, con desempate estable y registros sin fecha al final; una fecha ausente se muestra como «Fecha no disponible». La búsqueda filtra por título, resultado, detalles, cambios, organización, evento y datos técnicos mostrados.
- Cada fila principal muestra solo fecha y hora, evento breve y resultado breve («Completado», «Rechazado», «Error» o «Interrumpido») con icono y texto. No muestra identificadores de ejecución, fixtures, protocolos, payloads, autenticadores, hashes, firmas ni campos técnicos.
- Títulos derivados de los datos: «Servicio iniciado», «Servicio detenido», «Servicio reiniciado», o su variante de error; «Vista de trabajo recuperada»; «No se pudo recuperar una vista»; «Permisos modificados» cuando hubo cambio de permisos; «Preferencias modificadas» cuando el cambio observable fue de configuración o reinicio; «Vista de trabajo guardada».
- El detalle integrado muestra Operación, Resultado, Organización (cuando aplica), Evento (cuando se conoce) y los campos recuperados o guardados. Incluye «Cambio observado» solo si hubo un efecto real y una comparación «Antes»/«Después» únicamente con los campos que cambiaron; si nada cambió, muestra «El espacio conservó sus datos y permisos.».
- «Ver detalles técnicos» es un desplegable secundario con fecha UTC registrada, versión del servicio en formato legible, motivo comprensible del rechazo y pasos observados. No incluye la entrada base64, el autenticador, hashes ni volcados completos. Una vista guardada histórica sin evento muestra «Registro anterior al rediseño; sin evento asociado.».
- Estados: «Todavía no hay registros del servicio.», «No se encontraron registros con esos filtros.» y, si la derivación falla, «No se pudieron cargar los registros. Inténtalo de nuevo.» con «Reintentar». La consulta es local y síncrona sobre el expediente, sin estados de carga artificiales.
- Se eliminaron de la aplicación las secciones «Evidencias recibidas» y «Comprobar restauración», los controles de contraste específicos y los resultados «Comprobación automática» dentro de la aplicación. No se trasladaron a otra herramienta.

## Investigación viable y comprobación

- Correo conserva el aviso de Operaciones y su adjunto «Resumen de operaciones.txt», actualizado para indicar que los registros completos se consultan en Despliegue y que el material conservado corresponde a una recuperación de vista reportada a las 09:20 UTC y una solicitud extensa a las 09:25 UTC, sin revelar la solución.
- Registros muestra los antecedentes reales del caso: la recuperación válida de las 09:10, la recuperación rechazada de las 09:20 con permisos modificados, configuración modificada y reinicio observados, y la solicitud extensa rechazada de las 09:25 con cambios parciales. Los detalles técnicos conservan la traza suficiente para relacionar la reconstrucción de tipos con los efectos y el código de `app/vistas_trabajo.py`.
- Visual Studio Code muestra el proyecto `NUBEANDINA-API` con `README.md`, `docs/funcionamiento.md`, `app/main.py`, `app/eventos.py`, `app/vistas_trabajo.py`, `app/modelos.py` y `app/configuracion.py`. No se muestran `nubesession-lab`, catálogo local, lock de dependencias, `mantenimiento.md`, `incidente.log`, archivos TypeScript antiguos ni referencias visibles a laboratorio.
- La fase **Comprobación de Partida** sigue operativa con el botón «Comprobar intervención» y la verificación interna sobre copias. No depende de la herramienta eliminada. Conserva cinco grupos visibles con `ReviewConditionsSection`: **Cambios en uso**, **Una vista de trabajo legítima se recupera correctamente**, **Recuperación de una vista legítima**, **Rechazo de datos no válidos sin cambios** y **Conservación del espacio ante una interrupción**. Recuperar una vista legítima no marca como seguras las demás propiedades.
- No se publica la batería completa del corrector ni se muestran identificadores de fixtures en la interfaz del estudiante.

## Visual Studio Code, guardado y Despliegue

- El editor reutiliza `CaseVsCodeShell` y los estilos y patrones de `AndeanLogix.module.css`; no existe una variante visual nueva ni un panel blanco. El explorador tiene la raíz `NUBEANDINA-API`; los archivos `.py` se identifican como Python en el icono y la barra inferior, y los `.md` como Markdown.
- El panel lateral de opciones solo aparece con `app/vistas_trabajo.py` seleccionado. Al abrir cualquiera de los otros seis archivos, el panel desaparece y el editor ocupa el ancho disponible. Al volver a `app/vistas_trabajo.py`, el panel reaparece con la opción del borrador, la revisión guardada o la revisión aplicada vigente.
- El panel muestra el título «Modificar código», el texto «Selecciona una opción para actualizar el archivo.», el grupo «Opciones de código» y exactamente cuatro opciones: «Opción 1», «Opción 2», «Opción 3» y «Opción 4». Cada opción muestra el archivo Python completo correspondiente y modifica el código visible; no hay etiquetas sobre vulnerabilidad, corrección o solución, ni selector «Cuándo se aplican los cambios» o «Versión de la dependencia».
- Estados del editor: «Hay cambios sin guardar.» mientras hay borrador; «Cambios guardados. Puedes ponerlos en uso desde Despliegue.» tras guardar; sin acción pendiente se omite el aviso. Se conservan «Guardar cambios», «Descartar borrador» y «Ver cambios»/«Volver al código»; un fallo de guardado muestra «No se pudieron guardar los cambios. Inténtalo de nuevo.». Descartar vuelve a la opción de la última revisión guardada o aplicada. No hay «Aplicar cambios» ni numeración/historial de versiones como líneas permanentes.
- Un borrador sin guardar permanece como borrador aunque se opere el servicio. Iniciar o reiniciar solo aplica la revisión guardada; tras hacerlo, Despliegue informa «El servicio ya usa los cambios guardados.».
- Las cuatro opciones representan comportamiento real del simulador: Opción 1 procesa opciones y aplica campos antes de comprobar contexto y validar; Opción 2 comprueba contexto y tipo antes, pero procesa opciones con efectos antes de validar todo el contenido; Opción 3 valida contexto, datos y esquema antes de actualizar el espacio en pasos separados, de modo que una interrupción deja un cambio parcial; Opción 4 valida, prepara la vista y la publica completa, conservando el estado anterior ante una interrupción. La evaluación usa resultados y efectos, no el número de opción.
- Compatibilidad histórica: las revisiones nuevas usan los perfiles `O1`–`O4` y etiquetas «Opción 1»–«Opción 4». Las revisiones históricas `N0`–`N6` se conservan sin reasignación destructiva; `N0/eager` se muestra como Opción 1 equivalente y `N3`/`N6` con publicación preparada como Opción 4 equivalente. Cualquier otra revisión histórica no equivalente conserva su revisión aplicada, no marca ninguna opción como seleccionada y muestra un aviso explícito con selección de una nueva opción. Las rutas anteriores (`src/restore-session.ts`, `src/session-policy.ts`, `src/session-types.ts`, etc.) se resuelven mediante `ND_LEGACY_FILE_PATHS`/`ndCompatibleFilePath`, de modo que las anotaciones históricas conservan su localizador sin desaparecer.

## Partida, comprobación acotada y entrega

Partida conserva cinco actividades y usa los componentes compartidos `DeliverableNotesPanel` y `PresentedDeliverablePreview`, sin variante simplificada.

- **Encargo:** La introducción presenta a NubeAndina: «NubeAndina es una plataforma que ayuda a los organizadores a gestionar eventos y sus actividades. Al volver a un evento, el portal recupera la vista de trabajo que la persona estaba utilizando.». A continuación aparece el incidente: «El equipo de operaciones detectó cambios inesperados al recuperar algunas vistas de trabajo. Investiga qué ocurrió y corrige el problema sin impedir que los organizadores continúen trabajando en sus eventos.». En «Recursos del caso»: «En Correo está el aviso del incidente. En NubeAndina puedes consultar los eventos y continuar trabajando en ellos. En Despliegue puedes revisar el servicio y sus registros. El código está disponible en Visual Studio Code.». La acción «Abrir Correo» abre la ventana y registra la lectura.
- **Investigación:** orientación «Revisa el aviso y los registros del servicio. Después, examina el código para explicar qué ocurrió y en qué información basas tu diagnóstico.», producto «Diagnóstico» con la pregunta «¿Qué ocurrió y en qué evidencia te apoyas?» y notas opcionales.
- **Intervención:** «Explica qué cambiaste y por qué.» y pie «Guarda tus cambios en Visual Studio Code y ponlos en uso desde Despliegue.». Las notas son opcionales y operar el servicio no depende de escribir diagnóstico.
- **Comprobación:** muestra la instrucción «Después de aplicar tus cambios, abre un evento y comprueba si puedes continuar trabajando con la vista que habías elegido.» y los cinco grupos de `ReviewConditionsSection`. Identifica la vista que el alumno recuperó al abrir un evento con el cambio activo. Un guardado pendiente no cuenta como aplicado y un intento sin borrador no es un éxito. La actividad del simulador se etiqueta «Comprobación automática: …» dentro de Partida, incluido «El espacio conservó sus datos al interrumpirse la comprobación.» cuando se verifica. La desactualización usa «El servicio cambió después de la comprobación. Puedes comprobarlo de nuevo.» y el fallo del verificador «No se pudo realizar la comprobación. Inténtalo de nuevo.». Se conservan los resultados anteriores consultables.
- **Entrega:** `DeliverableNotesPanel` y `PresentedDeliverablePreview`; textos «Se guardarán tu diagnóstico, tu decisión, los cambios aplicados, tus comprobaciones y el informe. Después de entregar, podrás consultar tu trabajo.» y, con cambios pendientes, «Hay cambios guardados pendientes de aplicar. La entrega conservará los cambios que usa el servicio.». Si falta el recibo: «Tu informe está guardado. Falta confirmar la recepción.» y «Reintentar confirmación» sin crear una segunda entrega. Al confirmarse se muestra «Entrega recibida.» y la valoración queda pendiente del docente. Se conservan la entrega parcial y la vista de expedientes históricos.

El cierre `report` de `nubeandina-flow-2` conserva entregables, ejecuciones, revisiones y el recibo final; el servidor valida revisiones, ejecuciones reproducibles y no admite alteraciones. Los intentos históricos conservan los campos y bloqueos de su flujo.

## Correo y notificaciones

El correo conserva remitente, asunto, vista previa, párrafos, adjuntos y referencias del caso. `nubeAndinaNotifications.ts` emite los hechos durables del intento con deduplicación por hecho, revisión y recibo:

| Hecho | Título | Texto |
| --- | --- | --- |
| Aviso sin abrir | Nuevo mensaje de Operaciones | Operaciones dejó un aviso sobre cambios inesperados al recuperar vistas de trabajo. Puedes leerlo en Correo, en el PC de NubeAndina. |
| Aviso abierto | Aviso consultado | Puedes revisar la actividad del servicio en Despliegue y examinar el código en Visual Studio Code. |
| Cambio guardado pendiente | Cambios guardados | Tu cambio está guardado. Puedes ponerlo en uso desde Despliegue. |
| Cambio cargado por el servicio | Cambios en uso | El servicio ya usa tus cambios. Puedes continuar con la comprobación en Partida. |
| Resultado técnico vigente sin incidencia | Resultado disponible | Revisa qué datos se conservaron y qué cambios observaste. Puedes usar ese resultado en tu informe. |
| Recibo final confirmado | Entrega recibida | Tu trabajo quedó guardado. La valoración queda pendiente del docente. |

Los avisos no abren herramientas ni marcan casillas, y los errores quedan junto a la acción. Ya no se emite «Herramientas del caso» a partir de marcadores históricos de evidencias ni por abrir una ventana o seleccionar un registro; esos marcadores se conservan en los datos sin convertirse en comprensión del incidente. Se conservan `NUBEANDINA_RESOLVED_IDS` y los prefijos históricos; los avisos nuevos usan prefijos propios (`nd:change-saved:`, `nd:change-applied:`).

## Compatibilidad e historia

- El registro aditivo `serviceOperations` se añade al estado con valor inicial vacío. Las instantáneas anteriores que no lo contienen se normalizan a `[]` sin modificar sus demás datos; el servidor valida el nuevo campo cuando existe y conserva las instantáneas antiguas.
- Las ejecuciones históricas de comprobación de la antigua Administración (`origin: 'student'`, sin `sessionRef`) permanecen en `executions` y se muestran como registros con los títulos derivados de su resultado real, sin recuperar la herramienta eliminada.
- Las vistas guardadas antiguas sin `eventId` se conservan sin asignación a eventos y se explican en Registros. Las referencias históricas a `samples`/`evidencias` se resuelven mediante el aviso descrito; no se borran datos ni se inventan asociaciones.
- Las cuatro condiciones internas de revisión y la batería docente conservan su contrato; las revisiones y entregas históricas siguen validando. Los perfiles visibles `O1`–`O4` se añaden al catálogo de diffs admitidos sin retirar `N0`–`N6`; las revisiones históricas sin equivalencia exacta no se reasignan a una opción nueva.
- El proyecto visible `NUBEANDINA-API` sustituye el contenido anterior; las rutas antiguas se conservan mediante un mapa explícito de compatibilidad y las anotaciones vinculadas a ellas no se borran.

## Límites reales

- No se usa E2E ni Playwright; la cobertura es de dominio, tienda, componentes aislados e integración.
- El simulador modela restauraciones y efectos sobre datos inertes; no representa un servicio real, concurrencia ni autenticación de producción.
- Las vistas de evento se añaden como versiones de sesión (`NdSavedSession` con `eventId` opcional) para conservar la reproducción de ejecuciones con referencia de sesión.
- La revisión visual local en navegador real se realizó sobre el servidor de desarrollo: escritorio del PC de NubeAndina con cuatro aplicaciones, pestaña Servicio, pestaña Registros con detalle desplegado y vista estrecha sin scroll horizontal. La validación remota de CI queda pendiente.
- La valoración del razonamiento y de la calidad narrativa sigue siendo docente.
- No existe un flujo «Pedir orientación» con registro de exposición para este caso; si se incorpora, debe seguir la guía de orientación, ayudas y evidencias.

## Verificación ejecutada

Fecha de ejecución: 2026-12-21. Comandos locales ejecutados sobre el árbol final (resultados locales; no CI remota, sin push ni merge):

- `pnpm exec biome check --write` sobre los archivos modificados y `pnpm lint`: 847 archivos, sin diagnósticos.
- `pnpm typecheck`: 5 paquetes, sin errores.
- `pnpm test:unit`: `@cybersim/scenario-contract` 4 archivos / 27 pruebas; `@cybersim/exercises` 15 / 243; `@cybersim/attempt-ledger` 3 / 30; backend 11 / 82; frontend 38 / 287.
- `pnpm test:components`: 36 archivos / 188 pruebas; 35 archivos y 185 pruebas pasan, incluidas todas las de NubeAndina (editor, escritorio y Despliegue). El archivo `andean-logix-partida.component.test.tsx` conserva 3 fallos ajenos a este cambio (`Actividad realizada` y mensajes no presentes en el código de AndeanLogix del commit base).
- `pnpm test:infra`: 7 pruebas; `pnpm test:integration:safety`: 3 pruebas.
- `pnpm test:integration:fast`: frontend 2 archivos / 11 pruebas; backend 6 / 54.
- `pnpm test:integration` (`node infra/integration/run.mjs`): `passed` en 24 448 ms (`withinTarget: true`; presupuesto 180 s, objetivo 120 s; aprovisionamiento 3 196 ms), backend 65 pruebas y frontend 11.
- `pnpm build`: compilación completa correcta; última compilación del frontend con Vite en 23,75 s.
- Sintaxis Python: los archivos `app/main.py`, `app/eventos.py`, `app/modelos.py`, `app/configuracion.py` y las cuatro variantes de `app/vistas_trabajo.py` se extrajeron del proyecto visible y se compilaron con `python -m py_compile`, sin errores.
- Revisión visual manual local en el navegador sobre `http://localhost:5173`: VS Code de NubeAndina con raíz `NUBEANDINA-API`, iconos Python/Markdown, barra «Python»/«Markdown», panel «Modificar código» solo en `app/vistas_trabajo.py` y editor expandido sin panel en `README.md`; cambio visible de código al seleccionar Opción 4, estado «Hay cambios sin guardar.», comparación con «Ver cambios» y retorno con «Volver al código»; revisión comparativa con el VS Code de AndeanLogix (mismo panel oscuro, estilos y patrón de opciones); vista estrecha de 620 px con explorador, código y controles visibles mediante desplazamiento interno. No se verificó un segundo tema porque el caso usa una única superficie clara coherente.

Cobertura añadida: proyecto visible `NUBEANDINA-API` con siete archivos, ausencia de archivos y términos antiguos, símbolos Python y códigos de las cuatro opciones; panel lateral solo en el archivo editable y reutilización de `CaseVsCodeShell`/`AndeanLogix.module.css`; flujo seleccionar → guardar → aplicar desde Despliegue con estados y error de guardado; comportamiento del motor para O1–O4 con sesión válida, contexto ajeno o vencido, datos inválidos, efectos antes de validar, opciones pasivas legítimas e interrupción simulada con cambio parcial en O3 y conservación del estado en O4; compatibilidad histórica de revisiones `N0`–`N6`, rutas antiguas, sesiones sin `eventId`, instantáneas sin `serviceOperations` y entregas congeladas.

## Referencias de código

- Dominio y servidor: [model.ts](../../../packages/exercises/src/nubeandina/model.ts), [case.ts](../../../packages/exercises/src/nubeandina/case.ts).
- Datos de eventos y actividades: [events.ts](../../../apps/frontend/src/visual/features/nubeandina/data/events.ts).
- Tienda, revisión visible, motor, registros y solicitudes: [caseProgress.ts](../../../apps/frontend/src/visual/features/nubeandina/state/caseProgress.ts), [reviewView.ts](../../../apps/frontend/src/visual/features/nubeandina/state/reviewView.ts), [records.ts](../../../apps/frontend/src/visual/features/nubeandina/state/records.ts), [engine.ts](../../../apps/frontend/src/visual/features/nubeandina/engine.ts), [windowRequests.ts](../../../apps/frontend/src/visual/features/nubeandina/windowRequests.ts).
- Proyecto visible y editor: [project.ts](../../../apps/frontend/src/visual/features/nubeandina/data/project.ts), [NubeAndinaVsCodeWindow.tsx](../../../apps/frontend/src/visual/features/nubeandina/components/NubeAndinaVsCodeWindow.tsx), [VistaTrabajoEditor.tsx](../../../apps/frontend/src/visual/features/nubeandina/components/VistaTrabajoEditor.tsx).
- Interfaz: [NubeAndinaPartida.tsx](../../../apps/frontend/src/visual/features/nubeandina/components/NubeAndinaPartida.tsx), [NubeAndinaAppWindow.tsx](../../../apps/frontend/src/visual/features/nubeandina/components/NubeAndinaAppWindow.tsx), [NubeAndinaDespliegueWindow.tsx](../../../apps/frontend/src/visual/features/nubeandina/components/NubeAndinaDespliegueWindow.tsx), [NdRecordsView.tsx](../../../apps/frontend/src/visual/features/nubeandina/components/NdRecordsView.tsx), [NubeAndinaDespliegue.module.css](../../../apps/frontend/src/visual/features/nubeandina/styles/NubeAndinaDespliegue.module.css), [NubeAndinaVsCodeWindow.tsx](../../../apps/frontend/src/visual/features/nubeandina/components/NubeAndinaVsCodeWindow.tsx), [VistaTrabajoEditor.tsx](../../../apps/frontend/src/visual/features/nubeandina/components/VistaTrabajoEditor.tsx).
- Notificaciones y escritorio: [nubeAndinaNotifications.ts](../../../apps/frontend/src/visual/features/case-notifications/nubeAndinaNotifications.ts), [Dispositivos.tsx](../../../apps/frontend/src/visual/features/hardening-de-dispositivos/pages/Dispositivos.tsx).
