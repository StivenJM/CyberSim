# NubeAndina — alcance implementado (rediseño pickle P1–P4)

**Estado:** implementación local del caso `cwe-502-nubeandina` (catálogo 105, slug `nubeandina-sesiones-no-confiables`) con el rediseño de deserialización insegura mediante `pickle.loads`, perfil nuevo `P1`–`P4` y compatibilidad explícita con intentos históricos. Este documento describe el comportamiento verificable en el código; la valoración del razonamiento y de la calidad narrativa sigue siendo docente. La especificación de referencia es [`cwe-502-nubeandina.md`](./cwe-502-nubeandina.md).

## Identidad y versiones

- Perfil nuevo:
  - Flujo: `nubeandina-flow-3`.
  - Fixtures: `nubeandina-fixtures-2`.
  - Comprobación: `nubeandina-review-2`.
  - Verificador: `nubeandina-verifier-2`.
  - Alternativas internas: `P1`, `P2`, `P3`, `P4` (no reutilizan `O1`–`O4`).
- Intentos nuevos: `createNubeAndinaCaseState()` crea `appliedRevision` `R0` con `diff: 'P1'`, `seedReady: true` y un registro aditivo `incidentLog` con los cuatro antecedentes fijos del incidente.
- Perfil histórico conservado sin reasignación destructiva: `nubeandina-flow-2`, `nubeandina-fixtures-1`, `nubeandina-review-1`, `nubeandina-verifier-1`; revisiones visibles `O1`–`O4` y `N0`–`N6`; revisión inicial histórica `R0` con `diff: 'N0'` sigue resolviéndose y cerrándose con sus versiones originales.
- El servidor acepta los dos pares de versiones de NubeAndina mediante despacho explícito y rechaza versiones mixtas o desconocidas con `CASE_VERSION_MISMATCH`.
- El manifiesto publicado `nubeandina-sesiones-no-confiables` usa la revisión 2 para incluir la nueva descripción de la fase Comprobación; la revisión 1 histórica permanece almacenada con su hash original y no se reescriben intentos ni evidencias.

## Datos fijos del incidente

- Empresa y servicio: NubeAndina, API de gestión de eventos.
- Evento afectado: `EVT-204` (evento visible «Congreso de tecnología», con código `EVT-204`).
- Cuenta afectada: `organizador@empresa.ec`.
- Rol anterior: `organizador`; rol posterior: `administrador`.
- Cuenta ejecutora registrada: servicio de NubeAndina.
- Fecha: 20 de octubre de 2026. Solicitud: 09:20:14 UTC; cambio de rol: 09:20:15 UTC; error de la solicitud: 09:20:16 UTC.
- Material conservado: «Vista guardada del incidente» — «Datos recibidos al recuperar la vista de trabajo del evento EVT-204.». Se identifica como muestra codificada del simulador; no es un objeto pickle real ni se ejecuta.
- Contexto de servicio: cuenta `nubeandina-api`, acceso a datos «lectura de eventos y actualización de datos de usuarios». Es un dato consultable del material, no una acción editable en VS Code.
- La identidad de quien alteró la vista es no determinada; el escenario no la atribuye.

## Correo

- Remitente: «Camila Torres · Operaciones». Asunto: «Cambio de permisos al abrir un evento». Vista previa: «Se registró un cambio de rol que Operaciones no reconoce.».
- Cuerpo exacto con los cinco párrafos del encargo (saludo, descripción del cambio, contexto de recuperación de vista, solicitud de investigación y cierre «Gracias, / Equipo de Operaciones»).
- Adjuntos: `Resumen de operaciones.txt` (referencia histórica `resumen-operaciones` conservada, texto exacto del encargo), `Vista guardada del incidente` (`vista-incidente`) y `Contexto del servicio.txt` (`contexto-servicio`). Se conserva el identificador del correo incidente y del adjunto de resumen usados por intentos anteriores.
- Se conserva el correo secundario de agenda.

## Registros de Despliegue

La pantalla Registros mantiene su orden, filtros, búsqueda y detalle expandido. `incidentLog` aporta cuatro antecedentes nuevos:

