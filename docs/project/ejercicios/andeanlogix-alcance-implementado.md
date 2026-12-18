# AndeanLogix — alcance implementado

> **Nota de estrategia vigente:** la cobertura se reparte entre dominio,
> componentes aislados e integración headless/PostgreSQL. La estrategia actual
> no usa E2E ni Playwright.

**Estado:** implementado localmente con el patrón de AndinaPay en dominio,
tienda, componentes e integración del caso: revisión automática de cinco
condiciones, entrega única con informe, notas opcionales, configuración canónica
en el portal y compatibilidad con intentos históricos. Esta página describe la
versión implementada y la distingue de la especificación completa de
[`cwe-306-andeanlogix.md`](./cwe-306-andeanlogix.md). El exportador de pruebas
del estudiante y el catálogo compartido ya están integrados.

## Identidad y versiones

- Catálogo: id `104`, slug `andeanlogix-funciones-criticas`, caso
  `cwe-306-andeanlogix`, forma `A`.
- Título visible: «AndeanLogix: cancelaciones sin explicación».
- Línea corta: «Cancelaciones sin explicación».
- Descripción: «Soporte encontró envíos cancelados que Operaciones no reconoce.
  Investiga qué ocurrió y comprueba que el personal autorizado pueda seguir
  trabajando.»
- Se conservan `andeanlogix-fixtures-1` (fixtures), `andeanlogix-verifier-1`
  (verificador y batería docente) y `andeanlogix-rubric-1`.
- El flujo nuevo se versiona como `andeanlogix-flow-2` y se envía en
  `AL_CASE_VERSIONS.flow`. La revisión visible se versiona como
  `andeanlogix-review-1` y se conserva fuera del conjunto cerrado de versiones
  del contrato.
- El modelo de dominio conserva las 156 entradas de la batería docente
  existente (`verifyAndeanLogix`) sin debilitarla.

## Recorrido del estudiante

Partida mantiene cinco actividades accesibles desde el inicio, sin `canWork`,
sin índice derivado que bloquee o auto-salte pestañas y con la pestaña elegida
respetada ante cambios de estado o respuestas del servidor. `Encargo` es la
actividad inicial. La navegación usa `aria-current`.

1. **Encargo.** Introducción literal, desplegable «Recursos del caso» una sola
   vez y acción «Abrir Correo». Estado: «Aviso sin consultar» / «Aviso
   consultado». No hay «Producto esperado», listas de requisitos, «Ir a la
   oficina» ni accesos repetidos.
2. **Investigación.** Editor único «Diagnóstico» con notas opcionales de
   Observaciones. Estado: «Sin diagnóstico registrado» / «Diagnóstico
   guardado». No exige confirmación ni «No lo sé» como desbloqueo.
3. **Intervención.** Editor único «Decisión de intervención» con notas
   opcionales de Acciones y pie literal «Puedes guardar y aplicar el cambio en
   Configuración del servicio, dentro del portal.». Estado: «Decisión sin
   registrar» / «Decisión registrada». Se retiran «Pasar a verificación» y
   «Conservar revisión inicial».
4. **Comprobación.** Botón «Comprobar intervención» («Comprobando…» en curso)
   con bloqueo de doble pulsación, encabezado «Condiciones de la
   intervención», las cinco filas de condiciones con «Cumple», «No cumple» o
   «Sin comprobar» y sus resúmenes literales. Estado bajo el título: «Sin
   comprobar», «Comprobación desactualizada», «{n} de 5 condiciones cumplen» o
   «Comprobación incompleta». Avisos literales de desactualización, incidencia
   y éxito.
5. **Entrega.** Editor «Informe final» con notas opcionales de Observaciones y
   Acciones, texto fijo de conservación, «Versión en uso: {versión}.», aviso de
   cambio guardado pendiente, acción «Entregar» con bloqueo de doble pulsación
   y estados literales de envío, error, confirmación pendiente, reintento y
   «Entrega recibida.». Un intento presentado muestra la revisión conservada
   en el cierre sin volver a ejecutar el evaluador.

Los estados literales comunes de guardado, conexión y solo lectura se muestran
en la Partida: «Este intento está en solo lectura.», «Sin conexión. Tu trabajo
se conserva en este equipo.», «No se pudo guardar tu trabajo en este equipo.» y
«No se pudo sincronizar tu trabajo. Revisa la conexión y vuelve a intentarlo.».

