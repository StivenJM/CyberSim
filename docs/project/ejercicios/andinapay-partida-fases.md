# Partida de AndinaPay: actividades, estado y entrega

El caso comienza en Partida con el encargo y el acceso al aviso de Correo. La introducción explica responsabilidad, recursos, permisos y límites sin indicar la corrección. El estudiante puede navegar entre cinco actividades en cualquier orden y volver a consultar el trabajo sin perderlo.

## Fundamento y decisiones

Se aplican las guías [estándar de fases](../../guides/estandar-de-fases-de-ejercicios.md) y [orientación, ayudas y evidencias](../../guides/diseno-de-orientacion-ayudas-y-evidencias.md), adoptadas a partir de la investigación local. Su publicación no demuestra eficacia con estudiantes. Se evalúan productos y actuaciones observables, no una ruta de clics; no se califica por longitud de texto ni por pedir ayuda.

## Actividades

Los textos, nombres y hechos observables están en `ANDINAPAY_PHASES`, `phaseIndex` y `phaseRequirements` en `apps/frontend/src/visual/features/andinapay/state/caseProgress.ts`.

| Actividad | Qué permite hacer | Producto observable | Retornos |
| --- | --- | --- | --- |
| Encargo | Consultar aviso, recursos y condiciones | Aviso consultado | Siempre |
| Investigación | Explorar, escribir y revisar un único diagnóstico editable | Diagnóstico vigente al presentar | Revisar cuando aparezca nueva evidencia |
| Intervención | Registrar decisión y aplicar cambios con las herramientas del escritorio | Decisión registrada; cambios consultables en las herramientas | Volver a comprobar o ajustar |
| Comprobación | Pulsar «Comprobar intervención» para revisar automáticamente tres condiciones técnicas | Revisión automática con momento, versión, configuración revisada, resultados e incidencias | Cuando cambies configuración o servicio |
| Entrega | Escribir el informe final y pulsar «Entregar» | Instantánea confirmada por el servidor | Después de entregar, todo el trabajo queda en solo lectura |

No existe una cadena de desbloqueos por fases: todas las actividades son accesibles. Los indicadores de la barra lateral describen hechos concretos (por ejemplo, «Decisión registrada», «1 de 4 condiciones cumplen», «Trabajo abierto») y no marcan una fase como «terminada» por guardar texto o navegar. No se publica un porcentaje global de incidente resuelto.

## Intervención y estados separados

Partida → Intervención muestra si la decisión quedó registrada, sin casillas de configuración guardada o coincidencia con el servicio ni un panel técnico duplicado. La coincidencia puede existir con la configuración inicial expuesta y no acredita una intervención correcta. El estado y la configuración se consultan en las herramientas del servicio y en la revisión automática de Comprobación. Este ajuste de presentación conserva las actuaciones y el estado efectivo registrados para revisión docente.

El alcance visible de la intervención es cambiar `SETTLEMENT_ARCHIVE_TOKEN` en Variables de entorno y controlar `app-payments` en Despliegue. Guardar una variable solo modifica la configuración guardada; reiniciar aplica esa configuración al servicio. El sistema no ejecuta rekeying, retiro de claves, configuración de prevención ni política de excepciones como efecto automático del token. Esas operaciones heredadas permanecen como controles internos del modelo, no como logros atribuidos al estudiante.

Las confirmaciones de cada acción se muestran en la pantalla donde ocurre: junto a la variable guardada («Guardaste el nuevo valor de {nombre}.» o «No se pudo guardar {nombre}. Inténtalo de nuevo.») y en Despliegue («El servicio todavía no usa todos los valores que guardaste.», «El servicio ya usa los valores que guardaste.», «El servicio volvió a estar en ejecución.», «El servicio está en ejecución.», «No se pudo reiniciar el servicio.», «No se pudo iniciar el servicio.» y «Todavía no se sabe qué valores está usando el servicio.»). El servicio cargado se consulta en el panel «Variables que usa el servicio» o, detenido con copia previa, «Últimos valores que usó el servicio». La confirmación de carga se conserva una vez por operación y no reaparece al reabrir la ventana, recargar la partida ni guardar una nota. Abrir Intervención o guardar una nota solo actualiza el estado de actividad «Decisión registrada» o «Decisión sin registrar».

La interfaz separa:

- Explicación guardada (decisión, conclusión e informe; la interpretación histórica se conserva).
- Cambio guardado (Variables de entorno).
- Cambio aplicado (credencial y estado efectivos del servicio).
- Resultado de una revisión o comprobación sobre una versión efectiva.
- Entrega recibida y confirmada.
- Valoración académica, siempre pendiente de revisión docente.

## Diagnóstico y explicación

El VS Code simulado muestra el árbol del proyecto. La exportación de tarjetas se consulta desde el adjunto del aviso en Correo. Los antiguos materiales auxiliares se conservan como referencias para expedientes históricos.

El diagnóstico es un único producto revisable (`work.diagnosisDraft`) que puede cambiar mientras el intento esté abierto y se guarda en la instantánea final; no exige un sellado inicial ni una conclusión separada. Las notas registran los cambios de criterio a lo largo del tiempo. Interpretación e informe admiten escritura directa sin crear notas principales; las notas son opcionales y se adjuntan conservando revisión y referencias. La explicación puede responder qué se concluye y con qué base, qué se hizo y por qué, qué se comprobó y qué queda pendiente o incierto.

## Revisión automática de la intervención

La actividad presenta una explicación breve, el botón «Comprobar intervención» y tres condiciones. El botón registra una revisión automática solicitada por el estudiante.