| Hora UTC | Título | Resultado visible | Detalle |
|---|---|---|---|
| 09:20:14 | Apertura de evento | Solicitud recibida | Se recibió una solicitud para abrir el evento EVT-204. |
| 09:20:14 | Recuperación de vista | En proceso | El servicio inició la recuperación de la vista de trabajo guardada. |
| 09:20:15 | Cambio de permisos | Cambio registrado | La cuenta organizador@empresa.ec pasó del rol organizador al rol administrador. |
| 09:20:16 | Recuperación de vista | Error | La solicitud terminó con un error después del cambio de permisos. |

El detalle expandido del registro «Cambio de permisos» muestra: Cuenta afectada `organizador@empresa.ec`, Rol anterior `organizador`, Nuevo rol `administrador`, Cambio realizado por `servicio de NubeAndina`, Operación relacionada `apertura del evento EVT-204`.

Las ejecuciones de los perfiles nuevos con efecto `role_change` se muestran como «Cambio de permisos»; los registros históricos conservan sus propios datos y títulos. Las instantáneas históricas sin `incidentLog` se normalizan a `[]` sin reescribir su significado.

## Proyecto visible y opciones de código

Árbol visible `NUBEANDINA-API`:

```text
NUBEANDINA-API
├── README.md
└── app
    ├── main.py
    ├── vistas_trabajo.py
    ├── modelos.py
    └── usuarios.py
```

- `README.md`, `app/main.py`, `app/modelos.py` y `app/usuarios.py` tienen el contenido exacto solicitado; `app/main.py` importa `app.vistas_trabajo` (archivo visible) y `usuarios.py` representa la operación legítima `buscar_usuario`/`cambiar_rol` sin llamarla desde `recuperar_vista`.
- Archivo editable único: `app/vistas_trabajo.py`, seleccionado al entrar en VS Code; `recuperar_vista` aparece en las primeras líneas de las cuatro opciones.
- No aparecen en el código visible nuevo `RestoreHook`, `role_admin`, `effects`, `GUARD`, nombres internos del simulador, comentarios sobre corrección/vulnerabilidad ni funciones artificiales.
- El panel «Modificar código» muestra «Selecciona una opción para actualizar el archivo.» y la leyenda «Opciones de código» con exactamente «Opción 1»–«Opción 4». El código es una representación de lectura; CyberSim no ejecuta Python ni pickle.

Contenido de las opciones (representación en `packages/exercises/src/nubeandina/pickle.ts`):

- **Opción 1 (`P1`)**: `base64.b64decode`, `pickle.loads(datos)` y extracción directa de `area`, `resultados_por_pagina`, `plantilla`, `tema`.
- **Opción 2 (`P2`)**: igual que P1 más comprobación posterior `isinstance(vista, dict)`; la carga ocurre antes de la comprobación.
- **Opción 3 (`P3`)**: `json.loads(datos.decode("utf-8"))` y extracción directa sin validar reglas del portal.
- **Opción 4 (`P4`)**: `json.loads`, `isinstance(vista, dict)`, conjuntos permitidos de área/plantilla/tema y comprobación `type(resultados) is not int or not 1 <= resultados <= 50` (rechaza booleanos).

## Modelo de muestras inertes y matriz de comportamiento

Las muestras se identifican por fixtures internos con payload Base64 inerte; nunca se ejecuta pickle ni código real. La muestra del incidente tiene identificador interno `ND-PICKLE-INCIDENTE` y payload de simulador; se reconoce por igualdad exacta del payload de prueba, no por palabras contenidas en una entrada arbitraria.

Fixture internos del perfil nuevo: vista válida A (`security/20/basic/dark`), vista válida B (`design/10/report/light`), incidente, área no admitida (`otra/20/basic/dark`), cantidad 500, cantidad booleana `true`, campo faltante, cantidad 0, cantidad negativa, plantilla no admitida, tema no admitido y entrada malformada.