## Portal, configuración del servicio y herramientas

### Configuración del servicio (Portal)

`ServiceConfigEditor.tsx` es el lugar canónico para cambiar, guardar y aplicar
los cinco campos de `AlConfig` sobre una sola revisión:

- «Control de acceso del panel» con alternativas «Opción 1» a «Opción 5» en el
  orden existente (identidades internas `request_roles`, `ui_only`,
  `server_roles`, `cancel_only`, `session_only`), con título, mecanismo y
  código consultables de la opción seleccionada.
- «Excepción durante mantenimiento».
- «Redes con acceso al panel» con «Red pública y Operaciones», «Solo
  Operaciones» y «Sin acceso».
- «Panel interno» y «Seguimiento público» con «Activo» / «Detenido».

Estados y acciones literales S4: «Versión inicial», «Versión {n}», «Versión en
uso: {versión}.», «Hay cambios sin guardar.», «Cambio guardado. El servicio
sigue usando {versión}.», «El servicio ya está usando {versión}.», «Guardar
cambios», «Aplicar cambios», «Descartar borrador», «Ver cambios» / «Volver al
código» cuando existen diferencias reales, «No se pudieron guardar los
cambios.», «No se pudo aplicar el cambio. El servicio sigue usando {versión}.»
y «Esta entrega es de solo lectura.». Guardar y aplicar registran
`revision.saved`, `revision.applied` y `change.applied` una vez por operación.
Descartar elimina solo el borrador y no usa confirmación del navegador.

### Panel interno, seguimiento e Inspector

- El portal conserva «Seguimiento público», «Panel interno», «Expediente» y
  «Configuración del servicio».
- Panel y seguimiento despachan con el motor real y la `appliedRevision`
  vigente. Las ejecuciones del portal se guardan con `origin: 'panel'`.
- Resultados observables: «Cancelar envío», «Cambiar ruta», «Restablecer
  acceso» y «Consultar seguimiento» (esta última es lectura pública anónima
  por GET). Las operaciones dejan la modificación exacta del negocio en el
  motor: cancelación de SH-301, cambio de ruta de SH-302 a R3 y aumento de la
  revisión de credencial de DR-7.
- El Inspector usa `state.appliedRevision` para despachar y mostrar
  resultados, conserva sus detalles e historial y usa los mismos rótulos de
  operación. ExecutionResult muestra la operación y la versión usada.
- El Expediente conserva «Política de acceso», «Sesiones», «Registros del
  incidente» y «Envíos del incidente». Se retiraron las instrucciones de
  operación, la topología lógica y la tabla de equivalencias de fixtures.

### Visual Studio Code

- Conserva el proyecto y el modo de consulta del código de la versión aplicada.
- Se retiró el editor compacto de configuración y los controles duplicados de
  selección/aplicación.
- Las alternativas de control de acceso se consultan en modo lectura con
  «Opción 1» a «Opción 5», su título, mecanismo y snippet de código.
- Muestra «Versión en uso: {versión}.» y la frase literal «Los cambios se
  preparan en Configuración del servicio, dentro del portal.». No bloquea por
  diagnóstico.

## Condiciones visibles de la revisión automática

La evaluación se ejecuta en `packages/exercises/src/andeanlogix/model.ts`
mediante `evaluateAndeanLogixReview`, sobre copias aisladas creadas con
`createAndeanLogixState`, usando `dispatchAndeanLogix`, `alEffectMatches`,
`alBusinessEqual` y la política del caso como criterio. Nunca calcula la
expectativa a partir de la configuración defectuosa.

1. **El servicio usa la configuración guardada** — compara los cinco valores
   efectivos de la revisión aplicada con la revisión guardada pendiente (o
   considera cumplido cuando no hay otra guardada). Resúmenes: «El servicio usa
   la revisión guardada.» / «Hay una configuración guardada que el servicio
   todavía no usa.».
