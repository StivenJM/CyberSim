# AndinaPay · Revisión automática de la intervención

Objetivo: rediseñar solo la sección «Comprobación» de AndinaPay como revisión automática de cuatro condiciones técnicas con persistencia, vigencia e historial compatible.
Branch: `new-branch` · Estrategia de entrega: `ask-on-risk` · Runner: `vitest` (`pnpm --filter @cybersim/exercises test:unit`, `pnpm --filter @cybersim/frontend exec vitest --run ...`, `pnpm --filter @cybersim/backend exec vitest --run ...`, `pnpm lint`, `pnpm typecheck`, `pnpm build`).

## Specs

- S1. Retirar de la interfaz de Comprobación: plan escrito (preguntas, casilla de incertidumbre y «Guardar plan»), selectores de tarjetas, botones individuales «Realizar comprobación», operaciones manuales de consulta/descifrado/escritura de prueba, formulario de interpretación e indicadores como «Interpretación guardada», y listado de ejecuciones manuales como contenido principal. Conservar notas generales, diagnóstico, decisión y explicación final en sus lugares; no borrar datos ni contratos históricos.
- S2. Mostrar explicación breve («Comprueba si tu intervención cumple los requisitos del ejercicio y si el servicio sigue funcionando.»), un único botón «Comprobar intervención» y lista de condiciones con indicadores; el estudiante no selecciona registros ni escribe explicaciones para ejecutarla. Usar el motor existente y no duplicar reglas entre frontend y backend.
- S3. Revisión automática acotada con exactamente cuatro condiciones: A «La API de AndinaPay está en ejecución» (disponibilidad `serviceStatus`, no variable guardada); B «El servicio ya no utiliza la credencial expuesta» (servicio funcionando con credencial activa, no vacía y distinta de la expuesta); C «El servicio utiliza la configuración guardada» (configuración efectiva aplicada coincide con la guardada; no basta guardar); D «Las consultas habituales siguen funcionando» (lecturas internas de los datos vigentes compartidos con el correo, sin selector ni botón individual). Cada resultado corresponde a su propia condición, sin mezclar en un booleano.
- S4. No publicar batería interna ni códigos `B1`, `Q1`, `C1`, `C4` en la interfaz; no anunciar garantía de seguridad real; no usar `SYN-001`, `tok_demo_A` ni `R01` como identificadores visibles; conservar claves internas de compatibilidad; mantener la batería docente separada; no incluir como requisito copia filtrada, datos ya salidos, controles internos, pruebas de banco ni haber escrito notas/plan/interpretación.
- S5. Estados: antes de ejecutar neutral «Sin comprobar»; tras comprobar verde y «Cumple», rojo y «No cumple»; incidencia del verificador con mensaje neutral, separada de requisito incumplido; nunca color como único canal; texto y estados accesibles. Si todas cumplen mostrar «Objetivo técnico de la intervención cumplido.», sin confundirlo con entrega recibida; no introducir bloqueo nuevo para presentar trabajo incompleto.
- S6. Cada revisión guarda momento, versión del verificador y de los datos, identificación reproducible de la configuración (firma), resultado por condición e incidencias. Si cambia configuración relevante o estado del servicio, los resultados anteriores dejan de mostrarse como vigentes y se muestra «Has realizado cambios; vuelve a comprobar tu intervención.». Detectar cambios durante la ejecución para no presentar resultados de una configuración anterior como actuales. Conservar revisiones anteriores como revisiones automáticas solicitadas por el estudiante, sin atribuirle el diseño de pruebas individuales. El backend calcula o valida los resultados persistidos; no confiar en booleanos del navegador. No migrar ni reinterpretar intentos históricos; documentar la versión del nuevo comportamiento.
- S7. Actualizar descripción, producto y resumen de la actividad para el nuevo propósito; usar lenguaje sencillo; evitar expresiones internas como «instrumentos de alcance declarado», «instantánea inmutable» u «oráculo»; sin formularios nuevos ni secuencia de instrucciones para resolver el ejercicio.
- S8. Validar como mínimo: estado inicial sin revisión, todas cumplidas, servicio detenido, credencial expuesta usada, cambio guardado no aplicado, lectura habitual fallida, incidencia del verificador separada de requisito incumplido, invalidación tras cambio relevante, ausencia de resultados vigentes incorrectos si cambia el estado durante la revisión, persistencia y reconstrucción, conservación/lectura de intentos anteriores, y ausencia de plan, selectores y botones individuales en la nueva sección. Ejecutar lint, formato, tipos, pruebas pertinentes, build e integración oficial `infra/integration/run.mjs` con presupuesto global ≤180 s; sin E2E/WebGL real/servicios externos obligatorios; documentar bloqueo si existe.
- S9. Actualizar documentación afectada; no modificar tutorial, otros escenarios ni interfaces ajenas; no hacer push ni merge.

