# AndeanLogix — alcance implementado

**Estado:** implementación local de las correcciones A01–A38 del caso `cwe-306-andeanlogix` (catálogo 104, `andeanlogix-funciones-criticas`), con compatibilidad histórica para intentos guardados. Este documento describe el comportamiento verificable en el código y las validaciones ejecutadas; no sustituye la aprobación docente ni una revisión visual en navegador. La especificación de referencia es [`cwe-306-andeanlogix.md`](./cwe-306-andeanlogix.md).

## Identidad y versiones

- Forma `A`; se conservan `andeanlogix-fixtures-1`, `andeanlogix-verifier-1` y `andeanlogix-rubric-1`. El flujo vigente es `andeanlogix-flow-3`; los intentos `andeanlogix-flow-2` y anteriores siguen abriéndose y cerrando con sus propias versiones y evidencias.
- `verifyAndeanLogix` conserva la batería docente existente. Las condiciones internas de la revisión automática siguen siendo cinco (`AL_REVIEW_CONDITIONS`): configuración guardada, permisos del panel, red del panel, trabajo autorizado y seguimiento público.
- Para intentos nuevos, `AL_CONFIG_INITIAL` fija las garantías internas: `maintenanceBypass: false`, `adminIngress: 'ops_only'`, `adminService: true`, `publicTracking: true`. La decisión editable ofrece cuatro alternativas (`session_only`, `ui_only`, `server_roles`, `cancel_only`). La representación interna conserva `request_roles` para revisiones históricas y las evalúa con sus propios valores. Los expedientes guardados con los códigos anteriores de repartidor se normalizan automáticamente a los nombres actuales.
- Desactivar el panel o el seguimiento no se presenta como éxito: `verifyAndeanLogix` y `evaluateAndeanLogixReview` exigen que las operaciones autorizadas y el seguimiento sigan funcionando.

## Escritorio y separación de aplicaciones

En el PC de AndeanLogix el escritorio ofrece cinco aplicaciones con nombre accesible y título de ventana coherentes: **Correo**, **Portal AndeanLogix**, **Administración AndeanLogix**, **Visual Studio Code** y **Despliegue**. Administración usa una silueta propia y Despliegue el icono compartido; las ventanas reutilizan apertura, foco, minimización, restauración y barra de tareas del sistema existente. El acceso está disponible desde el inicio de la partida.

`windowRequests.ts` encauza las solicitudes antiguas: `panel` y `expediente` del Portal abren **Administración → Envíos**; `config` abre **Visual Studio Code**; las referencias antiguas a Administración → Registros abren **Despliegue → Registros**; las solicitudes actuales abren el Portal en seguimiento, Administración en Envíos y Despliegue en Servicio, o directamente en Registros cuando corresponde. Se conservan los identificadores de actividad y evidencias históricas, con compatibilidad al leerlos.

## Portal público y Administración

### Portal AndeanLogix

El Portal contiene únicamente la experiencia pública de seguimiento: encabezado «Seguimiento de envíos», texto «Consulta el estado de tu envío.», campo «Número de envío», botón «Consultar seguimiento» y respuesta en el mismo bloque. Permite consultar los números de envío mostrados en Administración: SH-301, SH-302 y los históricos SH-299 y SH-300. No hay navegación de pestañas, subtítulo de laboratorio, datos administrativos ni resultado técnico. Un número no confirmado muestra «No encontramos ese envío. Revisa el número e inténtalo de nuevo.»; un fallo operativo muestra «No pudimos consultar el envío. Inténtalo de nuevo.». El resultado confirmado presenta el número y el estado del envío.

### Administración AndeanLogix

Sin sesión muestra una pantalla centrada con título «Administración AndeanLogix», texto «Inicia sesión con tu cuenta de trabajo para gestionar envíos.» y botón «Entrar con mi cuenta de trabajo». El acceso es un inicio de sesión corporativo simulado: la cuenta principal es Operaciones, asignada al estudiante, y Soporte dispone de una cuenta de trabajo diferenciada que conserva sus permisos. No existe selector «Cuenta de trabajo» dentro del panel ni acceso de Cliente. Antes de iniciar sesión se ocultan datos, pestañas y acciones; abrir un enlace directo a Envíos lleva primero al acceso.