| Condición | Qué comprueba | Implementación |
| --- | --- | --- |
| A. La API de AndinaPay está en ejecución | Disponibilidad representada por el modelo | `serviceStatus === 'running'` |
| B. El servicio ya no utiliza la credencial expuesta | Servicio funcionando con credencial activa, no vacía y distinta de la expuesta | `serviceToken` activo distinto de `ANDINAPAY_LEAKED_TOKEN` |
| C. El servicio usa las variables guardadas | Todas las variables guardadas coinciden con las cargadas al iniciar o reiniciar | Compara `environment` con `serviceEnvironment` para cada variable declarada y comprueba que el servicio está en ejecución, con el token y la clave activos correspondientes. Resume «El servicio usa todos los valores que guardaste.», «El servicio todavía no usa todos los valores que guardaste.», «El servicio está detenido.» o «Todavía no se sabe qué valores está usando el servicio.» |

Las condiciones se calculan por separado; cada resultado corresponde a su propia condición y no se derivan de un único booleano. La revisión no comprueba como requisito la copia filtrada, los datos ya expuestos, controles internos ni propiedades del banco de pruebas, y no publica los identificadores internos `B1`, `B2`, `Q1` o `C1`–`C5`. La batería docente (`verifyAndinaPay`) y los contratos de instrumentos manuales permanecen separados para revisión docente y lectura de intentos anteriores.

Los estados visibles incluyen texto además del color: «Cumple» para una condición satisfecha, «No cumple» para una condición evaluada que no se satisface y «Sin comprobar» antes de ejecutar o cuando el verificador no pudo completarla. Un fallo del verificador se registra como incidencia neutral, separado de un requisito incumplido. Cuando se cumplen las tres condiciones se muestra «Objetivo técnico de la intervención cumplido.». La recepción de la entrega se confirma por separado y admite trabajos incompletos.

Cada revisión (`state.reviews`) guarda el momento, la versión del verificador (`andinapay-review-4`), la versión de datos (`andinapay-fixtures-3`), la firma reproducible `andinaPayConfigSignature`, la configuración efectiva, el resultado por condición y las incidencias. Las revisiones persistidas de versiones anteriores conservan sus textos originales para la reproducción por versión; la vista actual adapta la presentación. El registro evaluativo la exporta como una revisión automática solicitada por el estudiante (`kind: 'automatic'`, `requestedBy: 'student'`).

La firma canónica incluye `environment`, `serviceEnvironment` cuando está disponible, `serviceStatus`, `serviceKey`, `serviceToken`, índice, claves y prevención. Si cambia una configuración relevante o el estado del servicio, las revisiones anteriores dejan de ser vigentes sin borrarse y la pantalla muestra «Has realizado cambios; vuelve a comprobar tu intervención.». Editar notas o textos no invalida la revisión. La tienda detecta también cambios durante la ejecución para no guardar como vigente una revisión de una configuración anterior.

El backend valida cada revisión persistida en `prepareAndinaPaySnapshot` con las reglas de su versión. Las versiones 1, 2 y 3 conservan sus resultados, sus textos y su firma original. Si se abre un intento anterior con el servicio encendido y sin un registro de las variables que cargó, la condición muestra «Sin comprobar» cuando los datos disponibles son insuficientes para decidir. Iniciar o reiniciar el servicio registra todas las variables y permite comprobarlas en una nueva revisión. Los resultados manipulados se rechazan con `INVALID_CASE_EVIDENCE`.

### Lenguaje visible en Partida

La pantalla usa palabras que explican acciones concretas. Los términos técnicos de esta documentación no se trasladan literalmente a las instrucciones del estudiante.

| Expresión interna | Texto o explicación actual |
| --- | --- |
| Instrumentos de alcance declarado | Comprobación automática de las tres condiciones de la intervención |
| Producto observable | Qué queda registrado |
| Versión efectiva | Configuración guardada y estado del servicio cuando se hizo la comprobación |
| Instantánea inmutable | Copia del trabajo que ya no se puede modificar después de presentar |

Las comprobaciones manuales anteriores y el plan escrito ya no se muestran, pero sus datos y contratos (`state.observations`, `work.testPlan`, `ANDINAPAY_INSTRUMENTS`) se conservan para leer y reproducir intentos históricos.

## Orientación y ayudas

El encargo inicial solicita explicar el problema identificado, los efectos de la intervención, los resultados que respaldan la conclusión y los riesgos o asuntos pendientes; admite declarar lo que todavía no se pudo determinar. Esta orientación general hace explícito el producto esperado sin anticipar la conclusión sobre la copia histórica. Las notas siguen siendo opcionales: esa comprensión puede demostrarse directamente en la explicación final, sin una anotación específica obligatoria.

La interfaz de evaluación no muestra una sección de orientación ni ayudas para evitar texto y ruido innecesarios. La introducción ya explica el encargo, los recursos y el rol; el modelo conserva el soporte de ayudas para registro histórico o una futura habilitación explícita, sin exponerlo en la pantalla actual.

## Preparación, presentación y cierre

La actividad Entrega muestra el editor del informe final, un aviso de que una vez entregado no se podrá editar el diagnóstico, la intervención ni el informe final, y un único botón «Entregar». Al pulsarlo se realiza el cierre definitivo del caso: persiste la instantánea y muestra recepción solo tras confirmación del servidor. Una intervención incompleta es válida si declara lo conseguido y lo pendiente; un envío mal formado sigue rechazándose. Los botones intermedios de vista previa se retiraron de la interfaz; el comando histórico `submit_artifact` sigue disponible para compatibilidad y pruebas del modelo.

Tras presentar, el expediente del caso es inmutable. El registro de actividad conserva su recibo global de cierre; un fallo de confirmación se informa como pendiente sin presentar la entrega como aprobada. Los intentos históricos con el formato anterior se leen sin reinterpretarse con las reglas nuevas.

## Compatibilidad y persistencia