## Tasks

| ID | Tarea | Specs | Ruta | Estado |
| -- | ----- | ----- | ---- | ------ |
| T1 | Dominio: condiciones A–D, revisión versionada, firma, vigencia, comando y replay/validación | S3, S6 | inline | hecho · `packages/exercises/src/andinapay/model.ts` |
| T2 | Contratos/persistencia: estado `reviews`, validación estricta del snapshot, validación sancionada por backend | S6 | inline | hecho · `submission.ts`, `CaseEvidenceController.ts` |
| T3 | Store: acción de revisión, normalización, vigencia, invalidez por cambios y cambio durante ejecución | S6 | inline | hecho · `caseProgress.ts` |
| T4 | UI Comprobación: explicación, botón único, lista accesible de 4 condiciones, mensajes de vigencia/resultado/incidencia, retiro de controles manuales | S1, S2, S4, S5, S7 | inline | hecho · `AndinaPayPartida.tsx`, `AndinaPayPartida.module.css` |
| T5 | Pruebas: dominio, store, componente, backend y compatibilidad histórica | S8 | inline | hecho · `andinapay.test.ts` (42), `andinaPayProgress.test.ts`, componente (5), backend integración (14 focalizada) |
| T6 | Documentación de actividad, versiones, compatibilidad y validación | S9 | inline | hecho · `andinapay-partida-fases.md`, `andinapay-entregables-confirmados.md`, `cwe-321-andinapay.md` |

## Log

### L1 — Pedido original (verbatim)

