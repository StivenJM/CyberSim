# NubeAndina — alcance implementado

**Estado:** implementación local de las correcciones N01–N38 del caso `cwe-502-nubeandina` (catálogo 105, slug `nubeandina-sesiones-no-confiables`), con compatibilidad histórica para intentos guardados. Este documento describe el comportamiento verificable en el código y las validaciones ejecutadas; no sustituye la aprobación docente ni una revisión visual en navegador. La especificación de referencia es [`cwe-502-nubeandina.md`](./cwe-502-nubeandina.md).

## Identidad y versiones

- Forma `A`; se conservan `nubeandina-fixtures-1`, `nubeandina-verifier-1`, `nubeandina-rubric-1`, `nubeandina-flow-2` y `nubeandina-review-1`.
- Las cuatro condiciones internas de la revisión automática siguen existiendo para la batería (`ND_REVIEW_CONDITIONS`): configuración guardada, sesiones válidas, sesiones inválidas e interrupción de la restauración. La vista pública de Partida usa tres grupos acotados al trabajo del alumno.
- El modelo conserva la restauración sobre copias inertes, la verificación cerrada de S01–S09 y la batería docente existente.

## Escritorio y separación de aplicaciones

En el PC de NubeAndina el escritorio ofrece cinco aplicaciones con nombre accesible y título de ventana: **Correo**, **NubeAndina**, **Administración NubeAndina**, **Visual Studio Code** y **Despliegue**. Administración usa una silueta propia y Despliegue el icono compartido; las ventanas usan apertura, foco, minimización, restauración y barra de tareas del sistema existente.

`windowRequests.ts` encauza solicitudes anteriores: `samples` abre **Administración → Evidencias**, `records` abre **Administración → Registros**, `service` abre **Despliegue** y `sessions` abre **NubeAndina**. Se conservan las referencias a evidencias y el foco en la ventana solicitada. `serviceStatus` vive en el almacén compartido que consultan NubeAndina, Administración, Visual Studio Code, Despliegue y Partida.

## NubeAndina: sesiones propias

La aplicación de trabajo conserva «NubeAndina» y «Gestión de eventos». No tiene barra de pestañas ni las vistas «Muestras recibidas», «Registros» o «Servicio».

- **Encabezado:** «Mis sesiones» y «Guarda tu vista de trabajo para retomarla más tarde.»; sin identidad de laboratorio, versión en uso ni párrafo sobre org-7.
- **Listas:** sesiones precargadas y guardadas muestran nombre y preferencias con las etiquetas «Área», «Resultados por página», «Plantilla» y «Tema». No concatenan ID, propietario y preferencias ni muestran «Última restauración: sin registrar».
- **Guardar sesión:** texto «Dale un nombre a esta vista para retomarla después.», campo «Nombre de la sesión», preferencias existentes y botón «Guardar sesión». Al confirmarse muestra «Sesión guardada.» y añade la sesión a la lista. Los errores quedan junto al formulario. El doble envío se bloquea mientras se procesa.
- **Retomar sesión:** usa la revisión aplicada vigente. Una restauración válida muestra «Sesión retomada.» y el panel «Espacio de trabajo» con el nombre de la sesión y las preferencias recuperadas. Un rechazo muestra «No se pudo retomar esta sesión.» y el motivo comprensible cuando se conoce; un fallo técnico muestra «No se pudo retomar la sesión. Inténtalo de nuevo.». Una operación fallida conserva el espacio anterior y el formulario/selección para reintentar.
- Las comprobaciones de Administración y los antecedentes no reemplazan el panel de trabajo: solo las operaciones de sesión propias confirmadas lo actualizan.
- Con el servicio detenido se muestra «El servicio está detenido. Puedes iniciarlo desde Despliegue.» y se bloquean las acciones.

## Administración NubeAndina

Dispone de **Evidencias** y **Registros**.

### Evidencias