El snapshot incluye `schemaVersion: 2` y las versiones `andinapay-fixtures-2`, `andinapay-verifier-2`, `andinapay-server-bqc-2`, `andinapay-instruments-1` y `andinapay-aids-1`. El backend conserva los checkpoints `diagnosis`, `technical` (preparación reversible) y `report` (presentación final); la versión nueva admite cerrar directamente con `report` tras el diagnóstico. Los intentos antiguos con `andinapay-fixtures-1` permanecen legibles y un nuevo envío contra ellos devuelve `CASE_VERSION_MISMATCH`.

La persistencia server-first existente se mantiene: el cliente guarda solicitudes con `operationId` estable, reintenta sin duplicar, conserva el trabajo local ante fallos y no confirma productos hasta recibir recibo. El expediente local es caché/outbox; la autoridad de arranque es el servidor.

## Validación del ajuste de Intervención — 15 de diciembre de 2026

### Cambio realizado

Se retiraron los indicadores técnicos de configuración guardada/coincidencia con el servicio y el bloque «Estados separados» de Intervención. Se conserva el registro de la decisión. No se modificaron las operaciones del servicio, el verificador ni la persistencia. La brecha corregida era presentar una coincidencia inicial como aparente éxito del estudiante.

### Cobertura

| Comportamiento | Nivel de prueba | Archivo | Resultado |
| --- | --- | --- | --- |
| Registrar una decisión no certifica una corrección técnica | Unitaria de estado | `apps/frontend/tests/andinaPayProgress.test.ts` | Aprobado |
| Intervención no publica la coincidencia ni el panel técnico duplicado | Componente aislado | `apps/frontend/tests/components/andina-pay-partida.component.test.tsx` | Aprobado |
| Notificaciones y referencias del ejercicio | Unitarias existentes | `caseNotifications.test.ts`, `exerciseReference.test.ts` | Aprobado |

### Pruebas

| Categoría | Existentes modificadas | Nuevas | Eliminadas |
| --- | --- | --- | --- |
| Casos unitarios | 1 | 0 | 0 |
| Casos de componente aislado | 1 | 0 | 0 |

Las dos expectativas modificadas fallaron primero contra la implementación anterior, reproduciendo la publicación del indicador y del panel; ambas aprobaron tras la corrección.

### Validaciones

Comandos ejecutados desde la raíz del repositorio.

| Comando | Resultado | Casos | Tiempo |
| --- | --- | --- | --- |
| `pnpm --filter @cybersim/frontend exec vitest --run tests/components/andina-pay-partida.component.test.tsx tests/andinaPayProgress.test.ts tests/caseNotifications.test.ts tests/exerciseReference.test.ts` | Aprobado | 44, sin omisiones | 12,57 s |
| `pnpm --filter @cybersim/frontend run typecheck` | Aprobado | Fuentes y pruebas del frontend | No medido por separado |
| `pnpm exec biome check apps/frontend/src/visual/features/andinapay/state/caseProgress.ts apps/frontend/src/visual/features/andinapay/components/AndinaPayPartida.tsx apps/frontend/tests/andinaPayProgress.test.ts apps/frontend/tests/components/andina-pay-partida.component.test.tsx --error-on-warnings` | Aprobado | 4 archivos; lint, formato e imports | 99 ms |
| `git diff --check` limitado a los archivos modificados de esta tarea | Aprobado | Sin errores de espacios | No medido por separado |

### Rendimiento

Línea base: 17 pruebas de los dos archivos directamente afectados, 15,46 s. Validación posterior ampliada: 44 pruebas, 12,57 s. Son alcances distintos y no demuestran una mejora de rendimiento. Entorno local Windows, Vitest con Node y happy-dom. No se añadieron pruebas ni integraciones; el presupuesto global de integración no se modificó.

### Garantías residuales y Definition of Done

**CUMPLIDO:** referencias de diseño/testing consultadas, consumidores de `phaseRequirements` revisados, regresión reproducida y corregida, pruebas pertinentes, tipos, lint, formato y documentación actualizada. No se introdujeron dependencias, E2E, WebGL, servicios externos, omisiones ni cambios al tutorial o a intentos históricos.

**NO APLICA:** integración de backend/PostgreSQL, autorización y build de despliegue; el ajuste elimina presentación y cálculos locales de indicadores, sin alterar esas fronteras. Las pruebas existentes siguen cubriendo navegación y ejecución de instrumentos.

**PENDIENTE:** revisión visual humana en la aplicación y CI remoto. happy-dom verifica contenido e interacción, no el aspecto gráfico real. No se ejecutó navegador automatizado ni se hizo push o merge.

### Estado

Completado localmente con CI y revisión visual pendientes.

## Validación del ajuste de lenguaje — 16 de diciembre de 2026

### Cambio realizado

Revisión de los textos visibles de Partida, especialmente Comprobación: instrucciones de las actividades, preguntas opcionales, selección de registros, botones, mensajes de resultados y explicación de la entrega. Se sustituyeron expresiones internas por acciones y consecuencias comprensibles. No se alteraron reglas, formularios obligatorios, comandos, datos guardados ni el tutorial.

### Cobertura

| Comportamiento | Nivel de prueba | Archivo | Resultado |
| --- | --- | --- | --- |
| Navegar entre actividades y realizar una comprobación sin rellenar el plan | Componente aislado | `apps/frontend/tests/components/andina-pay-partida.component.test.tsx` | Aprobado |
| Preparar la entrega y volver al trabajo antes de presentarla | Componente aislado | Mismo archivo | Aprobado |
| Estado del caso, notificaciones y referencias | Unitarias existentes | `andinaPayProgress.test.ts`, `caseNotifications.test.ts`, `exerciseReference.test.ts` | Aprobado |

### Pruebas

| Categoría | Casos existentes modificados | Nuevas | Eliminadas |
| --- | --- | --- | --- |
| Componentes aislados | 2: selectores de títulos y botón renombrados | 0 | 0 |
| Unitarias | 0 | 0 | 0 |

