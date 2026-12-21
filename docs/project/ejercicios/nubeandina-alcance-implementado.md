# NubeAndina — alcance implementado

**Estado:** implementación local de las correcciones N01–N38 del caso `cwe-502-nubeandina` (catálogo 105, slug `nubeandina-sesiones-no-confiables`), con rediseño del portal de eventos y compatibilidad histórica para intentos guardados. Este documento describe el comportamiento verificable en el código y las validaciones ejecutadas; no sustituye la aprobación docente ni una revisión visual en navegador. La especificación de referencia es [`cwe-502-nubeandina.md`](./cwe-502-nubeandina.md).

## Identidad y versiones

- Forma `A`; se conservan `nubeandina-fixtures-1`, `nubeandina-verifier-1`, `nubeandina-rubric-1`, `nubeandina-flow-2` y `nubeandina-review-1`.
- Las cuatro condiciones internas de la revisión automática siguen existiendo para la batería (`ND_REVIEW_CONDITIONS`): configuración guardada, sesiones válidas, sesiones inválidas e interrupción de la restauración. La vista pública de Partida usa tres grupos acotados al trabajo del alumno.
- El modelo conserva la restauración sobre copias inertes, la verificación cerrada de S01–S09 y la batería docente existente.

## Escritorio y separación de aplicaciones

En el PC de NubeAndina el escritorio ofrece cinco aplicaciones con nombre accesible y título de ventana: **Correo**, **NubeAndina**, **Administración NubeAndina**, **Visual Studio Code** y **Despliegue**. Administración usa una silueta propia y Despliegue el icono compartido; las ventanas usan apertura, foco, minimización, restauración y barra de tareas del sistema existente.

`windowRequests.ts` encauza solicitudes anteriores: `samples` abre **Administración → Evidencias**, `records` abre **Administración → Registros**, `service` abre **Despliegue** y `sessions` abre **NubeAndina**. Se conservan las referencias a evidencias y el foco en la ventana solicitada. `serviceStatus` vive en el almacén compartido que consultan NubeAndina, Administración, Visual Studio Code, Despliegue y Partida.

## NubeAndina: portal de eventos y vistas de trabajo

La aplicación de trabajo conserva «NubeAndina» y «Gestión de eventos». No tiene barra de pestañas ni las vistas «Muestras recibidas», «Registros» o «Servicio», y ya no presenta «Mis sesiones», formularios de guardado con nombre ni botones «Guardar sesión»/«Retomar sesión».

- **Mis eventos:** encabezado «Mis eventos», texto «Consulta tus eventos y continúa organizando sus actividades.» y tres eventos con fecha, estado, lugar, resumen y acción «Abrir evento»: «Congreso de tecnología» (En preparación, 12 al 14 de noviembre de 2026), «Taller de seguridad digital» (Inscripciones abiertas, 5 de noviembre de 2026) y «Encuentro de innovación» (Borrador, 3 de diciembre de 2026). No muestra identidad de laboratorio, versión en uso, párrafo sobre org-7 ni términos internos de serialización o seguridad.
- **Espacio de trabajo del evento:** nombre, estado, fecha, lugar, resumen y acción «Volver a Mis eventos»; sección «Actividades del evento» con datos de ejemplo por área, filtro «Área» (Seguridad, Diseño, Infraestructura), selector «Resultados por página» (2, 3, 4, 5 y 10; si una vista recuperada usa otro entero admitido se añade a las opciones), contador «Mostrando X–Y de Z actividades», paginación Anterior/Siguiente y estado vacío. La lista visible cambia realmente con el filtro y el tamaño de página. El diseño se adapta a ventanas estrechas y conserva etiquetas, foco visible y regiones aria-live.
- **Guardado natural de la vista:** cada cambio de área o de resultados por página emite una sesión `WorkspaceSession` válida con `eventId` del evento, firma HMAC y filtros/preferencias, y la añade al expediente como versión. Las versiones se conservan para que las ejecuciones con referencia de sesión sigan siendo reproducibles. Las respuestas tardías de guardados anteriores no sustituyen una elección más reciente.
- **Recuperación al abrir un evento:** si el evento aún no tiene vista, se crea y guarda su vista inicial; después se ejecuta `restoreSession` mediante `executeNdSavedSession` con la revisión aplicada vigente y se registra la ejecución como operación propia. Una recuperación correcta aplica los filtros recuperados y, cuando ya existía una vista guardada, muestra «Continuaste donde dejaste tu trabajo.». Un rechazo o fallo técnico muestra «No se pudo recuperar tu vista de trabajo. Inténtalo de nuevo.», ofrece «Reintentar» y no presenta actividades ni filtros anteriores como recuperados. Un fallo de guardado muestra «No se pudo guardar tu vista de trabajo. Inténtalo de nuevo.» y permite reintentar.
- **Aislamiento y propiedad:** la búsqueda de la vista usa `eventId`, de modo que los filtros de un evento no se mezclan con los de otro. El propietario sigue siendo `org-7` y cualquier documento de otro propietario se rechaza según la política del caso.
- **Compatibilidad histórica:** las sesiones guardadas antiguas sin `eventId` no se asocian por suposición a ningún evento; permanecen en el expediente y en Registros como «Registro anterior al rediseño; sin evento asociado.». Los intentos y entregas previos no se reescriben.
- Las comprobaciones de Administración y los antecedentes no reemplazan el espacio de trabajo: solo las recuperaciones propias confirmadas al abrir un evento lo actualizan.
- Con el servicio detenido se muestra «El servicio está detenido. Puedes iniciarlo desde Despliegue.» y se bloquean «Abrir evento», los filtros y el guardado de la vista.