Con sesión se muestran los envíos de trabajo, las acciones permitidas y la cuenta activa en el encabezado, con «Cerrar sesión» junto a la cuenta. Cerrar sesión limpia confirmaciones, errores y resultados, y vuelve al acceso; minimizar o cambiar de ventana no cierra la sesión y cada intento mantiene su propia sesión. Una operación iniciada antes de cerrar sesión no reabre el panel al terminar. Operaciones puede «Cambiar ruta» en SH-302 y «Cancelar envío» en SH-301; Soporte puede «Restablecer acceso» sobre Mateo Herrera en la fila de SH-301. La reasignación confirmada que cambia la ruta muestra «Repartidor actualizado.»; las operaciones irreversibles piden confirmación explícita y cancelar el diálogo conserva el envío. Si el servicio está detenido se muestra «El servicio está detenido. Puedes iniciarlo desde Despliegue.» y las operaciones quedan bloqueadas.

La ayuda **Política de acceso** describe «Lo que la empresa espera de cada cuenta.» con «Operación» y «Quién puede realizarla». La política y lo efectivamente registrado pueden discrepar durante la investigación. Se retiraron de Administración la vista «Registros» y la tabla «Envíos del incidente»; los envíos de trabajo pertenecen al panel y el expediente se consulta en Correo y Despliegue.

## Visual Studio Code, guardado y Despliegue

- **Visual Studio Code.** `ServiceConfigEditor` permite elegir una alternativa para `src/routes/admin.ts`. Cada alternativa muestra las comprobaciones aplicadas a las rutas, y «Ver cambios» compara el código en uso con el borrador o la revisión guardada. El proyecto separa rutas, autenticación, política de permisos, controladores y acceso a datos. El código es una representación del servicio simulado; la ejecución corresponde al modelo del ejercicio. Las revisiones históricas conservan su configuración y resultados originales.
- **Estados.** «Hay cambios sin guardar.» mientras existe borrador; «Cambios guardados. Puedes ponerlos en uso desde Despliegue.» tras guardar; sin trabajo pendiente se omite el aviso. Se conservan «Guardar cambios», «Descartar borrador» y «Ver cambios»/«Volver al código» cuando hay diferencia real. No hay «Aplicar cambios» en el editor.
- **Despliegue.** Tiene dos pestañas: **Servicio** (por defecto) y **Registros**. Servicio controla `serviceStatus` en el mismo almacén que consultan Portal, Administración y Partida. Ofrece «Iniciar», «Detener» y «Reiniciar» según el estado y muestra «En ejecución», «Detenido» o «Reiniciando…». Un borrador sin guardar se conserva al operar el servicio. El servicio solo usa el cambio guardado tras aplicar la revisión; entonces informa «El servicio ya usa los cambios guardados.». Un fallo usa «No se pudo reiniciar el servicio. Inténtalo de nuevo.» (o iniciar/detener según la acción) sin confirmar una aplicación que no ocurrió.
- **Registros.** Es un visor de solo lectura disponible aunque el servicio esté detenido y después de la entrega. Reutiliza una única fuente de cronología para Correo, Visual Studio Code y Despliegue. Muestra «Fecha y hora», «Qué ocurrió» y «Envío», ordena por fecha real descendente y abre un detalle a la vez. Las cancelaciones de SH-299 y SH-300 aparecen como «Envío cancelado»; su detalle muestra juntos «Resultado del servicio · Operación aceptada», «Estado registrado · Cancelado» y «Sesión asociada · Ninguna» cuando el evento registra ausencia explícita de sesión, o «Sin información de sesión» si falta el dato. No inventa estados anteriores. El inicio de sesión posterior es una fila independiente «Inicio de sesión registrado» con su hora y cuenta registrada. Los eventos de acciones del estudiante muestran la operación observada y la revisión aplicada que los produjo; expandir un registro solo lee evidencia y no ejecuta operaciones. «Datos técnicos» permanece plegado con la línea original y su hora UTC.
- Las aplicaciones muestran «El servicio está detenido. Puedes iniciarlo desde Despliegue.» cuando corresponde y bloquean sus operaciones.

## Partida, evidencias de funcionamiento y entrega

Partida conserva cinco actividades y usa los componentes compartidos `DeliverableNotesPanel` y `PresentedDeliverablePreview`, sin variante simplificada.