- Lista de evidencias con nombre comprensible y fecha; el visor se apila debajo en ventanas estrechas. Sin selección muestra «Selecciona una evidencia para ver qué ocurrió.».
- Al seleccionar una evidencia se muestra su **Resultado observado** según los efectos y el estado reales registrados: «Cambio de permisos observado», «Cambio de preferencias observado» o «Error al retomar la sesión» cuando los datos lo sustentan; el nombre de la muestra no prueba un efecto por sí solo.
- La **Vista previa** es una proyección estática de los campos pertinentes. «Datos técnicos» conserva la evidencia original, referencia, autenticador y datos para consulta autorizada; no hay decodificador interactivo ni editor de contenido serializado.
- **Comprobar restauración** trabaja siempre sobre una copia, con el texto «La comprobación se realiza sobre una copia de tu espacio.» junto al control. Ofrece tres contrastes benignos y cerrados:
  - **Recuperación de preferencias legítima:** S01 sobre la revisión aplicada.
  - **Rechazo con el espacio intacto:** S06 (sesión vencida, sin hooks ni efectos) para observar si el rechazo conserva el espacio.
  - **Interrupción benigna:** S02 con `faultAfterFirstField`, sin reproducir el efecto del incidente. Si la publicación es `staged`, el espacio permanece intacto y se muestra «El espacio conservó sus datos al interrumpirse la comprobación.»; con `eager` la interrupción deja un cambio parcial y se refleja en la evidencia.
- Cada contraste se registra como comprobación (`origin: 'student'`, sin `sessionRef`) y no como restauración aplicada al trabajo normal. La etiqueta visible es «Comprobación automática».

### Registros

- Cronología única de antecedentes, ejecuciones y sesiones guardadas, de la más reciente a la más antigua por fecha real, con desempate estable y entradas sin fecha al final. El scroll se abre al principio.
- Títulos legibles: «Sesión guardada», «Sesión retomada», «Restauración rechazada», «Restauración interrumpida» o «No se pudo comprobar la restauración». Cada fila muestra fecha, nombre de sesión o evidencia y resultado breve; no muestra ID, protocolo ni versión en la fila principal. Solo un detalle se expande a la vez.
- Filtros: «Tipo de evento» como filtro principal, filtro «Evidencia» con nombres comprensibles, búsqueda con «Buscar sesión o evento» y sin «Todas las revisiones».
- El detalle de una ejecución antepone el resultado y la comparación legible: `NdStateGrid` usa «Área», «Resultados por página», «Plantilla», «Tema» y «Permisos del espacio»; muestra «Antes» y «Después» cuando aportan diferencia y «El espacio conservó sus datos y permisos.» cuando nada cambió. Los datos internos necesarios (hooks, entrada, traza, fecha UTC original) quedan dentro de «Datos técnicos». `NdExecutionView` titula «Resultado de la restauración» para operaciones de sesión y antecedentes, y «Resultado de la comprobación» para las pruebas.

## Visual Studio Code, guardado y Despliegue

- El editor se centra en `src/restore-session.ts`, con dos bloques distinguibles: **Datos que se restauran** («Revisa qué datos de la sesión puede recuperar el servicio.») y **Cuándo se aplican los cambios** («Revisa cuándo se actualiza el espacio de trabajo.»). Las opciones describen controles defensivos; la dependencia soportada queda en el bloque secundario «Dependencia del servicio» y actualizarla por sí sola no acredita una restauración segura. `session-policy.ts`, `session-types.ts`, `dependencies.lock` y el catálogo local permanecen como consulta.
- Estados del editor: «Hay cambios sin guardar.» mientras hay borrador; «Cambios guardados. Puedes ponerlos en uso desde Despliegue.» tras guardar; sin acción pendiente se omite el aviso. Se conservan «Guardar cambios», «Descartar borrador» y «Ver cambios»/«Volver al código». No hay «Aplicar cambios» ni numeración/historial de versiones como líneas permanentes.
- **Despliegue** muestra «Servicio de NubeAndina» con estado «En ejecución», «Detenido» o «Reiniciando…» e integra Iniciar, Detener y Reiniciar mediante el patrón compartido. Solo informa «El servicio ya usa los cambios guardados.» después de aplicar la revisión guardada; un fallo muestra «No se pudo reiniciar el servicio. Inténtalo de nuevo.» (o iniciar/detener). Un borrador sin guardar permanece como borrador aunque se opere el servicio. La aplicación, Administración, Visual Studio Code y Partida muestran «El servicio está detenido. Puedes iniciarlo desde Despliegue.» cuando corresponde.

## Partida, comprobación acotada y entrega

Partida conserva cinco actividades y usa los componentes compartidos `DeliverableNotesPanel` y `PresentedDeliverablePreview`, sin variante simplificada.