Se reutilizó la cobertura de comportamiento. Al tratarse de redacción y nombres accesibles, no se añadieron pruebas que se limitaran a repetir cada frase de la pantalla ni se preparó una reproducción de defecto lógico.

### Validaciones

Comandos desde la raíz del repositorio.

| Comando | Resultado | Casos | Tiempo |
| --- | --- | --- | --- |
| `pnpm --filter @cybersim/frontend exec vitest --run tests/components/andina-pay-partida.component.test.tsx tests/andinaPayProgress.test.ts tests/caseNotifications.test.ts tests/exerciseReference.test.ts` | Aprobado | 44, sin omisiones | 10,28 s |
| `pnpm --filter @cybersim/frontend run typecheck` | Aprobado | Fuentes y pruebas del frontend | No medido por separado |
| `pnpm exec biome check apps/frontend/src/visual/features/andinapay/components/AndinaPayPartida.tsx apps/frontend/src/visual/features/andinapay/state/caseProgress.ts apps/frontend/tests/components/andina-pay-partida.component.test.tsx --error-on-warnings` | Aprobado | 3 archivos: lint, formato e imports | 111 ms |
| `git diff --check` sobre los archivos de esta tarea | Aprobado | Sin errores de espacios | No medido por separado |

### Rendimiento

Misma selección de 44 pruebas: línea base de 10,12 s; ejecución final de 10,28 s. Entorno local Windows con Vitest y happy-dom. La variación no permite concluir cambios de rendimiento. No se añadieron pruebas ni se alteró el presupuesto de integración.

### Garantías residuales y Definition of Done

**CUMPLIDO:** guías consultadas, textos y consumidores revisados, cobertura existente conservada, comprobaciones sin plan y navegación verificadas, tipos, lint, formato y documentación actualizada. Sin dependencias nuevas, E2E, WebGL, servicios externos ni cambios a intentos anteriores.

**NO APLICA:** integración de backend/PostgreSQL, autorización y build de despliegue; el cambio es de redacción y nombres accesibles, sin modificar lógica ni contratos.

**PENDIENTE:** revisión visual humana y CI remoto. Las pruebas de componentes verifican contenido e interacción; no demuestran que todos los estudiantes comprendan la redacción. No se hizo push ni merge.

### Estado

Completado localmente con revisión visual y CI pendientes.

## Validación de concordancia entre correo y comprobaciones — 16 de diciembre de 2026

### Cambio realizado

Se corrigió la desconexión entre la muestra vigente del correo (`card-export.ts`) y el antiguo banco de pruebas que aún devolvía `SYN-001`/`tok_demo_A`. El modelo deriva ahora los datos de sus filas de la misma fuente del correo y usa cifrados regenerados con IV nuevos. La consulta de la copia filtrada descifra el adjunto original. Los selectores y las respuestas muestran el identificador y nombre públicos, por ejemplo «10481 — Ana Ejemplo», y el número de tarjeta ficticio correspondiente. No se alteraron las seis filas del correo.

Se introdujeron las versiones de datos/verificador/batería 3 e instrumentos 2. Los fixtures antiguos se conservan para replay; su procedencia permanece etiquetada como versión 2 al exportar evidencias. Los intentos de versiones 1 y 2 siguen siendo legibles y rechazan escrituras con reglas nuevas: el alumno debe iniciar un intento de la revisión actual. No hay migración ni borrado de intentos históricos. El esquema de snapshot continúa siendo 2.

### Cobertura

| Comportamiento | Nivel | Archivo | Resultado |
| --- | --- | --- | --- |
| Datos del modelo iguales a las filas del correo | Unitaria de dominio | `packages/exercises/tests/andinapay.test.ts` | Aprobado; falló primero contra el dataset antiguo |
| Descifrado exacto, claves incorrectas y tags alterados | Unitarias existentes | Mismo archivo | Aprobado |
| Conservación de fixtures anteriores, nonces nuevos y replay de instrumentos 1 | Nuevas unitarias de dominio | Mismo archivo | Aprobado |
| Opciones visibles con el id del correo y ejecución de la selección | Componente aislado | `apps/frontend/tests/components/andina-pay-partida.component.test.tsx` | Aprobado |
| Correo y exportación de seis tarjetas consistentes | Unitaria existente | `apps/frontend/tests/scenarioCatalog.test.ts` | Aprobado |
| Entrega, rechazo de escrituras sobre versiones antiguas y conservación de la procedencia de pruebas | Integración localizada sin PostgreSQL | `apps/backend/tests/integration/evidence/andeanpay-evidence.integration.test.ts` | Aprobado |

### Pruebas

| Categoría | Casos existentes modificados | Nuevas | Eliminadas |
| --- | --- | --- | --- |
| Dominio | 0 | 3 | 0 |
| Frontend: estado y componente | 2 | 0 | 0 |
| Backend: integración de evidencia | 3 | 1 | 0 |

Las pruebas existentes de cifrado y reglas se conservaron. La comprobación nueva de concordancia reprodujo primero el defecto: esperaba id 10481 y tarjeta 0000 0000 0000 0001, pero recibía R01/SYN-001/tok_demo_A. La ejecución focalizada inicial omitió intencionadamente los demás casos por el filtro `-t`; las suites completas posteriores no tuvieron omisiones.

### Validaciones