## Administración NubeAndina

Dispone de **Evidencias** y **Registros**.

### Evidencias

- Lista de evidencias con nombre comprensible y fecha; el visor se apila debajo en ventanas estrechas. Sin selección muestra «Selecciona una evidencia para ver qué ocurrió.».
- Los nombres visibles usan lenguaje de vistas de trabajo y eventos: «Vista de trabajo válida», «Vista de trabajo con otra área», «Vista de trabajo que declara cambios al recuperarse», «Vista de trabajo de otra organización», «Vista de trabajo con vigencia anterior», «Vista de trabajo extensa con nota larga» y «Vista de trabajo con autenticador de otro documento», además de «Solicitud con efecto de permisos» y «Copia con autenticador alterado».
- Al seleccionar una evidencia se muestra su **Resultado observado** según los efectos y el estado reales registrados: «Cambio de permisos observado», «Cambio de preferencias observado», «Error al recuperar la vista de trabajo» o «Vista de trabajo válida recuperada» cuando los datos lo sustentan; el nombre de la muestra no prueba un efecto por sí solo.
- La **Vista previa** es una proyección estática de los campos pertinentes con las áreas, plantillas y temas en español comprensible. «Datos técnicos» conserva la evidencia original, referencia, autenticador y datos para consulta autorizada; no hay decodificador interactivo ni editor de contenido serializado.
- **Comprobar restauración** trabaja siempre sobre una copia, con el texto «La comprobación se realiza sobre una copia de tu espacio.» junto al control. Ofrece tres contrastes benignos y cerrados:
  - **Recuperación de vista de trabajo legítima:** S01 sobre la revisión aplicada.
  - **Rechazo con el espacio intacto:** S06 (vista vencida, sin hooks ni efectos) para observar si el rechazo conserva el espacio.
  - **Interrupción benigna:** S02 con `faultAfterFirstField`, sin reproducir el efecto del incidente. Si la publicación es `staged`, el espacio permanece intacto y se muestra «El espacio conservó sus datos al interrumpirse la comprobación.»; con `eager` la interrupción deja un cambio parcial y se refleja en la evidencia.
- Cada contraste se registra como comprobación (`origin: 'student'`, sin `sessionRef`) y no como restauración aplicada al espacio de trabajo del organizador. La etiqueta visible es «Comprobación automática».

### Registros

- Cronología única de antecedentes, ejecuciones y vistas de trabajo guardadas, de la más reciente a la más antigua por fecha real, con desempate estable y entradas sin fecha al final. El scroll se abre al principio.
- Títulos legibles: «Vista de trabajo guardada», «Vista de trabajo recuperada», «Restauración rechazada», «Restauración interrumpida» o «No se pudo comprobar la restauración». Cada fila muestra fecha, nombre del evento o evidencia y resultado breve; no muestra ID, protocolo ni versión en la fila principal. Solo un detalle se expande a la vez. El detalle de una vista guardada indica su evento cuando lo tiene; si procede de una sesión antigua sin `eventId`, muestra «Registro anterior al rediseño; sin evento asociado.».
- Filtros: «Tipo de evento» como filtro principal, filtro «Evidencia» con nombres comprensibles, búsqueda con «Buscar evento o vista de trabajo» y sin «Todas las revisiones».
- El detalle de una ejecución antepone el resultado y la comparación legible: `NdStateGrid` usa «Área», «Resultados por página», «Plantilla», «Tema» y «Permisos del espacio»; muestra «Antes» y «Después» cuando aportan diferencia y «El espacio conservó sus datos y permisos.» cuando nada cambió. Los datos internos necesarios (hooks, entrada, traza, fecha UTC original) quedan dentro de «Datos técnicos». `NdExecutionView` titula «Resultado de la restauración» para operaciones de sesión y antecedentes, y «Resultado de la comprobación» para las pruebas.