- **Encargo:** La introducción presenta a NubeAndina como una plataforma de gestión de eventos y explica qué guardan y recuperan los organizadores en una sesión de trabajo. A continuación aparece el incidente: «Operaciones observó reinicios y cambios inesperados al retomar sesiones. Investiga qué ocurrió y recupera una forma confiable de retomar el trabajo guardado.». En «Recursos del caso»: «En Correo está el aviso. En NubeAndina puedes guardar y retomar sesiones. Administración reúne las evidencias y los registros. Puedes editar el código en Visual Studio Code y poner los cambios en uso desde Despliegue.». La acción «Abrir Correo» abre la ventana y registra la lectura.
- **Investigación:** producto «Diagnóstico» con la pregunta «¿Qué ocurrió y en qué evidencia te apoyas?» y notas opcionales.
- **Intervención:** «Explica qué cambiaste y por qué.» y pie «Guarda los cambios en Visual Studio Code y ponlos en uso desde Despliegue.». Las notas son opcionales y operar el servicio no depende de escribir diagnóstico.
- **Comprobación:** muestra solo tres grupos con `ReviewConditionsSection`: **Cambios en uso**, **Una sesión propia conserva sus datos** y **Comprobación de la restauración**. Identifica la sesión que el alumno retomó con el cambio activo; si aún no lo hizo muestra «Retoma una sesión de ejemplo en NubeAndina para ver qué datos recupera.». Un guardado pendiente no cuenta como aplicado y un intento sin borrador no es un éxito. La actividad del simulador se etiqueta «Comprobación automática: …», incluido «El espacio conservó sus datos al interrumpirse la comprobación.» cuando se verifica. La desactualización usa «El servicio cambió después de la comprobación. Puedes comprobarlo de nuevo.» y el fallo del verificador «No se pudo realizar la comprobación. Inténtalo de nuevo.». Se conservan los resultados anteriores consultables.
- **Entrega:** `DeliverableNotesPanel` y `PresentedDeliverablePreview`; textos «Se guardarán tu diagnóstico, tu decisión, los cambios aplicados, tus comprobaciones y el informe. Después de entregar, podrás consultar tu trabajo.» y, con cambios pendientes, «Hay cambios guardados pendientes de aplicar. La entrega conservará los cambios que usa el servicio.». Si falta el recibo: «Tu informe está guardado. Falta confirmar la recepción.» y «Reintentar confirmación» sin crear una segunda entrega. Al confirmarse se muestra «Entrega recibida.» y la valoración queda pendiente del docente. Se conservan la entrega parcial y la vista de expedientes históricos.

El cierre `report` de `nubeandina-flow-2` conserva entregables, ejecuciones, revisiones y el recibo final; el servidor valida revisiones, ejecuciones reproducibles y no admite alteraciones. Los intentos históricos conservan los campos y bloqueos de su flujo.

## Correo y notificaciones

El correo conserva remitente, asunto, vista previa, párrafos, adjuntos y referencias del caso. `nubeAndinaNotifications.ts` emite los hechos durables del intento con deduplicación por hecho, revisión y recibo:

| Hecho | Título | Texto |
| --- | --- | --- |
| Aviso sin abrir | Nuevo mensaje de Operaciones | Operaciones dejó un aviso sobre cambios inesperados al retomar sesiones. Puedes leerlo en Correo, en el PC de NubeAndina. |
| Aviso abierto | Aviso consultado | Ya abriste el mensaje. En Administración NubeAndina puedes revisar las evidencias y los registros. |
| Consulta de una evidencia del incidente | Herramientas del caso | Puedes comparar los registros del incidente con lo que ocurre al retomar una sesión propia. El código del servicio está en Visual Studio Code. |
| Cambio guardado pendiente | Cambios guardados | Tu cambio está guardado. Puedes ponerlo en uso desde Despliegue. |
| Cambio cargado por el servicio | Cambios en uso | El servicio ya usa tus cambios. Puedes retomar una sesión en NubeAndina y revisar qué ocurrió en Comprobación. |
| Resultado técnico vigente sin incidencia | Resultado disponible | Revisa qué datos se conservaron y qué cambios observaste. Puedes usar ese resultado en tu informe. |
| Recibo final confirmado | Entrega recibida | Tu trabajo quedó guardado. La valoración queda pendiente del docente. |

Solo las evidencias del incidente (S03–S09) activan «Herramientas del caso»; seleccionar una sesión habitual S01/S02 no se presenta como comprensión del incidente. Guardar no se presenta como desplegar. Los avisos no abren herramientas ni marcan casillas, y los errores quedan junto a la acción. Se conservan `NUBEANDINA_RESOLVED_IDS` y los prefijos históricos; los avisos nuevos usan prefijos propios (`nd:change-saved:`, `nd:change-applied:`).