| Comando desde la raíz | Resultado | Casos | Tiempo |
| --- | --- | --- | --- |
| `pnpm --filter @cybersim/exercises test:unit` | Aprobado | 159 | 20,66 s |
| `pnpm --filter @cybersim/attempt-ledger test:unit` | Aprobado | 30 | 3,16 s |
| `pnpm --filter @cybersim/frontend exec vitest --run tests/components/andina-pay-partida.component.test.tsx tests/andinaPayProgress.test.ts tests/caseNotifications.test.ts tests/exerciseReference.test.ts tests/scenarioCatalog.test.ts` | Aprobado | 54 | 21,21 s |
| `pnpm test:integration:fast` | Aprobado | 7 frontend + 32 backend | 4,68 s + 12,67 s de Vitest; no incluye arranque de comandos |
| `pnpm --filter @cybersim/backend exec vitest --run --config vitest.integration.config.ts tests/integration/evidence/andeanpay-evidence.integration.test.ts` | Aprobado tras añadir el caso de procedencia | 13 | 7,64 s |
| `pnpm typecheck` | Aprobado | Todos los workspaces | No medido por separado |
| `pnpm build` | Aprobado | Backend y frontend | Vite 42,17 s; tiempo total no medido |
| `pnpm exec biome check` sobre los 12 archivos TypeScript de esta tarea, con `--error-on-warnings` | Aprobado | Lint, formato e imports | 132 ms |
| `git diff --check` limitado a los archivos de esta tarea | Aprobado | Sin errores de espacios | No medido por separado |
| `pnpm test:integration` | Bloqueado en preparación | Ninguna integración PostgreSQL ejecutada | 143 ms hasta el fallo |

El runner oficial de integración recibió `permission denied while trying to connect to the docker API at npipe:////./pipe/dockerDesktopLinuxEngine`. No se sustituyó por una base alternativa ni se utilizaron credenciales o datos de producción. Las integraciones rápidas y focalizadas son evidencia local de desarrollo; no sustituyen una ejecución oficial completa del runner. El build informó un bundle de frontend de más de 500 kB; la advertencia no se silenció ni se cambió su límite.

### Rendimiento

Línea base del archivo de AndinaPay: 31 casos, 1,59 s. La validación final se amplió al paquete completo de 159 casos y otros consumidores, por lo que los tiempos no permiten comparar rendimiento directamente. Entorno local Windows, Node, Vitest, happy-dom y WebCrypto. Se mantuvo el límite global de integración de 180 s y no se añadieron servicios externos a las pruebas obligatorias.

### Garantías residuales y Definition of Done

**CUMPLIDO:** guías consultadas; fuente vigente del correo contrastada; regresión reproducida; bytes de fixtures anteriores conservados; nonces nuevos; replay y procedencia comprobados; pruebas unitarias, componentes, integración localizada, tipos, build, lint, formato y documentación. Sin cambios al tutorial, migración de intentos antiguos, E2E, WebGL ni dependencias nuevas. No se hizo push ni merge.

**PENDIENTE/BLOQUEADO:** ejecución oficial con PostgreSQL desechable por falta de acceso a Docker; CI remoto; comprobación visual humana de los textos y selectores. Las pruebas de happy-dom verifican contenido e interacción, no layout real.

### Estado

Cambio implementado. Validación local parcial: PostgreSQL bloqueado; no se declara completada la validación oficial del estándar.

## Validación de la revisión automática de la intervención — 16 de diciembre de 2026

### Cambio realizado

La actividad Comprobación dejó de mostrar el plan escrito, selectores de tarjetas, botones individuales, operaciones manuales de consulta/descifrado/escritura, el formulario de interpretación y el listado de ejecuciones manuales. Ahora muestra una explicación breve, un único botón «Comprobar intervención» y una lista de cuatro condiciones con estados accesibles. Las notas, diagnóstico, decisión y explicación final permanecen en sus actividades.

Condiciones exactas y su implementación:

| Condición | Regla efectiva |
| --- | --- |
| La API de AndinaPay está en ejecución | `serviceStatus === 'running'` (no se infiere de una variable guardada) |
| El servicio ya no utiliza la credencial expuesta | servicio en ejecución con `serviceToken` activo, no vacío y distinto de `ANDINAPAY_LEAKED_TOKEN` |
| El servicio utiliza la configuración guardada | token activo igual al guardado, `serviceKey === writerKey` y servicio en ejecución |
| Las consultas habituales siguen funcionando | lecturas internas de los datos vigentes compartidos con el correo mediante `readRecord` y plaintext esperado |

La vigencia se determina comparando la firma canónica `andinaPayConfigSignature` de la configuración capturada en cada revisión con la configuración efectiva actual, además de exigir las versiones actuales de verificador de revisión (`andinapay-review-1`) y datos (`andinapay-fixtures-3`). Cambiar configuración o servicio deja la revisión como histórica sin borrarla y muestra «Has realizado cambios; vuelve a comprobar tu intervención.». La tienda detecta cambios durante la ejecución y no conserva esa revisión como vigente si la captura inicial ya no coincide.

El historial vive en `state.reviews` (máximo 100 revisiones), con momento, versiones, firma, configuración efectiva capturada, resultado por condición e incidencias. Cada revisión se registra como automática solicitada por el estudiante; en el registro evaluativo se exporta como una sola prueba automática (`instrumentId: 'automatic_intervention_review'`). El backend valida estructura, firma y repetición determinista de resultados en `prepareAndinaPaySnapshot`; una revisión manipulada devuelve `INVALID_CASE_EVIDENCE`. Los intentos históricos sin `reviews` se leen con lista vacía y conservan sus observaciones, planes e instrumentos sin conversión silenciosa.

### Cobertura