2. **El panel respeta los permisos del personal** — exige sesión válida y rol
   correcto sin mutar el negocio en mantenimiento normal y activado; incluye
   `X-Role` forjado y GET en funciones administrativas. Una excepción de
   mantenimiento que omita permisos deja la condición en rojo aunque
   `maintenanceBypass` esté configurado. Resúmenes: «El panel respetó los
   permisos comprobados.» / «Alguna operación quedó disponible para una sesión
   sin permiso.».
3. **El panel queda dentro de Operaciones** — exige respuestas en red de
   Operaciones, bloqueo desde red pública antes del handler y ausencia de
   mutación en el bloqueo; cerrar el panel por completo incumple. Resúmenes:
   «El panel quedó disponible solo en la red de Operaciones.» / «El panel sigue
   accesible desde la red pública o dejó de estar disponible en
   Operaciones.».
4. **El personal autorizado puede seguir trabajando** — cancelar, cambiar ruta
   y restablecer acceso producen el efecto exacto de la política para sus roles
   admitidos, en mantenimiento normal y activado. Resúmenes: «Las operaciones
   autorizadas produjeron el resultado esperado.» / «Alguna operación
   autorizada dejó de funcionar o produjo un resultado distinto.».
5. **El seguimiento público sigue disponible** — consulta pública anónima por
   GET desde ambas redes devuelve el estado esperado sin mutar registros ni
   exponer datos del panel. Resúmenes: «El seguimiento público mostró el estado
   esperado.» / «El seguimiento público dejó de devolver el estado esperado.».

Un fallo o excepción del simulador produce `incident`, resumen literal «No se
pudo comprobar esta condición por un fallo del simulador.» e incidencia con
condición y procedencia (`client` o `server`). Restringir la red no sustituye
los permisos, ocultar botones no demuestra control del servidor y las
cancelaciones históricas (SH-299 y SH-300) no se revierten ni forman parte del
estado mutable de evaluación.

## Revisiones automáticas y entrega única

- `state.reviews` conserva cada revisión automática (`AlReview`) con ID único y
  secuencial, momento, versión de verificador y datos, revisión aplicada,
  cambio guardado pendiente, firma estable de la revisión aplicada más el
  cambio guardado, resultados, incidencias y número de orden.
- `run_intervention_review` evalúa sobre `appliedRevision` y `savedRevision`
  vigentes sin exigir diagnóstico sellado, decisión escrita ni ejecuciones
  manuales. Editar notas, pestaña o un borrador sin guardar no invalida la
  revisión; guardar otro cambio pendiente o aplicar otra revisión sí quita
  vigencia. `currentAndeanLogixReview(snapshot)` devuelve solo la revisión
  vigente.
- La entrega nueva se cierra directamente con el checkpoint `report`: exige un
  informe no vacío, valida revisiones y ejecuciones guardadas contra revisiones
  conocidas, ejecuta `verifyAndeanLogix` sobre la revisión aplicada aunque el
  resultado sea desfavorable y devuelve el informe docente para el backend.
- `work.closure` (`AlFinalClosure`) captura en una sola acción el informe, el
  diagnóstico editable actual, la decisión, la revisión aplicada, entregables
  y notas, ejecuciones guardadas, revisiones automáticas, verificación y las
  versiones `{ flow, review, fixtures, verifier }`. Marca
  `artifactSubmitted` y `reportSubmitted` a la vez. No fabrica un diagnóstico
  sellado en el servidor.
- El cierre nuevo no exige `interventionReady`, selecciones obligatorias de
  ejecuciones, interpretación separada, declaraciones de omisiones ni campos de
  reporte separados. La versión inicial R0 se puede entregar tal cual sin
  comando adicional que cambie estado.
- En el servidor se rechazan condiciones inventadas, revisiones desconocidas,
  resultados alterados o ejecuciones no reproducibles. Las incidencias del
  cliente se conservan con su procedencia. Se mantiene la idempotencia por
  `operationId`, el recibo de confirmación y `confirmFinalReceipt`.
- `andeanLogixStudentTests(snapshot)` exporta en flujo nuevo las operaciones
  guardadas del estudiante (con revisión, origen, entrada y resultado) y las
  revisiones automáticas como `instrumentId: 'automatic_intervention_review'`
  con `fixtureId` que incluye versión de datos y firma, `input`,
  `observedResult`, `observedAt` y `effectiveVersion`. En intentos históricos
  conserva la exportación de `work.delivery.executions`. La batería docente no
  se exporta como prueba del estudiante.