## Límites reales

- No se usa E2E ni Playwright; la cobertura es de dominio, tienda, componentes aislados e integración.
- El simulador modela restauraciones y efectos sobre datos inertes; no representa un servicio real, concurrencia ni autenticación de producción.
- La valoración del razonamiento y de la calidad narrativa sigue siendo docente.
- No existe un flujo «Pedir orientación» con registro de exposición para este caso; si se incorpora, debe seguir la guía de orientación, ayudas y evidencias.
- La revisión visual en navegador real y la validación remota de CI quedan pendientes.

## Verificación ejecutada

Fecha de ejecución: 2026-12-18. Comandos locales ejecutados sobre el árbol final (resultados locales; no CI remota, sin push ni merge):

- `pnpm exec biome check --write` sobre los archivos modificados y `pnpm lint`: 843 archivos, sin diagnósticos.
- `pnpm typecheck`: 5 paquetes, sin errores.
- `pnpm test:unit`: `@cybersim/exercises` 15 archivos / 237 pruebas; `@cybersim/attempt-ledger` 3 / 30; backend 11 / 82; frontend 33 / 258.
- `pnpm test:components`: 37 archivos, 170 pruebas.
- `pnpm test:infra`: 7 pruebas; `pnpm test:integration:safety`: 3 pruebas.
- `pnpm test:integration:fast`: frontend 2 archivos / 10 pruebas; backend 6 / 52.
- `pnpm test:integration` (`node infra/integration/run.mjs`): `passed` en 25 475 ms (`withinTarget: true`; presupuesto 180 s, objetivo 120 s; aprovisionamiento 4 437 ms), backend 63 pruebas y frontend 10.
- `pnpm build`: compilación completa correcta; Vite 18,35 s.

Cobertura añadida: NubeAndina sin pestañas de servicios, guardado/retomado con nombre y panel de trabajo, bloqueo de doble envío, servicio detenido, Administración con evidencias y registros legibles, comprobaciones cerradas S01/S06/S02 sin reproducción del incidente, relación de la interrupción con `staged`/`eager`, editor centrado en `src/restore-session.ts` y estados de guardado, Despliegue con inicio/detención/reinicio y fallo, Partida con tres grupos y comprobación automática, textos literales y recibo, notificaciones por revisión/recibo y compatibilidad histórica.

## Referencias de código

- Dominio y servidor: [model.ts](../../../packages/exercises/src/nubeandina/model.ts), [case.ts](../../../packages/exercises/src/nubeandina/case.ts).
- Tienda, revisión visible, motor y solicitudes: [caseProgress.ts](../../../apps/frontend/src/visual/features/nubeandina/state/caseProgress.ts), [reviewView.ts](../../../apps/frontend/src/visual/features/nubeandina/state/reviewView.ts), [engine.ts](../../../apps/frontend/src/visual/features/nubeandina/engine.ts), [windowRequests.ts](../../../apps/frontend/src/visual/features/nubeandina/windowRequests.ts).
- Interfaz: [NubeAndinaPartida.tsx](../../../apps/frontend/src/visual/features/nubeandina/components/NubeAndinaPartida.tsx), [NubeAndinaAppWindow.tsx](../../../apps/frontend/src/visual/features/nubeandina/components/NubeAndinaAppWindow.tsx), [NubeAndinaAdministracionWindow.tsx](../../../apps/frontend/src/visual/features/nubeandina/components/NubeAndinaAdministracionWindow.tsx), [NubeAndinaVsCodeWindow.tsx](../../../apps/frontend/src/visual/features/nubeandina/components/NubeAndinaVsCodeWindow.tsx), [NubeAndinaDespliegueWindow.tsx](../../../apps/frontend/src/visual/features/nubeandina/components/NubeAndinaDespliegueWindow.tsx), [NdExecutionView.tsx](../../../apps/frontend/src/visual/features/nubeandina/components/NdExecutionView.tsx).
- Notificaciones y escritorio: [nubeAndinaNotifications.ts](../../../apps/frontend/src/visual/features/case-notifications/nubeAndinaNotifications.ts), [Dispositivos.tsx](../../../apps/frontend/src/visual/features/hardening-de-dispositivos/pages/Dispositivos.tsx).