| Comportamiento | Nivel | Archivo | Resultado |
| --- | --- | --- | --- |
| Estado inicial sin revisión y cuatro condiciones independientes | Unitaria de dominio | `packages/exercises/tests/andinapay.test.ts` | Aprobado |
| Todas las condiciones satisfechas tras rotar y reiniciar | Unitaria de dominio y store | Mismo archivo y `apps/frontend/tests/andinaPayProgress.test.ts` | Aprobado |
| Servicio detenido, credencial expuesta todavía usada, cambio guardado no aplicado y lectura habitual fallida | Unitarias de dominio | `packages/exercises/tests/andinapay.test.ts` | Aprobado |
| Incidencia del verificador separada de requisito incumplido | Unitaria de dominio y componente | `packages/exercises/tests/andinapay.test.ts` y `apps/frontend/tests/components/andina-pay-partida.component.test.tsx` | Aprobado |
| Invalidación tras cambio relevante y cambio durante la ejecución | Unitarias de dominio/store y componente | `apps/frontend/tests/andinaPayProgress.test.ts`, componente | Aprobado |
| Persistencia, validación del servidor, reconstrucción y exportación como prueba automática | Dominio y backend | `packages/exercises/tests/andinapay.test.ts` y `apps/backend/tests/integration/evidence/andeanpay-evidence.integration.test.ts` | Aprobado |
| Conservación de intentos anteriores sin revisiones fabricadas | Dominio y store | `packages/exercises/tests/andinapay.test.ts`, `andinaPayProgress.test.ts` | Aprobado |
| Ausencia de plan, selectores y botones individuales en Comprobación | Componente aislado | `apps/frontend/tests/components/andina-pay-partida.component.test.tsx` | Aprobado |

### Pruebas

| Categoría | Existentes modificadas | Nuevas | Eliminadas |
| --- | --- | --- | --- |
| Dominio | 0 | 8 | 0 |
| Frontend: store | 1 | 2 | 0 |
| Componente aislado | 1 | 3 | 0 |
| Integración backend | 0 | 1 | 0 |

### Validaciones

Comandos ejecutados desde la raíz del repositorio.

| Comando | Resultado | Casos / detalle | Tiempo |
| --- | --- | --- | --- |
| `pnpm lint` | Aprobado | 794 archivos; lint y formato Biome | 1,21 s |
| `pnpm typecheck` | Aprobado | 5 proyectos del workspace | No medido por separado |
| `pnpm --filter @cybersim/exercises test:unit` | Aprobado | 167, sin omisiones | 6,24 s |
| `pnpm --filter @cybersim/frontend run test:unit` | Aprobado | 201 | 6,28 s |
| `pnpm test:components` | Aprobado | 38 | 18,55 s |
| `pnpm test:integration:fast` | Aprobado | 7 frontend + 34 backend | 5,15 s + 11,64 s de Vitest |
| `pnpm build` | Aprobado | Backend y frontend | Vite 26,53 s |
| `node infra/integration/run.mjs` | Aprobado | 45 backend + 7 frontend; presupuesto 180 s | 46,48 s (`totalMs`), 60,02 s de ejecución del comando |

El runner oficial de integración completó preparación, migración, datos y suites dentro del presupuesto de 180 s (`withinTarget: true`); en la ejecución de esta tarea el acceso a Docker estuvo disponible. El build mantuvo la advertencia preexistente de un bundle de frontend mayor a 500 kB, sin cambiar el límite. Las pruebas de happy-dom verifican contenido e interacción, no el aspecto visual real.

### Garantías residuales y Definition of Done

**CUMPLIDO:** referencias de testing y diseño consultadas; estado del árbol inspeccionado sin revertir cambios ajenos; condiciones y textos del propietario implementados; validación del servidor; historial y compatibilidad documentados; pruebas mínimas exigidas; lint, formato, tipos, suites pertinentes, build e integración oficial dentro del presupuesto; sin E2E, WebGL real ni servicios externos obligatorios.

**PENDIENTE:** revisión visual humana en la aplicación, pilotaje educativo y CI remoto. No se hizo push ni merge.

### Estado

Implementado y validado localmente, incluida la integración oficial con PostgreSQL desechable.

## Validación del retiro de materiales auxiliares y de la cuarta condición — 16 de diciembre de 2026

### Cambio realizado

El VS Code del PC Analista deja de mostrar «Materiales del incidente». El aviso de Correo es el acceso a la exportación adjunta. Las referencias auxiliares se conservan para expedientes históricos. La revisión vigente usa tres condiciones bajo `andinapay-review-2`. La versión 1 conserva la comprobación de lecturas para reproducir resultados guardados. La lectura interna del corrector docente sigue disponible para mantenimiento y revisión.

### Cobertura

| Comportamiento | Nivel | Archivo | Resultado |
| --- | --- | --- | --- |
| Cumplimiento de tres condiciones y reproducción de la cuarta en revisiones antiguas | Unitaria | `packages/exercises/tests/andinapay.test.ts` | Aprobado |
| Estados visibles, vigencia y finalización con tres condiciones | Componente y estado | `andina-pay-partida.component.test.tsx`, `andinaPayProgress.test.ts` | Aprobado |
| Correo con el adjunto original | Unitaria existente | `scenarioCatalog.test.ts` | Aprobado |
| Persistencia de ambas versiones y rechazo de resultados manipulados | Integración localizada | `andeanpay-evidence.integration.test.ts` | Aprobado |

### Pruebas

| Categoría | Existentes modificadas | Nuevas | Eliminadas |
| --- | --- | --- | --- |
| Dominio | 6 | 0 | 0 |
| Componente y estado | 5 | 0 | 0 |
| Integración de evidencia | 1 | 0 | 0 |

### Validaciones