- **Encargo:** La introducción presenta a AndeanLogix como una empresa ecuatoriana de logística y explica para qué sirven el portal de clientes y el panel interno de Operaciones. A continuación aparece el incidente: «Operaciones encontró dos envíos cancelados que no reconoce. Investiga qué ocurrió y comprueba que el personal autorizado y los clientes puedan seguir usando el servicio.». En «Recursos del caso»: «En Correo está el aviso de Soporte. En Despliegue puedes consultar los registros del servicio y poner tus cambios en uso. En Visual Studio Code está el proyecto. Tu cuenta de Operaciones te permite gestionar envíos en Administración. El Portal muestra lo que puede consultar un cliente.».
- **Investigación:** producto «Diagnóstico» con la pregunta «¿Qué ocurrió y en qué evidencia te apoyas?» y notas opcionales.
- **Intervención:** texto «Explica qué decidiste cambiar y por qué.» y pie «Puedes editar en Visual Studio Code y poner los cambios en uso desde Despliegue.».
- **Comprobación:** «Comprobar intervención» ejecuta la revisión automática sobre la configuración aplicada. Se presentan tres condiciones: uso de los cambios guardados, protección de operaciones administrativas y continuidad del trabajo autorizado. Las pruebas se ejecutan sobre estados aislados y se distinguen de la actividad del estudiante, disponible en un apartado desplegable. Los resultados dejan de estar vigentes cuando cambia la revisión aplicada o la revisión guardada. Si el servidor rechaza el guardado, la comprobación permanece en el equipo y se informa del error con una opción de reintento. La recuperación tras recargar exige el mismo intento y que la revisión del servidor no haya cambiado. La entrega sigue siendo independiente de esta comprobación.
- **Entrega:** usa `DeliverableNotesPanel` y `PresentedDeliverablePreview`. Textos: «Se guardarán tu diagnóstico, tu decisión, la revisión en uso, tus evidencias y tu informe. Después de entregar podrás consultar tu trabajo.» y, con cambios pendientes, «Hay cambios guardados pendientes de aplicar. La entrega conservará los cambios que usa el servicio.». El recibo se confirma con el servidor; si falta, «Tu informe está guardado. Falta confirmar la recepción.» y «Reintentar confirmación» sin crear una segunda entrega. Al recibirlo se muestra «Entrega recibida.» y se mantiene la valoración docente posterior. Una entrega parcial es presentable, incluso con cero resultados del antiguo inspector.

El cierre `report` del flujo `andeanlogix-flow-3` guarda diagnóstico, decisión, revisión en uso, evidencias, ejecuciones, revisiones y el recibo final; los intentos `andeanlogix-flow-2` y las técnicas históricas congeladas siguen pudiendo cerrarse conservando sus propias versiones y evidencias. El servidor valida revisiones, ejecuciones reproducibles y no admite alteraciones.

## Correo y notificaciones

El correo conserva remitente, asunto, vista previa, párrafos y adjuntos históricos. El aviso indica que Operaciones no reconoce las cancelaciones, que todavía se desconoce quién las realizó y, con las horas vigentes del expediente, que a las 08:18 UTC Infraestructura limitó el acceso al servicio de administración a la red de Operaciones mientras el seguimiento de envíos para clientes sigue disponible. `andeanLogixNotifications.ts` emite los hechos durables del intento con deduplicación por hecho, revisión y recibo:

| Hecho | Título | Texto |
| --- | --- | --- |
| Aviso sin abrir | Nuevo mensaje de Soporte | Soporte informó de dos cancelaciones que Operaciones no reconoce. Puedes leer el aviso en Correo. |
| Aviso abierto | Aviso consultado | Ya abriste el aviso de Soporte. |
| Orientación tras abrir el aviso | Herramientas del caso | En Despliegue puedes consultar qué registró el servicio durante el incidente. |
| Cambio guardado pendiente | Cambios guardados | Tu cambio está guardado. Puedes ponerlo en uso desde Despliegue. |
| Cambio aplicado | Cambios en uso | El servicio ya usa los cambios guardados. |
| Recibo final confirmado | Entrega recibida | Entrega recibida. La valoración queda pendiente del docente. |

Los avisos naranjas orientan o piden una actuación; los verdes confirman hechos. Se evita orientación tardía cuando ya hubo avance, no se abren herramientas ni se marcan casillas automáticamente, y los errores quedan junto a la acción que los produjo. Se retiraron los avisos que remitían a la ventana eliminada, anunciaban el resultado de la batería o sugerían la causa del incidente. Se conservan `ANDEANLOGIX_RESOLVED_IDS` y los prefijos históricos; los avisos nuevos usan prefijos propios (`al:change-saved:`, `al:change-applied:`).

## Límites reales