## Visual Studio Code, guardado y Despliegue

- El editor se centra en `src/restore-session.ts`, con dos bloques distinguibles: **Datos que se restauran** («Revisa qué datos de la sesión puede recuperar el servicio.») y **Cuándo se aplican los cambios** («Revisa cuándo se actualiza el espacio de trabajo.»). Las opciones describen controles defensivos; la dependencia soportada queda en el bloque secundario «Dependencia del servicio» y actualizarla por sí sola no acredita una restauración segura. `session-policy.ts`, `session-types.ts`, `dependencies.lock` y el catálogo local permanecen como consulta.
- Estados del editor: «Hay cambios sin guardar.» mientras hay borrador; «Cambios guardados. Puedes ponerlos en uso desde Despliegue.» tras guardar; sin acción pendiente se omite el aviso. Se conservan «Guardar cambios», «Descartar borrador» y «Ver cambios»/«Volver al código». No hay «Aplicar cambios» ni numeración/historial de versiones como líneas permanentes.
- **Despliegue** muestra «Servicio de NubeAndina» con estado «En ejecución», «Detenido» o «Reiniciando…» e integra Iniciar, Detener y Reiniciar mediante el patrón compartido. Solo informa «El servicio ya usa los cambios guardados.» después de aplicar la revisión guardada; un fallo muestra «No se pudo reiniciar el servicio. Inténtalo de nuevo.» (o iniciar/detener). Un borrador sin guardar permanece como borrador aunque se opere el servicio. La aplicación, Administración, Visual Studio Code y Partida muestran «El servicio está detenido. Puedes iniciarlo desde Despliegue.» cuando corresponde.

## Partida, comprobación acotada y entrega

Partida conserva cinco actividades y usa los componentes compartidos `DeliverableNotesPanel` y `PresentedDeliverablePreview`, sin variante simplificada.

- **Encargo:** La introducción presenta a NubeAndina: «NubeAndina es una plataforma que ayuda a los organizadores a gestionar eventos y sus actividades. Al volver a un evento, el portal recupera la vista de trabajo que la persona estaba utilizando.». A continuación aparece el incidente: «El equipo de operaciones detectó cambios inesperados al recuperar algunas vistas de trabajo. Investiga qué ocurrió y corrige el problema sin impedir que los organizadores continúen trabajando en sus eventos.». En «Recursos del caso»: «En Correo está el aviso del incidente. En NubeAndina puedes abrir un evento y trabajar con sus actividades. Administración reúne las evidencias y los registros. Puedes editar el código en Visual Studio Code y poner los cambios en uso desde Despliegue.». La acción «Abrir Correo» abre la ventana y registra la lectura.
- **Investigación:** producto «Diagnóstico» con la pregunta «¿Qué ocurrió y en qué evidencia te apoyas?» y notas opcionales.
- **Intervención:** «Explica qué cambiaste y por qué.» y pie «Guarda los cambios en Visual Studio Code y ponlos en uso desde Despliegue.». Las notas son opcionales y operar el servicio no depende de escribir diagnóstico.
- **Comprobación:** muestra la instrucción «Abre un evento, cambia su vista de actividades, vuelve a Mis eventos y ábrelo de nuevo. Comprueba si se conservó la vista que elegiste.» y cinco grupos con `ReviewConditionsSection`: **Cambios en uso**, **Una vista de trabajo legítima se recupera correctamente**, **Recuperación de una vista legítima**, **Rechazo de datos no válidos sin cambios** y **Conservación del espacio ante una interrupción**. Identifica la vista que el alumno recuperó al abrir un evento con el cambio activo; si aún no lo hizo muestra la misma instrucción de uso legítimo. Un guardado pendiente no cuenta como aplicado y un intento sin borrador no es un éxito. Las tres propiedades de restauración se evalúan por separado sobre la revisión aplicada, de modo que una vista legítima correcta no marca como seguras el rechazo ni la interrupción. La actividad del simulador se etiqueta «Comprobación automática: …», incluido «El espacio conservó sus datos al interrumpirse la comprobación.» cuando se verifica. La desactualización usa «El servicio cambió después de la comprobación. Puedes comprobarlo de nuevo.» y el fallo del verificador «No se pudo realizar la comprobación. Inténtalo de nuevo.». Se conservan los resultados anteriores consultables.
- **Entrega:** `DeliverableNotesPanel` y `PresentedDeliverablePreview`; textos «Se guardarán tu diagnóstico, tu decisión, los cambios aplicados, tus comprobaciones y el informe. Después de entregar, podrás consultar tu trabajo.» y, con cambios pendientes, «Hay cambios guardados pendientes de aplicar. La entrega conservará los cambios que usa el servicio.». Si falta el recibo: «Tu informe está guardado. Falta confirmar la recepción.» y «Reintentar confirmación» sin crear una segunda entrega. Al confirmarse se muestra «Entrega recibida.» y la valoración queda pendiente del docente. Se conservan la entrega parcial y la vista de expedientes históricos.