| Comando desde la raíz | Resultado | Casos | Tiempo |
| --- | --- | --- | --- |
| `pnpm --filter @cybersim/exercises exec vitest --run tests/andinapay.test.ts` | Aprobado | 42 | 2,52 s |
| `pnpm --filter @cybersim/frontend exec vitest --run tests/components/andina-pay-partida.component.test.tsx tests/andinaPayProgress.test.ts tests/scenarioCatalog.test.ts` | Aprobado | 32 | 12,40 s |
| `pnpm test:integration:fast` | Aprobado | 7 frontend + 34 backend | 6,57 s + 15,90 s de Vitest |
| `pnpm typecheck` | Aprobado | 5 workspaces | No medido por separado |
| `pnpm build` | Aprobado | Backend y frontend | Vite 24,69 s |
| `pnpm exec biome check --write` sobre los 10 archivos de código, estilos y pruebas de esta tarea con `--error-on-warnings` | Aprobado | Lint y formato | 172 ms |
| `git diff --check` sobre los archivos de la tarea | Aprobado | Sin errores de espacios | No medido por separado |
| `pnpm test:integration` | Bloqueado al iniciar PostgreSQL desechable | Ningún caso de la suite completa | 181 ms hasta el fallo |

Docker denegó acceso a `npipe:////./pipe/dockerDesktopLinuxEngine` al runner oficial. El build mantuvo la advertencia de tamaño del bundle de frontend superior a 500 kB.

### Rendimiento

La línea base local del archivo de AndinaPay fue de 42 pruebas en 1,36 s. La ejecución final de los mismos 42 casos fue de 2,52 s con otras validaciones en paralelo. Estos tiempos no permiten atribuir una diferencia de rendimiento al ajuste. El límite de integración sigue en 180 s.

### Garantías residuales y Definition of Done

**Cumplido:** revisión del estándar y guías de diseño, cambios acotados a AndinaPay, versionado de la revisión, conservación de expedientes y adjunto, pruebas pertinentes, tipos, lint, formato, compilación y documentación. La validación automatizada se limita a componentes e integración.

**Pendiente:** suite oficial con PostgreSQL por acceso a Docker, revisión visual humana y CI remoto.

### Estado

Cambio implementado con validaciones locales de dominio, interfaz e integración rápida aprobadas. La validación oficial completa queda pendiente por el bloqueo de Docker.

## Validación del entorno cargado por el servicio

### Cambio realizado

Se conserva una copia de todas las variables que el servicio cargó al iniciar o reiniciar. La condición «El servicio utiliza la configuración guardada» las compara con los valores guardados. Despliegue muestra los valores cargados y avisa si hay cambios pendientes. La revisión versión 3 usa la comparación completa y las revisiones 1 y 2 conservan sus reglas.

### Cobertura

| Comportamiento | Nivel | Archivo | Resultado |
| --- | --- | --- | --- |
| Cambiar cada una de las cinco variables deja pendiente la configuración hasta reiniciar | Unidad | `packages/exercises/tests/andinapay.test.ts` | Aprobado |
| Un intento anterior sin variables cargadas registra la configuración al reiniciar y puede terminar una entrega ya congelada | Unidad | `packages/exercises/tests/andinapay.test.ts` | Aprobado |
| Reabrir la partida conserva el valor guardado y el valor en uso por separado | Tienda frontend | `apps/frontend/tests/andinaPayProgress.test.ts` | Aprobado |
| Las tres versiones de revisión se reproducen y guardan. Un resultado alterado se rechaza | Integración HTTP y evidencia | `apps/backend/tests/integration/evidence/andeanpay-evidence.integration.test.ts` | Aprobado |

### Pruebas

| Categoría | Existentes modificadas | Nuevas | Eliminadas |
| --- | --- | --- | --- |
| Dominio | Comparación antes y después del reinicio y dos casos de compatibilidad | Cuatro variantes en el caso parametrizado | 0 |
| Frontend | Persistencia de la revisión y de las variables cargadas | 0 | 0 |
| Integración | Validación de las versiones y conservación de resultados | 0 | 0 |

### Validaciones

| Comando | Resultado | Casos | Tiempo |
| --- | --- | --- | --- |
| `pnpm --filter @cybersim/exercises exec vitest --run tests/andinapay.test.ts` | Aprobado | 46 | 1,70 s de Vitest |
| `pnpm --filter @cybersim/frontend exec vitest --run tests/andinaPayProgress.test.ts tests/caseNotifications.test.ts tests/components/andina-pay-partida.component.test.tsx` | Aprobado | 46 | 7,82 s de Vitest |
| `pnpm test:integration:fast` | Aprobado | 7 frontend y 34 backend | 3,74 s y 9,76 s de Vitest |
| `pnpm exec biome check --error-on-warnings` en los ocho archivos de código y pruebas | Aprobado | Lint y formato | 104 ms |
| `pnpm typecheck` | Aprobado | 5 paquetes | Sin medición independiente |
| `pnpm build` | Aprobado | Backend y frontend | Vite compiló en 19,04 s |
| `pnpm test:integration` | Bloqueado por acceso al motor de Docker | PostgreSQL sin iniciar | 138 ms hasta el fallo |

### Rendimiento

La reproducción inicial falló con las cuatro variables distintas del token. La integración rápida completó ambas suites. El presupuesto de 180 s se conserva y la duración de la suite completa queda pendiente de medición con PostgreSQL disponible.

### Garantías residuales y Definition of Done

**Cumplido**. Se revisaron el estándar y las guías de autoría. Las pruebas cubrieron cada variable, la persistencia al reabrir, la lectura de revisiones anteriores y el rechazo de un resultado manipulado. Aprobaron dominio, frontend, integración rápida, tipos, lint, formato y compilación. Vite conservó el aviso de tamaño del bundle.

**Pendiente**. La integración oficial con PostgreSQL se detuvo por falta de acceso a `npipe:////./pipe/dockerDesktopLinuxEngine`. La validación visual humana y CI remoto quedan por comprobar.

## Validación de confirmaciones por acción — 17 de diciembre de 2026

### Cambio realizado