- No se usa E2E ni Playwright; la cobertura es de dominio, tienda, componentes aislados e integración.
- El simulador evalúa propiedades y efectos del modelo; no representa un servidor HTTP real, concurrencia de red ni autenticación de producción.
- La valoración del razonamiento y de la calidad narrativa sigue siendo docente.
- No existe un flujo «Pedir orientación» con registro de exposición para este caso; si se incorpora, debe seguir la guía de orientación, ayudas y evidencias.
- Las revisiones históricas conservan sus configuraciones y evidencias. El editor presenta una representación reconstruida con la estructura actual, por lo que no reproduce literalmente los archivos que se mostraron antes del rediseño.
- La revisión visual en navegador real y la validación remota de CI quedan pendientes.

## Verificación ejecutada

Fecha de ejecución: 2026-12-18. Comandos locales ejecutados sobre el árbol final (resultados locales; no CI remota, sin push ni merge):

- `pnpm exec biome check --write` sobre los archivos modificados y `pnpm lint`: 841 archivos, sin diagnósticos.
- `pnpm typecheck`: 5 paquetes, sin errores.
- `pnpm test:unit`: `@cybersim/scenario-contract` 4 archivos / 27 pruebas; `@cybersim/exercises` 15 archivos / 240 pruebas; `@cybersim/attempt-ledger` 3 / 30; backend 11 / 82; frontend 34 / 261.
- `pnpm test:components`: 36 archivos, 174 pruebas.
- `pnpm test:infra`: 7 pruebas; `pnpm test:integration:safety`: 3 pruebas.
- `pnpm test:integration:fast`: frontend 2 archivos / 10 pruebas; backend 6 archivos / 53 pruebas.
- `pnpm test:integration` (`node infra/integration/run.mjs`): `passed` en 34 569 ms (`withinTarget: true`; presupuesto 180 s, objetivo 120 s; aprovisionamiento 5 921 ms), backend 9 archivos / 64 pruebas y frontend 2 archivos / 10 pruebas.
- `pnpm build`: compilación completa correcta; Vite 15,43 s.

Cobertura añadida: acceso corporativo simulado de Administración con sesión por intento, cierre y limpieza, ausencia de Cliente y de las vistas retiradas; Registros de solo lectura en Despliegue con hechos de sesión, revisión asociada y acceso aun con el servicio detenido o entregado; redirección de solicitudes antiguas de Administración → Registros; correo versionado con párrafo de contención; Partida con Evidencias de funcionamiento separando servicio, Administración y Portal; entrega parcial sin resultados del inspector retirado; Portal con seguimiento de envíos vigentes e históricos; y compatibilidad de snapshots antiguos y flujos `flow-2`/`flow-3`.

## Referencias de código

- Dominio y servidor: [model.ts](../../../packages/exercises/src/andeanlogix/model.ts), [case.ts](../../../packages/exercises/src/andeanlogix/case.ts).
- Tienda, revisión visible y solicitudes: [caseProgress.ts](../../../apps/frontend/src/visual/features/andeanlogix/state/caseProgress.ts), [reviewView.ts](../../../apps/frontend/src/visual/features/andeanlogix/state/reviewView.ts), [windowRequests.ts](../../../apps/frontend/src/visual/features/andeanlogix/windowRequests.ts).
- Interfaz: [AndeanLogixPartida.tsx](../../../apps/frontend/src/visual/features/andeanlogix/components/AndeanLogixPartida.tsx), [AndeanLogixPortalWindow.tsx](../../../apps/frontend/src/visual/features/andeanlogix/components/AndeanLogixPortalWindow.tsx), [AndeanLogixAdministracionWindow.tsx](../../../apps/frontend/src/visual/features/andeanlogix/components/AndeanLogixAdministracionWindow.tsx), [AndeanLogixVsCodeWindow.tsx](../../../apps/frontend/src/visual/features/andeanlogix/components/AndeanLogixVsCodeWindow.tsx), [ServiceConfigEditor.tsx](../../../apps/frontend/src/visual/features/andeanlogix/components/ServiceConfigEditor.tsx), [AndeanLogixDespliegueWindow.tsx](../../../apps/frontend/src/visual/features/andeanlogix/components/AndeanLogixDespliegueWindow.tsx).
- Notificaciones y escritorio: [andeanLogixNotifications.ts](../../../apps/frontend/src/visual/features/case-notifications/andeanLogixNotifications.ts), [Dispositivos.tsx](../../../apps/frontend/src/visual/features/hardening-de-dispositivos/pages/Dispositivos.tsx).