- **P1**: recupera vistas válidas del formato inicial. Ante el incidente registra el cambio de rol simulado (`role_change`, `organizador`→`administrador`) durante la carga y termina rechazando la solicitud con el efecto conservado (`partial: true`).
- **P2**: igual efecto ante el incidente; el rechazo posterior no borra el efecto y la comprobación de protección falla aunque la solicitud termine rechazada.
- **P3**: recupera vistas JSON válidas; rechaza el incidente pickle y las entradas malformadas sin efecto; acepta valores fuera de las reglas (área `otra`, cantidad 500, booleano `true`) porque el código mostrado no los valida.
- **P4**: recupera vistas JSON válidas conservando los cuatro valores; rechaza el incidente pickle, área/plantilla/tema no admitidos, cantidad 0/negativa/>50, cantidad booleana, campo faltante y entrada malformada sin efectos ni cambios parciales.
- En los cuatro casos el servicio detenido impide operar; un fallo del simulador se distingue como incidencia; las pruebas usan copias aisladas del estado.

Verificación automática del perfil nuevo (`verifyProfile3`): `NA-P-B1`/`NA-P-B2` (dos vistas válidas) y `NA-P-Q1` (muestra del incidente sin efectos) / `NA-P-Q2` (preferencias fuera de reglas rechazadas). P4 cumple B y Q; P1/P2 fallan Q1; P3 falla Q2.

## Portal y transición de formato

- El portal «Mis eventos» conserva los tres eventos y sus actividades. El primer evento expone el código `EVT-204` y su vista inicial por defecto es `security/20/basic/dark`.
- Las preferencias se guardan como `NdSavedSession` con formato según la revisión aplicada:
  - P1/P2: formato `pickle` simulado (payload inerte `ND-SIM-PICKLE|vista:v1|...`).
  - P3/P4: formato `json` (JSON UTF-8 de los cuatro campos, Base64 para transporte).
  - Revisiones históricas: formato `workspace` original con HMAC, sin reinterpretación.
- Al abrir un evento se recupera la vista con la revisión aplicada, no con el borrador. El formato persistido corresponde a la revisión aplicada.
- Una vista pickle anterior con revisión JSON no se convierte con `pickle.loads`: la ejecución se rechaza con motivo `legacy_format`, el portal muestra «La vista guardada usa un formato anterior. Vuelve a guardar tus preferencias.», restablece los valores predeterminados del evento y no afirma haber recuperado las preferencias antiguas. Al guardar de nuevo se emite una vista JSON y se recupera con la revisión aplicada.
- Un borrador no altera el comportamiento del servicio; iniciar o reiniciar desde Despliegue aplica la revisión guardada. Los textos de estado son «Hay cambios sin guardar.», «Cambios guardados. Puedes ponerlos en uso desde Despliegue.» y «El servicio ya usa los cambios guardados.».
- «Ver cambios» compara el código de la revisión aplicada con el del borrador o revisión guardada mostrada; las líneas retiradas se muestran como `removed` y las agregadas como `added` (por ejemplo, `import pickle` retirado, `import json`, `json.loads` y validaciones agregados). «Volver al código» restaura la vista normal. Sin diferencias no se muestra comparación.

## Fase de Comprobación

- Nombre «Comprobación», descripción «Revisa cómo responde el servicio con los cambios que están en uso.», botón «Comprobar intervención».
- Tres condiciones visibles exactas:
  1. «El servicio usa los cambios guardados».
  2. «Las vistas recibidas se procesan sin efectos indebidos».
  3. «Las vistas válidas siguen funcionando».
- Antes de comprobar las tres aparecen como «Sin comprobar». Si el servicio está detenido se muestra «El servicio está detenido. Puedes iniciarlo desde Despliegue.», el botón queda bloqueado y el almacén rechaza `run_intervention_review` sin registrar revisión.
- Condición 1: cumple con servicio en ejecución y configuración guardada igual a la aplicada. Resúmenes: «El servicio está en ejecución y usa la configuración inicial.» (R0), «El servicio ya usa los cambios guardados.» (cambio aplicado) y «Hay cambios guardados que el servicio todavía no está usando.» (cambio guardado pendiente).
- Condición 2: comprueba muestra del incidente sin cambio de rol y preferencias fuera de reglas rechazadas (incluye reglas de P4: área, plantilla, tema, rango y booleano). Cumple: «Las entradas comprobadas se procesaron sin cambios de permisos y con las reglas de preferencias esperadas.». No cumple: «Al menos una entrada produjo un efecto indebido o se aceptó fuera de las reglas.».
- Condición 3: comprueba las dos vistas válidas con sus cuatro valores. Cumple: «Las vistas válidas conservaron sus preferencias.». No cumple: «Al menos una vista válida no pudo recuperarse correctamente.».
- P1/P2 no cumplen condición 2 por efecto de rol; P3 no la cumple por aceptar valores fuera de reglas; P4 cumple las tres condiciones con la revisión aplicada.
- Tras guardar o aplicar otra revisión, la comprobación anterior queda desactualizada: «Hay cambios desde la última comprobación. Vuelve a comprobar la intervención.» y las condiciones vuelven a «Sin comprobar».
- Un fallo del simulador se registra como incidencia con resumen «No se pudo comprobar esta condición por un fallo del simulador.» y se muestra «No se pudo realizar la comprobación. Inténtalo de nuevo.» como incidencia/Sin comprobar, nunca como «No cumple».
- La entrega permanece separada de la comprobación.