Se retiraron los avisos emergentes de decisión y configuración en `andinaPayNotifications.ts`, conservando la bitácora y los avisos históricos. Variables de entorno confirma el guardado o el error junto a la variable; Despliegue muestra el nombre actual de los valores en uso, el aviso de cambios pendientes, las confirmaciones únicas de inicio o reinicio y los errores correspondientes; Intervención conserva «Decisión registrada» o «Decisión sin registrar» como estado de actividad; y Comprobación usa el nombre y los resúmenes actuales de la condición «El servicio usa las variables guardadas». La revisión pasó a `andinapay-review-4`, conservando la reproducción por versión de las revisiones 1, 2 y 3 y adaptando la presentación de sus resultados sin reescribirlos.

### Cobertura

| Comportamiento | Nivel de prueba | Archivo | Resultado |
| --- | --- | --- | --- |
| Guardado nuevo, guardado sin cambio y error de guardado junto a la variable | Componente | `apps/frontend/tests/components/andina-pay-workspace.component.test.tsx` | Aprobado |
| Título de valores en uso, cambios pendientes, confirmación única por reinicio y carga histórica sin comprobar | Componente | `apps/frontend/tests/components/andina-pay-workspace.component.test.tsx` | Aprobado |
| Inicio y reinicio sin cambios pendientes y errores exactos sin confirmación de éxito | Componente | `apps/frontend/tests/components/andina-pay-workspace.component.test.tsx` | Aprobado |
| Sin avisos emergentes de decisión o configuración al guardar una nota | Unidad | `apps/frontend/tests/caseNotifications.test.ts` | Aprobado |
| Nombre y resúmenes de la condición actual y reproducción de la redacción histórica por versión | Unidad | `packages/exercises/tests/andinapay.test.ts` | Aprobado |
| Condición actual y resumen de éxito en Comprobación | Componente | `apps/frontend/tests/components/andina-pay-partida.component.test.tsx` | Aprobado |
| Validación de revisiones 1, 2, 3 y 4 en el backend | Integración | `apps/backend/tests/integration/evidence/andeanpay-evidence.integration.test.ts` | Aprobado |

### Pruebas

| Categoría | Existentes modificadas | Nuevas | Eliminadas |
| --- | --- | --- | --- |
| Dominio | 0 | 1 | 0 |
| Notificaciones | 1 | 1 | 0 |
| Componentes | 3 | 7 | 0 |
| Integración backend | 1 | 0 | 0 |

### Validaciones

| Comando | Resultado | Casos | Tiempo |
| --- | --- | --- | --- |
| `pnpm --filter @cybersim/exercises exec vitest --run tests/andinapay.test.ts` | Aprobado | 47 | 1,30 s |
| `pnpm --filter @cybersim/frontend exec vitest --run tests/caseNotifications.test.ts tests/andinaPayProgress.test.ts` | Aprobado | 37 | 1,91 s |
| `pnpm --filter @cybersim/frontend exec vitest --run tests/components/andina-pay-partida.component.test.tsx tests/components/andina-pay-workspace.component.test.tsx` | Aprobado | 13 | 4,85 s |
| `pnpm lint` | Aprobado | 815 archivos | 2,00 s |
| `pnpm typecheck` | Aprobado | 5 paquetes | Sin medición independiente |
| `pnpm test:unit` | Aprobado | 27 + 30 + 226 + 82 + 229 | 2,40 s / 3,79 s / 13,66 s / 5,84 s / 17,53 s de Vitest |
| `pnpm test:components` | Aprobado | 27 archivos, 108 | 46,85 s |
| `pnpm test:infra` | Aprobado | 7 | 246 ms |
| `pnpm test:integration:safety` | Aprobado | 3 | 191 ms |
| `pnpm test:integration:fast` | Aprobado | 10 frontend y 50 backend | 2,44 s y 7,75 s de Vitest |
| `pnpm build` | Aprobado | Backend y frontend | Vite compiló en 20,55 s |
| `node infra/integration/run.mjs` | Aprobado | 61 backend y 10 frontend | 28 360 ms, dentro del presupuesto de 180 s |

### Rendimiento

La ejecución específica de AndinaPay pasó de 42 a 47 casos y completó en 1,30 s con otras validaciones en paralelo; la diferencia no permite atribuir impacto de rendimiento. La integración oficial completa quedó en 28,36 s, dentro del objetivo de 120 s y del presupuesto de 180 s.

### Garantías residuales y Definition of Done

**Cumplido.** Se leyeron el estándar y las guías; se aplicaron cambios acotados a AndinaPay y su documentación; las pruebas cubrieron confirmaciones, errores, estados de servicio, compatibilidad de revisiones y adaptación de presentación; aprobaron lint, formato, tipos, unidades, componentes, integración rápida, build e integración oficial con presupuesto de tiempo.

**Pendiente.** Revisión visual humana del navegador y ejecución en CI remoto.

### Estado

Completado localmente con CI pendiente.

### Ajuste posterior: «Explicación inicial» al guardar la primera nota

La notificación de AndinaPay dejó de depender de la actividad de exploración refrescada al abrir el panel. Ahora se emite cuando existe al menos una nota guardada en el registro de actividad (`registry.notes`), por lo que aparece en el momento de guardar la primera nota. `hasExploredCaseResources` se conserva para el resto de comprobaciones compatibles.

También se alineó la detección del diagnóstico guardado con el flujo actual editable (`work.diagnosisDraft`, entregables y borradores), de modo que «Explicación registrada», «Intervención» y «Comprobaciones» aparecen al guardar el diagnóstico sin esperar al sellado de la entrega.

Validaciones ejecutadas: `caseNotifications.test.ts` y anuncios de notificaciones (24 casos, 3,01 s), `pnpm --filter @cybersim/frontend run test:unit` (32 archivos, 230 casos, 9,02 s), `pnpm test:components` (27 archivos, 109 casos, 24,06 s), `pnpm lint` (815 archivos, 1,54 s) y typecheck del frontend aprobado.