El cierre `report` de `nubeandina-flow-2` conserva entregables, ejecuciones, revisiones y el recibo final; el servidor valida revisiones, ejecuciones reproducibles y no admite alteraciones. Los intentos históricos conservan los campos y bloqueos de su flujo.

## Correo y notificaciones

El correo conserva remitente, asunto, vista previa, párrafos, adjuntos y referencias del caso. `nubeAndinaNotifications.ts` emite los hechos durables del intento con deduplicación por hecho, revisión y recibo:

| Hecho | Título | Texto |
| --- | --- | --- |
| Aviso sin abrir | Nuevo mensaje de Operaciones | Operaciones dejó un aviso sobre cambios inesperados al recuperar vistas de trabajo. Puedes leerlo en Correo, en el PC de NubeAndina. |
| Aviso abierto | Aviso consultado | Ya abriste el mensaje. En Administración NubeAndina puedes revisar las evidencias y los registros. |
| Consulta de una evidencia del incidente | Herramientas del caso | Puedes comparar los registros del incidente con lo que ocurre al abrir un evento y recuperar su vista de trabajo. El código del servicio está en Visual Studio Code. |
| Cambio guardado pendiente | Cambios guardados | Tu cambio está guardado. Puedes ponerlo en uso desde Despliegue. |
| Cambio cargado por el servicio | Cambios en uso | El servicio ya usa tus cambios. Puedes volver a abrir un evento y comprobar si se conserva tu vista de trabajo. |
| Resultado técnico vigente sin incidencia | Resultado disponible | Revisa qué datos se conservaron y qué cambios observaste. Puedes usar ese resultado en tu informe. |
| Recibo final confirmado | Entrega recibida | Tu trabajo quedó guardado. La valoración queda pendiente del docente. |

Solo las evidencias del incidente (S03–S09) activan «Herramientas del caso»; seleccionar una sesión habitual S01/S02 no se presenta como comprensión del incidente. Guardar no se presenta como desplegar. Los avisos no abren herramientas ni marcan casillas, y los errores quedan junto a la acción. Se conservan `NUBEANDINA_RESOLVED_IDS` y los prefijos históricos; los avisos nuevos usan prefijos propios (`nd:change-saved:`, `nd:change-applied:`).

## Límites reales

- No se usa E2E ni Playwright; la cobertura es de dominio, tienda, componentes aislados e integración.
- El simulador modela restauraciones y efectos sobre datos inertes; no representa un servicio real, concurrencia ni autenticación de producción.
- Las vistas de evento se añaden como versiones de sesión (`NdSavedSession` con `eventId` opcional) para conservar la reproducción de ejecuciones con referencia de sesión. Las sesiones históricas sin `eventId` no se migran ni se asignan a un evento por suposición; siguen disponibles en Registros con una explicación explícita.
- El correlato del correo de incidente y del catálogo del escenario se adaptó a «vistas de trabajo»; el modelo y los documentos técnicos del proyecto conservan el término «sesión» porque describe el mecanismo investigado.
- La valoración del razonamiento y de la calidad narrativa sigue siendo docente.
- No existe un flujo «Pedir orientación» con registro de exposición para este caso; si se incorpora, debe seguir la guía de orientación, ayudas y evidencias.
- La revisión visual en navegador real y la validación remota de CI quedan pendientes.