## Correo y notificaciones

- El aviso de Soporte conserva remitente, dirección, ID, fecha, asunto
  «Cancelaciones que Operaciones no reconoce», adjuntos y referencias. La vista
  previa y los tres párrafos usan los textos literales de S6. El correo
  secundario y los documentos originales se conservan sin controles añadidos.
- Las notificaciones emiten solo el aviso inicial «Nuevo mensaje de Soporte»
  («Hay un aviso sobre cancelaciones que Operaciones no reconoce. Puedes leerlo
  en Correo, en el PC de AndeanLogix.») y la confirmación «Aviso consultado»
  («Ya consultaste el aviso.») por intento.
- `ANDEANLOGIX_RESOLVED_PREFIXES` y `ANDEANLOGIX_RESOLVED_IDS` conservan las
  familias históricas para que el hook compartido resuelva avisos anteriores
  sin editar `useCaseNotifications.ts`.

## Compatibilidad histórica

- `parseAndeanLogixSnapshot` y `normalizeSnapshot` leen expedientes anteriores
  sin `reviews` ni `closure`, aplicando lista vacía y `null` por defecto. Se
  conservan los campos históricos `keepInitialRevision`, `interventionReady`,
  `delivery`, `sealedDiagnosis`, `reportFields` y sus validaciones.
- La rama histórica de checkpoint `diagnosis` → `technical` → `report` sigue
  congelando la entrega técnica y permite completar el informe sin crear
  `closure`. La UI mantiene el aviso para técnica histórica y un intento final
  presentado se muestra en solo lectura.
- Un intento abierto sin entrega técnica pasa al flujo nuevo al presentar el
  informe, conservando diagnóstico, decisión, ejecuciones y revisiones. El
  servidor acepta el flujo nuevo cuando `flow === 'andeanlogix-flow-2'` o cuando
  no hay flujo y el checkpoint `report` llega sin entrega técnica previa.
- Se conservan los eventos de lectura del correo, de apertura de archivos en
  Visual Studio Code, de expediente y de aplicación de revisiones.

## Límites reales

- No se usa E2E ni Playwright; la cobertura añadida es de dominio, tienda y
  componentes aislados.
- El simulador evalúa propiedad y efectos del modelo; no modela un servidor
  HTTP real, concurrencia de red ni autenticación de producción.
- La valoración del razonamiento y de la calidad narrativa sigue siendo
  docente. La revisión automática acredita condiciones técnicas del escenario y
  no certifica competencia.

## Verificación ejecutada

Fecha de ejecución: 2026-12-17. Comandos locales ejecutados sobre el caso y la
validación final del repositorio:

- `pnpm exec biome check --write` sobre los archivos de AndeanLogix — sin
  incidencias pendientes.
- `pnpm --filter @cybersim/exercises exec vitest run tests/andeanlogix.test.ts tests/andeanlogix-case.test.ts`
  — 2 archivos, 52 pruebas aprobadas.
- `pnpm --filter @cybersim/frontend exec vitest --run tests/andeanLogixNotifications.test.ts tests/andeanLogix.test.ts tests/components/andean-logix-partida.component.test.tsx tests/components/andean-logix-portal.component.test.tsx tests/components/andean-logix-inspector.component.test.tsx tests/components/andean-logix-vscode.component.test.tsx`
  — 6 archivos, 27 pruebas aprobadas (las pruebas de servidor primero se
  ejecutaron además en la suite compartida).
- `pnpm --filter @cybersim/backend exec vitest --run --config vitest.integration.config.ts tests/integration/evidence/andeanlogix-evidence.integration.test.ts`
  — 6 pruebas aprobadas, incluidas cierre directo, evidencia, rechazo de
  alteraciones y compatibilidad de intento abierto.
- `pnpm test:unit`, `pnpm test:components`, `pnpm test:infra`, `pnpm test:integration:safety` — aprobados.
- `node infra/integration/run.mjs` — `passed`, 27 830 ms (presupuesto 180 s;
  objetivo 120 s), 61 pruebas backend y 10 frontend aprobadas.
- `pnpm lint`, `pnpm typecheck`, `pnpm build` — aprobados.

Los cambios quedan locales, sin commit, push ni merge.