## Notificaciones

Perfil nuevo con deduplicación por hechos:

| Momento | Título | Texto |
|---|---|---|
| Aviso sin abrir | Nuevo mensaje de Operaciones | Operaciones informó de un cambio de permisos. Puedes leer el aviso en Correo. |
| Aviso abierto | Aviso consultado | Ya abriste el mensaje de Operaciones. |
| Orientación posterior a la lectura sin avance propio | Registros del servicio | En Despliegue puedes consultar los registros relacionados con el incidente. |
| Cambio guardado | Cambios guardados | Los cambios están guardados. Puedes ponerlos en uso desde Despliegue. |
| Revisión aplicada | Cambios en uso | El servicio ya usa los cambios guardados. |
| Entrega confirmada | Entrega recibida | Entrega recibida. La valoración queda pendiente del docente. |

Las confirmaciones dependen del hecho real y del recibo; no revelan la causa ni la opción correcta. Los textos históricos se conservan para revisiones antiguas.

## Persistencia, servidor y compatibilidad

- `prepareNubeAndinaSnapshot` despacha las revisiones del perfil nuevo al verificador nuevo (`verifyProfile3`, `evaluateProfile3Review`) y las revisiones históricas al motor anterior; no cruza evidencia antigua con el evaluador nuevo.
- Las revisiones automáticas guardan `verifierVersion`/`dataVersion` del perfil correspondiente y se validan contrastando estado y firma de configuración; una revisión o ejecución alterada se rechaza con 422.
- El cierre de una entrega nueva usa las versiones `nubeandina-flow-3`/`review-2`/`fixtures-2`/`verifier-2`; el cierre histórico conserva `flow-2`/`review-1`/`fixtures-1`/`verifier-1`. `attempt-ledger` admite ambos flujos para cierre directo.
- Las instantáneas históricas sin `incidentLog` se normalizan a `[]`; las sesiones guardadas antiguas sin `eventId` permanecen como registros sin evento asociado; los documentos, revisiones y evidencias históricos conservan sus identificadores.
- Las rutas antiguas se mapean explícitamente en `ND_LEGACY_FILE_PATHS`/`ndCompatibleFilePath` sin borrar anotaciones históricas. Las opciones nuevas `ndInitialOption` solo reconocen `P1`–`P4`; una revisión histórica no selecciona ninguna opción nueva y muestra un aviso de revisión histórica.

## Límites reales

- No se usa E2E, Playwright, Cypress, Selenium, Puppeteer, automatización de navegador ni WebGL real en pruebas. El nivel máximo es integración.
- El simulador modela deserialización y efectos sobre datos inertes; no ejecuta Python, pickle ni código de muestras.
- Las pruebas no modifican cuentas, permisos ni datos reales de CyberSim.
- La validación remota de CI, la revisión visual manual actualizada y la valoración docente quedan pendientes.

## Verificación ejecutada

Fecha de ejecución: 2026-12-21. Resultados locales; sin push ni merge:

- `pnpm lint`: 851 archivos, sin diagnósticos.
- `pnpm typecheck`: 5 paquetes, sin errores.
- `pnpm test:unit`: `@cybersim/scenario-contract` 4 archivos / 27 pruebas; `@cybersim/exercises` 16 / 255; `@cybersim/attempt-ledger` 3 / 30; backend 11 / 82; frontend 39 / 293.
- `pnpm test:components`: 37 archivos / 196 pruebas; 36 archivos y 193 pruebas pasan, incluidas todas las pruebas de NubeAndina (editor, portal, Partida, Despliegue y escritorio). `andean-logix-partida.component.test.tsx` conserva 3 fallos ajenos a este cambio (`Actividad realizada` y `Comprobación automática sobre la revisión R1`, en archivos de AndeanLogix sin modificaciones en esta tarea).
- `pnpm test:infra`: 7 pruebas; `pnpm test:integration:safety`: 3 pruebas.
- `pnpm test:integration` (`node infra/integration/run.mjs`): `passed` en 24 071 ms (`withinTarget: true`; presupuesto 180 s, objetivo 120 s); backend 9 archivos / 66 pruebas y frontend 2 archivos / 11 pruebas.
- `pnpm build`: compilación completa correcta; frontend Vite construido en 16,84 s.
- Sintaxis Python: `README.md`, `app/main.py`, `app/modelos.py`, `app/usuarios.py` y las cuatro variantes de `app/vistas_trabajo.py` extraídas del proyecto visible; los archivos `.py` compilaron con `python -m py_compile` sin errores.
- `docker compose up --build -d`: tras corregir la inmutabilidad del catálogo incrementando la revisión publicada de NubeAndina a 2 (el primer intento falló porque la revisión 1 persistida tenía otro hash), la ejecución final devolvió código 0. `migrate` sincronizó 10 revisiones publicadas y terminó con código 0; `backend` quedó `healthy`, `frontend` respondió HTTP 200 en `http://localhost:5173/` y `postgres`, `qdrant`, `n8n`, `runner`, `piper` y `preparation` quedaron en ejecución.

## Referencias de código

- Dominio y servidor: [pickle.ts](../../../packages/exercises/src/nubeandina/pickle.ts), [model.ts](../../../packages/exercises/src/nubeandina/model.ts), [case.ts](../../../packages/exercises/src/nubeandina/case.ts), [CaseEvidenceController.ts](../../../apps/backend/src/attempt/infrastructure/CaseEvidenceController.ts), [caseEvidence.ts](../../../packages/attempt-ledger/src/caseEvidence.ts).
- Proyecto visible y editor: [project.ts](../../../apps/frontend/src/visual/features/nubeandina/data/project.ts), [NubeAndinaVsCodeWindow.tsx](../../../apps/frontend/src/visual/features/nubeandina/components/NubeAndinaVsCodeWindow.tsx), [VistaTrabajoEditor.tsx](../../../apps/frontend/src/visual/features/nubeandina/components/VistaTrabajoEditor.tsx).
- Portal, motor y estado: [events.ts](../../../apps/frontend/src/visual/features/nubeandina/data/events.ts), [NubeAndinaAppWindow.tsx](../../../apps/frontend/src/visual/features/nubeandina/components/NubeAndinaAppWindow.tsx), [engine.ts](../../../apps/frontend/src/visual/features/nubeandina/engine.ts), [caseProgress.ts](../../../apps/frontend/src/visual/features/nubeandina/state/caseProgress.ts), [reviewView.ts](../../../apps/frontend/src/visual/features/nubeandina/state/reviewView.ts), [phases.ts](../../../apps/frontend/src/visual/features/nubeandina/state/phases.ts).
- Correo, registros y comprobación: [mailbox.ts](../../../apps/frontend/src/visual/features/nubeandina/data/mailbox.ts), [NubeAndinaMailWindow.tsx](../../../apps/frontend/src/visual/features/nubeandina/components/NubeAndinaMailWindow.tsx), [records.ts](../../../apps/frontend/src/visual/features/nubeandina/state/records.ts), [NdRecordsView.tsx](../../../apps/frontend/src/visual/features/nubeandina/components/NdRecordsView.tsx), [NubeAndinaPartida.tsx](../../../apps/frontend/src/visual/features/nubeandina/components/NubeAndinaPartida.tsx), [nubeAndinaNotifications.ts](../../../apps/frontend/src/visual/features/case-notifications/nubeAndinaNotifications.ts).
