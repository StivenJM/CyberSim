# AndeanLogix — alcance implementado

**Estado:** implementación local de las correcciones A01–A38 del caso `cwe-306-andeanlogix` (catálogo 104, `andeanlogix-funciones-criticas`), con compatibilidad histórica para intentos guardados. Este documento describe el comportamiento verificable en el código y las validaciones ejecutadas; no sustituye la aprobación docente ni una revisión visual en navegador. La especificación de referencia es [`cwe-306-andeanlogix.md`](./cwe-306-andeanlogix.md).

## Identidad y versiones

- Forma `A`; se conservan `andeanlogix-fixtures-1`, `andeanlogix-verifier-1`, `andeanlogix-rubric-1` y `andeanlogix-flow-2`.
- `verifyAndeanLogix` conserva la batería docente existente. Las condiciones internas de la revisión automática siguen siendo cinco (`AL_REVIEW_CONDITIONS`): configuración guardada, permisos del panel, red del panel, trabajo autorizado y seguimiento público.
- Para intentos nuevos, `AL_CONFIG_INITIAL` fija las garantías internas: `maintenanceBypass: false`, `adminIngress: 'ops_only'`, `adminService: true`, `publicTracking: true`. La única decisión editable es `guard` (`ui_only`, `cancel_only`, `session_only`, `request_roles`, `server_roles`). El dominio y la lectura de configuraciones antiguas se conservan; una configuración histórica sigue evaluándose con sus propios valores.
- Desactivar el panel o el seguimiento no se presenta como éxito: `verifyAndeanLogix` y `evaluateAndeanLogixReview` exigen que las operaciones autorizadas y el seguimiento sigan funcionando.

## Escritorio y separación de aplicaciones

En el PC de AndeanLogix el escritorio ofrece seis aplicaciones con nombre accesible y título de ventana coherentes: **Correo**, **Portal AndeanLogix**, **Administración AndeanLogix**, **Visual Studio Code**, **Comprobaciones AndeanLogix** y **Despliegue**. Administración usa una silueta propia y Despliegue el icono compartido; las ventanas reutilizan apertura, foco, minimización, restauración y barra de tareas del sistema existente. El acceso está disponible desde el inicio de la partida.

`windowRequests.ts` encauza las solicitudes antiguas: `panel` y `expediente` del Portal abren **Administración → Envíos**; `config` abre **Visual Studio Code**; las solicitudes actuales abren el Portal en seguimiento, Administración en Envíos/Registros y Despliegue en el servicio. Se conservan las referencias de actividad y evidencias históricas.

## Portal público y Administración

### Portal AndeanLogix

El Portal contiene únicamente la experiencia pública de seguimiento: encabezado «Seguimiento de envíos», texto «Consulta el estado de tu envío.», campo «Número de envío», botón «Consultar seguimiento» y respuesta en el mismo bloque. No hay navegación de pestañas, subtítulo de laboratorio, datos administrativos ni resultado técnico. Un número no confirmado muestra «No encontramos ese envío. Revisa el número e inténtalo de nuevo.»; un fallo operativo muestra «No pudimos consultar el envío. Inténtalo de nuevo.». El resultado confirmado presenta el número y el estado del envío.

### Administración AndeanLogix

Dispone de dos vistas: **Envíos** y **Registros**.