> Trabaja en C:\Users\stive\Documents\CyberSim.
>
> Rediseña únicamente la sección «Comprobación» de AndinaPay para que revise automáticamente la intervención del estudiante. Implementa el cambio completo, con sus validaciones.
>
> CONTEXTO Y OBJETIVO
>
> Actualmente la sección mezcla herramientas de investigación, consultas de datos, un plan escrito y comprobaciones manuales. Ese diseño no corresponde al propósito que quiere el propietario.
>
> La sección debe responder:
>
> «¿La intervención cumple los requisitos técnicos del ejercicio?»
>
> Debe tener un único botón «Comprobar intervención» y una lista de condiciones con indicadores verdes o rojos.
>
> Los indicadores representan el cumplimiento técnico del reto. La evaluación de competencias se realizará posteriormente mediante el análisis conjunto de notas, navegación, actuaciones y resultados. No añadas formularios para intentar resolver esa evaluación dentro de esta pantalla.
>
> REFERENCIAS OBLIGATORIAS
>
> Antes de modificar código, consulta:
>
> - AGENTS.md.
> - docs/guides/estandar-de-testing.md.
> - docs/guides/estandar-de-fases-de-ejercicios.md.
> - docs/guides/diseno-de-orientacion-ayudas-y-evidencias.md.
> - docs/project/ejercicios/andinapay-partida-fases.md.
>
> Consulta también las referencias pertinentes de C:\Users\stive\Documents\cybersim-kb, especialmente «Modelo de evidencia y validación», «Guía para evaluar las competencias de seguridad» y «Revisión del escenario AndinaPay».
>
> Esta instrucción del propietario precisa el diseño deseado: se permite mostrar el cumplimiento de los requisitos técnicos de la intervención durante el trabajo. Eso no autoriza publicar indiscriminadamente toda la batería interna del corrector.
>
> Inspecciona el estado actual del repositorio. Hay cambios anteriores que debes conservar. No reviertas, sobrescribas ni limpies trabajo ajeno.
>
> 1. SIMPLIFICAR LA SECCIÓN
>
> Retira de la interfaz de Comprobación:
>
> - El plan escrito, sus preguntas, su casilla de incertidumbre y «Guardar plan».
> - Los selectores de tarjetas.
> - Los botones individuales «Realizar comprobación».
> - Las operaciones manuales de consulta, descifrado y escritura de prueba.
> - El formulario separado de interpretación y los indicadores como «Interpretación guardada».
> - El listado de ejecuciones manuales como contenido principal de esta sección.
>
> Las notas generales, el diagnóstico, la decisión de intervención y la explicación final deben conservarse en sus lugares correspondientes. No elimines sus datos.
>
> No crees otra aplicación administrativa ni traslades estos controles a una pantalla nueva. Ese trabajo no forma parte del encargo.
>
> Conserva los contratos y datos históricos necesarios para leer y reproducir intentos anteriores. Retirar controles de la pantalla no implica borrar sus registros.
>
> 2. UNA REVISIÓN AUTOMÁTICA CON UN ÚNICO BOTÓN
>
> Presenta una explicación breve y comprensible, por ejemplo:
>
> «Comprueba si tu intervención cumple los requisitos del ejercicio y si el servicio sigue funcionando.»
>
> Añade un único botón «Comprobar intervención».
>
> Al pulsarlo, ejecuta conjuntamente las verificaciones pertinentes y muestra una lista de resultados. El estudiante no debe seleccionar registros ni escribir explicaciones para ejecutarla.
>
> Utiliza el motor y las funciones existentes siempre que sean adecuados. No dupliques reglas de negocio entre frontend y backend.
>
> 3. CONDICIONES TÉCNICAS QUE DEBEN COMPROBARSE
>
> Inspecciona las reglas actuales y construye una revisión acotada que cubra estas cuatro condiciones:
>
> A. «La API de AndinaPay está en ejecución».
> Comprueba la disponibilidad representada por el modelo. No confundas una variable guardada con el estado del servicio.
>
> B. «El servicio ya no utiliza la credencial expuesta».
> Comprueba que el servicio esté funcionando con una credencial activa, no vacía y distinta de la expuesta, conforme al contrato actual del escenario.
>
> C. «El servicio utiliza la configuración guardada».
> Comprueba que la configuración efectivamente utilizada corresponda a la guardada. No basta con haber editado o guardado una variable.
>
> D. «Las consultas habituales siguen funcionando».
> Ejecuta internamente las lecturas necesarias para verificar que el servicio recupera los datos esperados.
>
> La condición D es automática: no debe reaparecer un selector de tarjetas ni un botón individual. Su propósito es detectar que una intervención haya inutilizado el funcionamiento habitual.
>
> Usa los datos vigentes compartidos con el correo y las funciones actuales del modelo. No reintroduzcas SYN-001, tok_demo_A o R01 como identificadores visibles del cliente. Conserva las claves internas que sean necesarias para compatibilidad.
>
> No derives todas las filas de un único booleano que mezcle condiciones diferentes. Cada resultado debe corresponder realmente a la condición que afirma.
>
> No amplíes las afirmaciones: si el modelo comprueba configuración y operaciones simuladas, no anuncies una garantía completa de seguridad contra una API real.
>
> 4. QUÉ NO DEBE FORMAR PARTE DE ESTA LISTA
>
> No incluyas como requisitos para completar la intervención:
>
> - Que una copia ya filtrada deje de poder descifrarse.
> - Que desaparezcan datos que ya salieron de la empresa.
> - Controles internos que el estudiante no puede modificar.
> - Pruebas sobre algoritmos, claves incorrectas, tags alterados u otras propiedades del banco de pruebas que no representan requisitos de su intervención.
> - Haber escrito notas, un plan o una interpretación.
>
> No publiques códigos internos como B1, Q1, C1 o C4 en esta interfaz.
>
> La exposición de las copias filtradas puede seguir siendo pertinente para el informe y la revisión docente. No debe convertirse en un foco rojo imposible de corregir dentro de este reto.
>
> Mantén la batería docente separada. No la elimines simplemente porque sus comprobaciones ya no aparecen en esta pantalla.
>
> 5. SIGNIFICADO DE LOS INDICADORES
>
> Después de comprobar:
>
> - Verde y texto «Cumple» si la condición técnica se satisface.
> - Rojo y texto «No cumple» si se ejecutó correctamente la revisión y la condición no se satisface.
> - Estado neutral «Sin comprobar» antes de ejecutar.
> - Mensaje neutral de incidencia si el verificador no pudo realizar la comprobación.
>
> No conviertas un fallo del verificador en un fallo atribuido al estudiante. Tampoco ocultes un resultado funcional negativo como si fuera una incidencia de infraestructura.
>
> No utilices exclusivamente el color: incluye texto y estados accesibles.
>
> Algunas condiciones pueden cumplirse desde el estado inicial, por ejemplo que la API esté en ejecución. Eso es válido: son condiciones que la intervención debe conservar. No las describas como cambios que el alumno necesariamente realizó.
>
> Cuando todas las condiciones se cumplan, muestra:
>
> «Objetivo técnico de la intervención cumplido.»
>
> Ese mensaje no equivale a «Entrega recibida». Conserva separado el flujo de presentación y persistencia.
>
> No introduzcas un bloqueo nuevo que impida presentar un trabajo incompleto si el flujo actual lo permite.
>
> 6. VIGENCIA Y PERSISTENCIA
>
> Cada revisión debe corresponder a una misma captura del estado.
>
> Conserva al menos:
>
> - Momento de ejecución.
> - Versión del verificador y de los datos.
> - Identificación reproducible de la configuración revisada.
> - Resultado de cada condición.
> - Incidencias, cuando correspondan.
>
> Si cambia una configuración relevante o el estado del servicio, los resultados anteriores no deben seguir apareciendo como validación vigente. Muestra:
>
> «Has realizado cambios; vuelve a comprobar tu intervención.»
>
> También debes detectar cambios realizados mientras la revisión estaba ejecutándose, para no presentar resultados de una configuración anterior como actuales.
>
> Conserva las revisiones anteriores para el análisis docente. Regístralas como revisiones automáticas solicitadas por el estudiante, sin atribuirle el diseño de pruebas individuales que ejecutó el sistema.
>
> El backend debe calcular o validar los resultados que se persistan. No confíes en booleanos enviados por el navegador como evidencia autoritativa.
>
> No migres ni reinterpretes silenciosamente intentos históricos. Determina y documenta qué versión corresponde al nuevo comportamiento.
>
> 7. TEXTOS Y PROGRESO
>
> Actualiza descripción, producto y resumen de la actividad para explicar su nuevo propósito.
>
> La sección debe quedar centrada en:
>
> - Una explicación breve.
> - El botón general.
> - Las condiciones y sus resultados.
> - La vigencia de la revisión.
> - El resultado técnico conjunto.
>
> Usa lenguaje sencillo. Evita «instrumentos de alcance declarado», «instantánea inmutable», «oráculo» y otras expresiones internas en la pantalla del estudiante.
>
> No añadas nuevos formularios ni conviertas esta revisión en una secuencia de instrucciones para resolver el ejercicio.
>
> 8. VALIDACIÓN
>
> Aplica el estándar de testing y el nivel mínimo suficiente.
>
> Comprueba, como mínimo:
>
> - Estado inicial sin revisión.
> - Revisión con todas las condiciones satisfechas.
> - Servicio detenido.
> - Credencial expuesta todavía utilizada.
> - Cambio guardado pero no aplicado.
> - Lectura habitual que falla.
> - Incidencia del verificador diferenciada de un requisito incumplido.
> - Invalidación tras un cambio relevante.
> - Ausencia de resultados vigentes incorrectos cuando cambia el estado durante la revisión.
> - Persistencia y reconstrucción de los resultados.
> - Conservación y lectura de intentos anteriores.
> - Ausencia del plan, los selectores y los botones individuales en la nueva sección.
>
> Adapta las pruebas existentes y evita duplicaciones innecesarias.
>
> Ejecuta lint, formato, tipos, pruebas pertinentes y build cuando corresponda. Para la validación oficial de integración utiliza infra/integration/run.mjs y su infraestructura de seguridad, con el presupuesto global máximo de 180 segundos. No lo aumentes.
>
> No utilices E2E, automatización de navegador completo, WebGL real ni servicios externos obligatorios.
>
> Si una validación queda bloqueada, documenta el comando y la causa real. No la declares aprobada ni sustituyas PostgreSQL por datos de producción.
>
> 9. ENTREGA
>
> Actualiza la documentación afectada para que describa esta sección como revisión automática de la intervención.
>
> Entrega:
>
> - Qué cambió en la pantalla.
> - Las condiciones exactas y su implementación.
> - Cómo se determina la vigencia.
> - Cómo se conserva el historial y la compatibilidad.
> - Resultados de validación y pendientes.
>
> No modifiques el tutorial, otros escenarios ni interfaces ajenas al alcance. No hagas push ni merge.