## Verificación ejecutada

Fecha de ejecución: 2026-12-21. Comandos locales ejecutados sobre el árbol final (resultados locales; no CI remota, sin push ni merge):

- `pnpm exec biome check --write` sobre los archivos modificados y `pnpm lint`: 844 archivos, sin diagnósticos.
- `pnpm typecheck`: 5 paquetes, sin errores.
- `pnpm test:unit`: `@cybersim/scenario-contract` 4 archivos / 27 pruebas; `@cybersim/exercises` 15 / 241; `@cybersim/attempt-ledger` 3 / 30; backend 11 / 82; frontend 36 / 278.
- `pnpm test:components`: 36 archivos / 182 pruebas; 35 archivos y 179 pruebas pasan, incluidas todas las de NubeAndina. El archivo `andean-logix-partida.component.test.tsx` conserva 3 fallos ajenos a este cambio (`Actividad realizada` y mensajes no presentes en el código de AndeanLogix del commit base), ya observables sin modificar AndeanLogix.
- `pnpm test:infra`: 7 pruebas; `pnpm test:integration:safety`: 3 pruebas.
- `pnpm test:integration:fast`: frontend 2 archivos / 11 pruebas; backend 6 / 54.
- `pnpm test:integration` (`node infra/integration/run.mjs`): `passed` en 27 517 ms (`withinTarget: true`; presupuesto 180 s, objetivo 120 s; aprovisionamiento 3 403 ms), backend 65 pruebas y frontend 11.
- `pnpm build`: compilación completa correcta; Vite 19,49 s.
- Detector mecánico de Impeccable sobre la interfaz y estilos modificados: sin hallazgos tras retirar el borde lateral grueso del aviso heredado.

Cobertura añadida: portal «Mis eventos» con tres eventos y acción «Abrir evento» sin formulario de sesiones; espacio de trabajo con filtro de área, resultados por página y paginación efectivos; guardado por evento con `eventId`, recuperación real mediante `restoreSession` y revisión aplicada, aislamiento entre eventos y una respuesta tardía que no sobrescribe una elección reciente; fallo de recuperación y servicio detenido sin falso éxito; compatibilidad de sesiones históricas sin `eventId`; Administración con evidencias, registros y acciones de vista de trabajo; Partida con cinco grupos visibles que separan vista legítima, rechazo e interrupción; notificaciones y correo actualizados; documentación del caso.

## Referencias de código

- Dominio y servidor: [model.ts](../../../packages/exercises/src/nubeandina/model.ts), [case.ts](../../../packages/exercises/src/nubeandina/case.ts).
- Datos de eventos y actividades: [events.ts](../../../apps/frontend/src/visual/features/nubeandina/data/events.ts).
- Tienda, revisión visible, motor y solicitudes: [caseProgress.ts](../../../apps/frontend/src/visual/features/nubeandina/state/caseProgress.ts), [reviewView.ts](../../../apps/frontend/src/visual/features/nubeandina/state/reviewView.ts), [engine.ts](../../../apps/frontend/src/visual/features/nubeandina/engine.ts), [windowRequests.ts](../../../apps/frontend/src/visual/features/nubeandina/windowRequests.ts).
- Interfaz: [NubeAndinaPartida.tsx](../../../apps/frontend/src/visual/features/nubeandina/components/NubeAndinaPartida.tsx), [NubeAndinaAppWindow.tsx](../../../apps/frontend/src/visual/features/nubeandina/components/NubeAndinaAppWindow.tsx), [NubeAndinaAdministracionWindow.tsx](../../../apps/frontend/src/visual/features/nubeandina/components/NubeAndinaAdministracionWindow.tsx), [NubeAndinaVsCodeWindow.tsx](../../../apps/frontend/src/visual/features/nubeandina/components/NubeAndinaVsCodeWindow.tsx), [NubeAndinaDespliegueWindow.tsx](../../../apps/frontend/src/visual/features/nubeandina/components/NubeAndinaDespliegueWindow.tsx), [NdExecutionView.tsx](../../../apps/frontend/src/visual/features/nubeandina/components/NdExecutionView.tsx).
- Notificaciones y escritorio: [nubeAndinaNotifications.ts](../../../apps/frontend/src/visual/features/case-notifications/nubeAndinaNotifications.ts), [Dispositivos.tsx](../../../apps/frontend/src/visual/features/hardening-de-dispositivos/pages/Dispositivos.tsx).