- **Envíos.** Usa «Cuenta de trabajo», «Iniciar sesión», «Cerrar sesión» y «Sesión iniciada como {nombre}.». Antes de entrar muestra «Inicia sesión para gestionar envíos.». Una cuenta sin gestión muestra «Esta cuenta puede consultar envíos, pero no puede gestionarlos.» y no ofrece operaciones administrativas. Las acciones legítimas se muestran junto al envío correspondiente: Operaciones puede «Cambiar ruta» en SH-302 y «Cancelar envío» en SH-301; Soporte puede «Restablecer acceso» sobre DR-7 en la fila de SH-301. La reasignación confirmada que cambia la ruta muestra «Repartidor actualizado.»; las operaciones irreversibles piden confirmación explícita y cancelar el diálogo conserva el envío. Si el servicio está detenido se muestra «El servicio está detenido. Puedes iniciarlo desde Despliegue.» y las operaciones quedan bloqueadas.
- La ayuda **Permisos de Operaciones** presenta primero «Operación» y «Quién puede realizarla» y enuncia «Iniciar sesión identifica a la persona. El servicio comprueba qué operaciones tiene permitidas.». No muestra método, cuerpo ni receta de configuración.
- **Envíos del incidente** separa las cancelaciones históricas SH-299 y SH-300 con número, estado, ruta y repartidor; no existe una acción para reactivarlas.
- **Registros.** Combina el histórico y las ejecuciones del intento en una cronología única descendente por fecha real, con desempate estable y entradas sin fecha al final. Reinicia el scroll al entrar. Las cancelaciones históricas se traducen a «Envío cancelado» con el detalle «No consta una sesión iniciada para esta operación.» cuando corresponde; el inicio de sesión confirmado usa «Inicio de sesión registrado» y «Cuenta registrada». Cada fila muestra «Fecha y hora», «Qué ocurrió» y «Envío»; solo un detalle se expande a la vez y «Datos técnicos» conserva la línea original con UTC. No se muestran códigos de operación, JSON en cabecera, colores por evento ni la tabla cruda de sesiones.

## Comprobaciones AndeanLogix

La aplicación sustituye el constructor de peticiones por contrastes cerrados. Usa «Qué quieres comprobar» con «Seguimiento de un envío», «Operación autorizada» y «Restricción de una cuenta», y el botón «Comprobar». No existen editores de método, red, actor, cabeceras, cuerpo ni plantillas arbitrarias.

- **Seguimiento de un envío** consulta SH-301 por la red pública.
- **Operación autorizada** ejecuta la reasignación legítima de SH-302 con la cuenta de Operaciones.
- **Restricción de una cuenta** es un contraste cerrado: evalúa una reasignación sin efecto de una cuenta Cliente contra la ruta actual de SH-302. Si el control la deniega se informa «El acceso fue denegado.»; si el servicio vulnerable permite llegar al manejador se informa «El acceso no fue denegado.» y el espacio conservado, sin cambiar datos ni presentar la operación como autorizada.

Los resultados usan «Seguimiento disponible.», «La operación autorizada se completó.», «El acceso fue denegado.» o «No se pudo realizar la comprobación.» según la evidencia; una ejecución anterior a los últimos cambios muestra «Esta comprobación se hizo antes de los últimos cambios.». La comparación reemplaza los JSON visibles por cambios legibles (`Ruta anterior`/`Ruta asignada`, etc.), «El envío conservó su estado.» cuando no hubo modificación comprobada y una nota que aclara que la comprobación es sobre una copia y no modifica los envíos. Los datos originales permanecen en «Datos técnicos». El historial es único, con más reciente primero, «Ver resultado» y un solo estado vacío «Todavía no has hecho comprobaciones.».

## Visual Studio Code, guardado y Despliegue

- **Visual Studio Code.** `ServiceConfigEditor` vive en el editor como sección editable del archivo `src/routes.ts`; seleccionar una opción actualiza el borrador y el bloque de autorización visible. Título «Permisos para gestionar envíos», texto «Revisa qué comprobaciones hace el servicio antes de aceptar una operación interna.» y una frase con la opción seleccionada. Se retiraron las perillas de mantenimiento, red, panel y seguimiento; no se imprime un segundo snippet. El README ya no desvía a una configuración dentro del portal.
- **Estados.** «Hay cambios sin guardar.» mientras existe borrador; «Cambios guardados. Puedes ponerlos en uso desde Despliegue.» tras guardar; sin trabajo pendiente se omite el aviso. Se conservan «Guardar cambios», «Descartar borrador» y «Ver cambios»/«Volver al código» cuando hay diferencia real. No hay «Aplicar cambios» en el editor.
- **Despliegue.** Controla `serviceStatus` en el mismo almacén que consultan Portal, Administración, Comprobaciones y Partida. Ofrece «Iniciar», «Detener» y «Reiniciar» según el estado y muestra «En ejecución», «Detenido» o «Reiniciando…». Un borrador sin guardar se conserva al operar el servicio. El servicio solo usa el cambio guardado tras aplicar la revisión; entonces informa «El servicio ya usa los cambios guardados.». Un fallo usa «No se pudo reiniciar el servicio. Inténtalo de nuevo.» (o iniciar/detener según la acción) sin confirmar una aplicación que no ocurrió.
- Las aplicaciones muestran «El servicio está detenido. Puedes iniciarlo desde Despliegue.» cuando corresponde y bloquean sus operaciones.