### L2 — Decisiones de diseño

- Se añade una versión explícita del verificador de revisión (`andinapay-review-1`) y se mantiene la versión vigente de datos (`andinapay-fixtures-3`). Los intentos históricos sin revisiones se leen con `reviews: []`; no se convierten observaciones antiguas en revisiones.
- Las revisiones viven en `state.reviews` junto al resto del expediente, con captura de configuración efectiva, firma reproducible, versión, momento, condiciones e incidencias. El backend recompone cada revisión desde su captura y rechaza resultados manipulados.
- Los instrumentos manuales y la batería docente permanecen en dominio/contratos para compatibilidad e historial, pero dejan de mostrarse o ejecutarse desde la sección Comprobación.

### L3 — Implementación y evidencia

- `ANDINAPAY_REVIEW_CONDITIONS` define las cuatro condiciones exactas; `evaluateAndinaPayReview` las calcula por separado desde una captura efectiva; `applyAndinaPay` añade `run_intervention_review` y guarda `state.reviews` con versión `andinapay-review-1`, datos `andinapay-fixtures-3`, firma, captura, resultados e incidencias.
- `assertAndinaPayState`/`assertReview` validan estructura y firma; `validateReviewResults` en `prepareAndinaPaySnapshot` repite las condiciones en servidor y rechaza resultados manipulados. `CaseEvidenceController.studentTests` exporta cada revisión como una sola prueba automática solicitada por el estudiante.
- `caseProgress` añade `currentReviews`, `historicalReviews`, `latestCurrentReview`; la sección Comprobación muestra un único botón y lista accesible con texto y color; los controles manuales/plan/interpretación ya no se renderizan.
- Riesgo: `Risk: item 1 (formato persistido del expediente: nuevo campo state.reviews y snapshots históricos) + item 3 (contrato validado por backend/exportación de pruebas)`.

### L4 — Validación ejecutada

- `pnpm lint` aprobado (794 archivos); `pnpm typecheck` aprobado (5 proyectos); `pnpm --filter @cybersim/exercises test:unit` 167/167; `pnpm --filter @cybersim/frontend run test:unit` 201/201; `pnpm test:components` 38/38; `pnpm test:integration:fast` 7 frontend + 34 backend; `pnpm build` aprobado (Vite 26,53 s, advertencia preexistente de bundle >500 kB).
- `node infra/integration/run.mjs` aprobado: `totalMs` 46484, presupuesto 180000, `withinTarget: true`, 45 backend + 7 frontend; ejecución del comando 60,02 s.
- Pendientes: revisión visual humana, pilotaje educativo y CI remoto. Sin push ni merge. No se hizo commit por existir cambios ajenos sin confirmar en el árbol.