## Partida, comprobación acotada y entrega

Partida conserva cinco actividades y usa los componentes compartidos `DeliverableNotesPanel` y `PresentedDeliverablePreview`, sin variante simplificada.

- **Encargo:** «Operaciones encontró dos envíos cancelados que no reconoce. Investiga qué ocurrió y comprueba que el personal autorizado y los clientes puedan seguir usando el servicio.». En «Recursos del caso»: «En Correo está el aviso. Administración reúne los envíos y registros. En Visual Studio Code puedes revisar el código y en Despliegue poner los cambios en uso.». Menciona una vez el acceso a Comprobaciones y su función.
- **Investigación:** producto «Diagnóstico» con la pregunta «¿Qué ocurrió y en qué evidencia te apoyas?» y notas opcionales.
- **Intervención:** texto «Explica qué decidiste cambiar y por qué.» y pie «Puedes editar en Visual Studio Code y poner los cambios en uso desde Despliegue.».
- **Comprobación:** muestra solo tres grupos con `ReviewConditionsSection`: **Cambios en uso**, **Permisos y trabajo de Operaciones** y **Seguimiento de envíos**. Un guardado pendiente no cuenta como aplicado. Si el alumno realizó una operación legítima o una consulta de seguimiento, se muestra su resultado; si el simulador ejecutó la batería, se etiqueta «Comprobación automática: …» y no se atribuye al alumno. Sin evidencia se muestra «Todavía no hay una comprobación con los cambios en uso.» y «Puedes consultar un envío en el Portal y probar una operación autorizada en Administración.». Si el servicio cambió después de comprobar: «El servicio cambió después de la comprobación. Puedes comprobarlo de nuevo.». Un fallo del instrumento muestra «No se pudo realizar la comprobación. Inténtalo de nuevo.». La nota de alcance aclara que la comprobación describe el comportamiento observado en los casos evaluados.
- **Entrega:** usa `DeliverableNotesPanel` y `PresentedDeliverablePreview`. Textos: «Se guardarán tu diagnóstico, tu decisión, los cambios aplicados, tus comprobaciones y el informe. Después de entregar, podrás consultar tu trabajo.» y, con cambios pendientes, «Hay cambios guardados pendientes de aplicar. La entrega conservará los cambios que usa el servicio.». El recibo se confirma con el servidor; si falta, «Tu informe está guardado. Falta confirmar la recepción.» y «Reintentar confirmación» sin crear una segunda entrega. Al recibirlo se muestra «Entrega recibida.» y se mantiene la valoración docente posterior. Una entrega parcial es presentable.

El cierre `report` del flujo `andeanlogix-flow-2` guarda diagnóstico, decisión, cambios aplicados, ejecuciones, revisiones y el recibo final; las técnicas históricas congeladas siguen pudiendo completar solo su informe. El servidor valida revisiones, ejecuciones reproducibles y no admite alteraciones.

## Correo y notificaciones

El correo conserva remitente, asunto, vista previa, párrafos y adjuntos históricos. `andeanLogixNotifications.ts` emite los hechos durables del intento con deduplicación por hecho, revisión y recibo:

| Hecho | Título | Texto |
| --- | --- | --- |
| Aviso sin abrir | Nuevo mensaje de Soporte | Soporte dejó un aviso sobre envíos cancelados. Puedes leerlo en Correo, en el PC de AndeanLogix. |
| Aviso abierto | Aviso consultado | Ya abriste el mensaje. En Administración AndeanLogix puedes revisar los envíos y sus registros. |
| Consulta de Envíos o Registros | Herramientas del caso | Puedes comparar lo que viste en Envíos con los registros. El código del servicio está en Visual Studio Code. |
| Cambio guardado pendiente | Cambios guardados | Tu cambio está guardado. Puedes ponerlo en uso desde Despliegue. |
| Cambio aplicado | Cambios en uso | El servicio ya usa tus cambios. Puedes revisar el seguimiento de un envío y probar una operación de Operaciones. |
| Resultado técnico vigente sin incidencia | Resultado disponible | Puedes revisar qué ocurrió en Comprobación y decidir qué resultados incluir en tu informe. |
| Recibo final confirmado | Entrega recibida | Tu trabajo quedó guardado. La valoración queda pendiente del docente. |

Los avisos naranjas orientan o piden una actuación; los verdes confirman hechos. Se evita orientación tardía cuando ya hubo avance, no se abren herramientas ni se marcan casillas automáticamente, y los errores quedan junto a la acción que los produjo. El guardado y la aplicación se identifican por revisión, el resultado por `reviewId` y la entrega por recibo. Se conservan `ANDEANLOGIX_RESOLVED_IDS` y los prefijos históricos; los avisos nuevos usan prefijos propios (`al:change-saved:`, `al:change-applied:`).

## Límites reales

- No se usa E2E ni Playwright; la cobertura es de dominio, tienda, componentes aislados e integración.
- El simulador evalúa propiedades y efectos del modelo; no representa un servidor HTTP real, concurrencia de red ni autenticación de producción.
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

Cobertura añadida: portal público sin datos internos, administración con Envíos/Registros y confirmaciones, comprobación cerrada de restricción sin mutación, edición en `src/routes.ts` y guardado sin aplicar, Despliegue con inicio/detención/reinicio y fallo, estados detenido y solo lectura, Partida con tres grupos y distinción entre evidencia del alumno y comprobación automática, textos literales de aviso y recibo, notificaciones por revisión/recibo y compatibilidad de prefijos históricos, y pruebas de dominio/tienda para configuraciones antiguas y cierre único.

## Referencias de código

- Dominio y servidor: [model.ts](../../../packages/exercises/src/andeanlogix/model.ts), [case.ts](../../../packages/exercises/src/andeanlogix/case.ts).
- Tienda, revisión visible y solicitudes: [caseProgress.ts](../../../apps/frontend/src/visual/features/andeanlogix/state/caseProgress.ts), [reviewView.ts](../../../apps/frontend/src/visual/features/andeanlogix/state/reviewView.ts), [windowRequests.ts](../../../apps/frontend/src/visual/features/andeanlogix/windowRequests.ts).
- Interfaz: [AndeanLogixPartida.tsx](../../../apps/frontend/src/visual/features/andeanlogix/components/AndeanLogixPartida.tsx), [AndeanLogixPortalWindow.tsx](../../../apps/frontend/src/visual/features/andeanlogix/components/AndeanLogixPortalWindow.tsx), [AndeanLogixAdministracionWindow.tsx](../../../apps/frontend/src/visual/features/andeanlogix/components/AndeanLogixAdministracionWindow.tsx), [AndeanLogixVsCodeWindow.tsx](../../../apps/frontend/src/visual/features/andeanlogix/components/AndeanLogixVsCodeWindow.tsx), [ServiceConfigEditor.tsx](../../../apps/frontend/src/visual/features/andeanlogix/components/ServiceConfigEditor.tsx), [AndeanLogixInspectorWindow.tsx](../../../apps/frontend/src/visual/features/andeanlogix/components/AndeanLogixInspectorWindow.tsx), [ExecutionResult.tsx](../../../apps/frontend/src/visual/features/andeanlogix/components/ExecutionResult.tsx), [AndeanLogixDespliegueWindow.tsx](../../../apps/frontend/src/visual/features/andeanlogix/components/AndeanLogixDespliegueWindow.tsx).
- Notificaciones y escritorio: [andeanLogixNotifications.ts](../../../apps/frontend/src/visual/features/case-notifications/andeanLogixNotifications.ts), [Dispositivos.tsx](../../../apps/frontend/src/visual/features/hardening-de-dispositivos/pages/Dispositivos.tsx).
