# BibliotecaViva — alcance implementado

> **Nota de estrategia vigente:** la cobertura se reparte entre dominio,
> componentes aislados e integración headless/PostgreSQL. La estrategia actual
> no usa E2E ni Playwright.

**Estado:** integrado en la oficina 3D y rediseñado con el patrón de AndinaPay:
revisión automática de tres condiciones, entrega única con informe, notas
opcionales y compatibilidad con intentos históricos. Esta página describe la
versión implementada y la distingue de la especificación completa de
[`cwe-89-bibliotecaviva.md`](./cwe-89-bibliotecaviva.md).

## Identidad y versiones

- Catálogo: id `102`, slug `bibliotecaviva-consultas-seguras`, caso
  `cwe-89-bibliotecaviva`, forma `A`.
- Título visible: «BibliotecaViva: un historial inesperado».
- Línea corta: «Préstamos ajenos en el historial».
- Descripción: «Una estudiante encontró préstamos de otras personas en su
  historial. Investiga qué ocurrió y comprueba los efectos de tu cambio.»
- Aparece inmediatamente después de AndinaPay en el catálogo publicado.
- La tarjeta no revela SQL Injection ni la reparación.
- Se conservan `bibliotecaviva-simple-1` (perfil), `bibliotecaviva-simple-fixtures-1`
  (fixtures) y `bibliotecaviva-simple-verifier-1` (verificador docente). El flujo
  nuevo se versiona como `bibliotecaviva-flow-2`; la revisión visible como
  `bibliotecaviva-review-2`. Las revisiones históricas `bibliotecaviva-review-1`
  se conservan y se reproducen con su texto original; la vista actual adapta su
  presentación sin reescribirlas.

## Recorrido del estudiante

Partida mantiene cinco actividades sin bloqueos ni marcas de requisitos. La
primera vez se abre en Encargo; los cambios de estado y las respuestas de red
respetan la pestaña elegida. El estudiante puede visitar cualquier actividad y
entregar una intervención incompleta.

1. **Encargo.** La introducción presenta la plataforma de préstamos de la
   biblioteca universitaria y explica cómo los estudiantes usan su historial.
   Luego presenta el incidente y el encargo común. El desplegable «Recursos del
   caso» remite al aviso en Correo, sin botón de acción. El estado alterna
   «Aviso sin consultar» / «Aviso consultado».
2. **Investigación.** Un solo editor «Diagnóstico» con notas opcionales de
   Observaciones y guardado con borradores, con la misma presentación compartida
   de AndinaPay. Estado: «Sin diagnóstico registrado» / «Diagnóstico guardado»
   / «Diagnóstico presentado».
3. **Intervención.** Un solo editor «Notas de la intervención» con notas
   opcionales de Acciones, con la presentación compartida de AndinaPay. Estado:
   «Decisión sin registrar» / «Decisión registrada».
4. **Comprobación.** Botón «Comprobar intervención» («Comprobando…» durante la
   ejecución) y las tres condiciones visibles con etiquetas «Cumple», «No cumple»
   y «Sin comprobar», mediante el componente compartido de resultados de
   revisión. Estado bajo el título: «Sin comprobar», «Comprobación
   desactualizada», «{n} de 3 condiciones cumplen» o «Comprobación incompleta».
5. **Entrega.** Aviso de trabajo posterior a la entrega, editor compartido de
   informe con notas opcionales de Observaciones y Acciones, vista previa del
   trabajo presentado y acción «Entregar», sin referencias visibles a versiones.
   Estado: «Trabajo abierto», «Confirmación pendiente» o «Entrega recibida».

La navegación lateral abre Oficina aunque el aviso no se haya leído; la entrada
desde el catálogo abre Partida. El acceso directo a Correo enfoca el PC y abre
la ventana.

## Oficina y Redes

La oficina `BibliotecaViva` contiene cuatro dispositivos con tipos existentes:

- `PC de BibliotecaViva` (workstation).
- `Servidor de BibliotecaViva` (server).
- `Servidor de datos` (server).
- `Router de la oficina` (router).

Todos pertenecen a la red local `BibliotecaViva`. No se dibuja una conexión a
Internet ni se exige reparar la red. La topología de Redes se deriva del ECS y
reutiliza las mismas referencias de anotación que la escena 3D.

## Correo y notificaciones

- Correo conserva remitente, dirección, ID y fecha del aviso, con asunto
  «Préstamos ajenos en el historial» y el texto literal del encargo. La ventana
  no tiene botones de herramientas; el aviso sigue marcando lectura y navegando
  por el escritorio.
- El panel «Mensajes» conserva las dos tarjetas iniciales: «Nuevo mensaje de la
  biblioteca» (texto literal) y, tras la lectura, «Aviso consultado» («Ya
  consultaste el aviso de la biblioteca.»).
- Se añaden cuatro confirmaciones verdes, una vez por intento, con identificadores
  estables e independientes de las familias históricas retiradas:
  - «Diagnóstico guardado»: «Tu explicación quedó guardada en Partida. Puedes
    actualizarla mientras el intento siga abierto.» Requiere diagnóstico con
    contenido, guardado local exitoso y confirmación de sincronización vigente;
    no basta con abrir el editor, pulsar teclado ni un guardado fallido.
  - «Cambio aplicado»: «El servicio web de BibliotecaViva ya usa el cambio que
    guardaste en Visual Studio Code.» Aparece la primera vez que Despliegue
    confirma la carga de un cambio pendiente al iniciar o reiniciar, sin
    depender de la opción elegida ni del diagnóstico.
  - «Comprobación registrada»: «Veo que acabas de realizar una comprobación.
    Revisa que todo esté bien.» Aparece con la primera revisión guardada sin
    incidencias del instrumento, aunque alguna condición resulte «No cumple».
  - «Entrega recibida»: «Recibimos tu informe y el trabajo que presentaste.»
    Requiere informe confirmado y cierre final, con las mismas evidencias de
    recibo y cierre que muestra Partida; una confirmación pendiente no la activa.
- Los cuatro eventos son independientes y se anuncian con un aviso flotante breve
  no bloqueante además de permanecer en «Mensajes». Recargar, cambiar de pantalla
  o repetir una acción ya confirmada no los reanuncia. En un intento anterior con
  evidencia suficiente las tarjetas se muestran al consultar «Mensajes» sin
  anunciarse como nuevas; si falta evidencia, se omiten. Cada intento conserva su
  propio historial.
- Están retiradas las notificaciones automáticas de materiales, explicación,
  pasos, resultados por búsqueda, comportamiento, entrega técnica y solicitud de
  informe. Las claves históricas se resuelven sin borrar registros previos.
- `compileScenario.ts` y `legacyNotice.ts` apuntan el evento del aviso a Correo
  sin modificar el manifiesto publicado ni su hash.

## Visual Studio Code

- `README.md` contiene los dos párrafos literales sobre el buscador y los
  archivos. El alcance del editor permite cambiar solo la consulta del historial.
  `datos/esquema.sql` muestra únicamente las definiciones de tablas, sin los
  `INSERT` de datos de ejemplo que usa el simulador.
- La edición de `src/historial.py` está disponible desde el inicio del intento,
  con el diagnóstico vacío y sin necesidad de leer el aviso, abrir Correo o
  registrar una decisión. La condición anterior que exigía un diagnóstico sellado
  bloqueaba el editor; ahora el permiso depende del archivo, del cierre de la
  entrega y del permiso de escritura real de la sesión (`registry.canWrite`),
  conservado también en las operaciones de la tienda.
- Los controles de consulta aparecen únicamente con `src/historial.py` abierto:
  «Editar archivo» / «Cerrar edición», «Guardar cambios» y «Descartar borrador».
  «Guardar cambios» y «Descartar borrador» están visibles desde que se abre el
  archivo y se habilitan solo cuando existe un borrador. «Ver cambios» aparece
  solo si hay diferencias. Los demás archivos son de solo lectura.
- La lista «Opciones de consulta» permite examinar «Opción 1» a «Opción 4» sin
  marcas de recomendación, conservando las identidades históricas.
- El área principal muestra el código de la alternativa en preparación. Hay un
  único «Ver cambios» / «Volver al código», visible solo si existe diferencia
  respecto a los cambios que usa el portal; la comparación identifica los lados
  como «Antes» y «Después», sin nombres ni números de versión.
- El editor indica «Hay cambios sin guardar», «Cambios guardados», «Esta entrega
  es de solo lectura.» o «Este intento está en solo lectura.» cuando corresponde.
  Los intentos cerrados y las sesiones sin permiso de escritura conservan el modo
  de solo lectura.
- Guardar conserva los cambios y registra el guardado. El portal sigue ejecutando
  los cambios ya cargados hasta que el servicio se inicia o reinicia.

## Despliegue

- En el PC de BibliotecaViva, la aplicación «Despliegue» muestra el servicio web
  y su estado, sin filas de nombres ni números de versión. Si existe un cambio
  pendiente, muestra «Hay cambios guardados pendientes de cargar».
- «Iniciar» y «Reiniciar» cargan los cambios guardados y confirman «El servicio
  ya usa los cambios guardados» cuando se cargan. Los borradores se conservan en
  el editor.
- «Detener» pausa las búsquedas y la comprobación del portal. El registro
  histórico sigue disponible y conserva internamente la revisión de cada
  búsqueda. Al reanudar sin cambios pendientes, sigue siendo válida una
  comprobación previa de los mismos cambios.
- El estado del servicio se conserva con el intento. Los intentos anteriores
  comienzan con el servicio en ejecución si todavía no tenían ese dato. Si
  falla el guardado de una operación, se conserva el estado anterior para
  reintentar. Los controles quedan bloqueados en solo lectura.

## Portal y Registro de consultas

- Encabezado «BibliotecaViva», sin indicador ni selector visible de sesión;
  pestañas «Mis préstamos» y «Registro de consultas».
- Buscador con política y uso, campo «Título» (ayuda «Escribe parte del título»)
  y botón «Buscar» («Buscando…» durante la ejecución), sin línea de versión
  activa.
- Se distinguen resultado correcto, cero coincidencias («No se encontraron
  préstamos para esa búsqueda.»), sesión ausente, error de consulta y fallo del
  simulador. Un resultado obtenido antes del último cambio avisa: «Este resultado
  es de una búsqueda anterior al último cambio. Vuelve a buscar para ver el
  resultado actual».
- Cada búsqueda conserva internamente la revisión usada aunque se aplique otra
  mientras está pendiente. Si el guardado falla, se muestra el aviso literal y la
  búsqueda no figura como prueba conservada.
- Las búsquedas iniciales (`BV-015`, `BV-016`, `BV-017`) se conservan sin mostrar
  identificadores ni etiqueta de incidente; las búsquedas con título vacío
  muestran «Campo vacío» con la etiqueta naranja.
- Los detalles aparecen una sola vez, en la entrada expandible del Registro, en
  una superficie clara, con «Hora», «Sesión», «Texto buscado», «Préstamos
  devueltos», «Consulta ejecutada» y «Detalle del error» cuando corresponde. Se
  retiraron «Valores de la consulta», «Versión usada» y «Estado» del detalle; el
  estado permanece en la fila principal. Los datos ausentes usan «Campo vacío»,
  «No se ejecutó una consulta» y «Ninguno».
- «Copiar a Mis préstamos» cambia a la pestaña de préstamos, rellena el título,
  conserva la sesión y no ejecuta la búsqueda.
- Una entrega cerrada permite consultar resultados y desactiva las operaciones
  que modificarían el expediente.

## Comprobación automática de la intervención

- Tres condiciones visibles e independientes:
  «El portal usa los cambios guardados», «El buscador protege los préstamos de
  otras personas» y «Las búsquedas habituales siguen funcionando».
- La evaluación usa SQLite aislado y reglas de dominio reales, sin deducir el
  resultado del texto o del nombre de una alternativa y sin exponer la batería
  docente. El navegador usa un evaluador asíncrono sobre el worker SQLite; el
  servidor usa el evaluador síncrono con el mismo fixture.
- La condición de cambios guardados se evalúa por separado del motor para poder
  informarla aunque el simulador falle. Un error de consulta es incumplimiento;
  una interrupción del worker o del adaptador produce «Sin comprobar».
- Cada revisión se persiste en `state.reviews` con ID, versión de reglas, versión
  de datos, momento, revisión en uso, identidad/firma de la configuración
  guardada, resultados por condición e incidencias con procedencia.
- Guardar un cambio pendiente invalida la afirmación de coincidencia. Cargar
  una versión al reiniciar invalida la revisión anterior. Un borrador sin guardar, las notas o
  la sesión manual del portal preservan la vigencia. La comprobación captura el
  estado al empezar y conserva el resultado vinculado a la versión comprobada si
  el estado cambia durante la ejecución. El doble clic queda bloqueado.
- El servidor valida los resultados declarados contra la configuración y los
  datos de la revisión, conserva las incidencias del cliente con su procedencia y
  rechaza condiciones inventadas o revisiones desconocidas.
- Los textos de estado y éxito son literales: «Pulsa Comprobar intervención para
  revisar el estado actual.», «Hay cambios desde la última comprobación. Vuelve a
  comprobar la intervención», «No se pudo comprobar esta condición por un fallo
  del simulador.» y «Objetivo técnico de la intervención cumplido.». En una
  partida presentada se muestra la revisión conservada sin volver a ejecutar el
  motor y con su presentación adaptada a la redacción actual.

## Entrega única y compatibilidad

- El editor «Informe final» admite texto libre y notas opcionales; basta el
  texto libre para entregar. No muestra referencias visibles a versiones y avisa
  del cambio guardado pendiente cuando existe sin cargar.
- Estados: «Entregar», «Enviando entrega…», «Escribe el informe antes de
  entregar.», «No se pudo enviar la entrega. Tu trabajo se conserva.», «Tu
  informe está guardado. Falta confirmar la recepción.», «Reintentar
  confirmación» y «Entrega recibida.».
- El cierre de la tienda captura informe, diagnóstico, decisión, revisión
  aplicada, notas, ejecuciones y revisiones en `work.closure`. El servidor lo
  normaliza y valida al preparar el checkpoint final `report`; no exige los
  checkpoints históricos de diagnóstico ni entrega técnica. El ledger registra el
  artefacto y la explicación en el mismo cierre y conserva la idempotencia por
  identificador de operación.
- El flujo nuevo (`versions.flow = bibliotecaviva-flow-2`) genera la batería
  docente del servidor para la revisión en uso aunque el resultado técnico sea
  desfavorable. Se retiran como requisitos `interventionReady`, los IDs de
  búsqueda seleccionados y la interpretación separada.
- Tres procedencias quedan separadas en la evidencia: búsqueda del estudiante
  (`bibliotecaviva_search`), revisión automática solicitada
  (`automatic_intervention_review`) y batería docente del servidor.
- Compatibilidad: un intento abierto sin entrega técnica pasa al flujo nuevo
  conservando diagnóstico, notas, revisiones y búsquedas; una entrega técnica
  histórica congelada admite completar el informe con «La entrega que realizaste
  se conserva. Puedes completar el informe final.»; una entrega cerrada conserva
  sus datos, checkpoints y recibos en solo lectura. El sello de diagnóstico solo
  se usa cuando el modo histórico y sus datos lo garantizan.

## Notas, bitácora y entregables

- Se reutilizan el modo de anotación, la bitácora, la selección de notas y la
  persistencia confirmada de AndinaPay. Los componentes `DeliverableNotesPanel`,
  `DiagnosisNotesPanel`, `ReviewConditionsSection` y
  `PresentedDeliverablePreview`, junto con los estilos de Partida, viven en la
  carpeta compartida `case-partida` y los usan AndinaPay, BibliotecaViva y los
  demás ejercicios investigados.
- Las notas opcionales usan «Adjuntar notas», «Notas adjuntas» y «Quitar nota»;
  el selector vacío se omite. Investigación admite Observaciones, Intervención
  Acciones y Entrega ambas.
- Son anotables el correo, cada consulta, el resultado de una búsqueda, los
  archivos, el bloque `buscar_prestamos`, los dispositivos y las redes.
- BibliotecaViva conserva su propio estado técnico: no usa el estado
  criptográfico de AndinaPay. Los recursos usan el prefijo `bibliotecaviva:`.

## Perfil simplificado frente a la ficha completa

La ficha completa describe tres filtros (título, autor, fecha), paginación,
permisos de base de datos, sondas de escritura, errores públicos y un préstamo
disputado. La versión implementada **no** incorpora esos controles como tareas:
el problema y la solución quedan conectados por un único campo de título y la
separación entre SQL y valores. El modelo completo de
`packages/exercises/src/bibliotecaviva/model.ts` y su batería se conservan sin
debilitarse.

## Verificación ejecutada

- `pnpm test:unit` — scenario-contract 27, attempt-ledger 30, exercises 178,
  backend 82 y frontend 200 pruebas aprobadas.
- `pnpm test:components` — 16 archivos, 57 pruebas aprobadas, incluidas
  `biblioteca-viva-partida`, `biblioteca-viva-editor`,
  `biblioteca-viva-app` y `case-notification-announcements`.
- `pnpm test:infra` — 7 pruebas aprobadas.
- `pnpm test:integration:safety` — 3 pruebas aprobadas.
- `pnpm --filter @cybersim/backend run test:integration:fast` — 6 archivos,
  38 pruebas aprobadas.
- `pnpm --filter @cybersim/frontend exec vitest --run tests/integration` — 7
  pruebas aprobadas.
- `node infra/integration/run.mjs` — `status: passed`, presupuesto 180 s,
  objetivo 120 s; 27 417 ms totales (33,4 s de reloj), backend 9 archivos y 49
  pruebas, frontend 1 archivo y 7 pruebas, todas aprobadas.
- `pnpm lint`, `pnpm typecheck` y `pnpm build` aprobados.

## Validación del detalle del Registro y de los textos sin versiones — 17 de diciembre de 2026

### Cambio realizado

- Se retiraron del detalle desplegable del Registro de consultas «Valores de la consulta», «Versión usada» y «Estado»; el estado permanece en la fila principal. El detalle usa una superficie clara del portal, reorganiza los campos en dos columnas y mantiene la consulta ejecutada en monoespaciado con ajuste de líneas.
- Se retiraron las referencias visibles a versiones del portal, el editor, el comparador, Despliegue, Comprobación y Entrega.
- La revisión automática pasó a `bibliotecaviva-review-2`; las revisiones `bibliotecaviva-review-1` conservan su texto original para la reproducción histórica y la presentación actual adapta su redacción.
- Guardar en Visual Studio Code mantiene el cambio pendiente hasta que Despliegue inicia o reinicia el servicio; la búsqueda, la comprobación y la entrega conservan internamente sus revisiones y vínculos.

### Validaciones

| Comando | Resultado | Casos | Tiempo |
| --- | --- | --- | --- |
| `pnpm --filter @cybersim/exercises exec vitest --run tests/bibliotecaviva.test.ts tests/bibliotecaviva-simplified.test.ts` | Aprobado | 35 | 14,71 s |
| `pnpm --filter @cybersim/frontend run test:unit` | Aprobado | 232 | 13,75 s |
| `pnpm --filter @cybersim/frontend run test:components` | Aprobado | 27 archivos, 111 | 31,97 s |
| `pnpm test:integration:fast` | Aprobado | 10 frontend y 51 backend | 3,86 s / 8,14 s |
| `pnpm --filter @cybersim/frontend run build` | Aprobado | Frontend | Vite 18,39 s |
| `pnpm typecheck` | Aprobado | 5 paquetes | Sin medición independiente |
| `pnpm lint` | Aprobado | 820 archivos | 1,34 s |
| `node infra/integration/run.mjs` | Aprobado | 62 backend y 10 frontend | 29 366 ms, dentro del presupuesto de 180 s |

### Pendientes del entorno

- La revisión visual manual del tema claro en navegador y la ejecución en CI remoto no se ejecutaron en esta sesión.
- Los cambios quedan locales, sin commit, push ni merge.

## Validación de edición inicial y confirmaciones de «Mensajes» — 17 de diciembre de 2026

### Causa del bloqueo del editor y corrección

- Causa: `BibliotecaVivaVsCodeWindow.tsx` calculaba `canEdit` exigiendo
  `state.sealedDiagnosis !== null`, por lo que un intento nuevo no podía editar
  `src/historial.py` hasta sellar el diagnóstico. Además, la interfaz no
  contrastaba el permiso de escritura de la sesión con el guardado/descarte y la
  tienda no rechazaba todas las mutaciones en solo lectura.
- Corrección: `canEdit` ahora depende de que el archivo sea `src/historial.py`,
  la entrega no esté cerrada y `registry.canWrite` sea verdadero; la tienda
  impide seleccionar borrador, guardar, descartar y actualizar trabajo cuando no
  hay permiso de escritura. Se conservan el bloqueo de intentos cerrados y los
  permisos ante conflictos de sesión. Guardar deja el cambio pendiente hasta que
  Despliegue inicia o reinicia el servicio.

### Confirmaciones implementadas

- `bibliotecaVivaNotifications.ts` deriva las cuatro tarjetas de evidencia
  persistida con IDs `bv:diagnosis-saved`, `bv:change-applied`,
  `bv:review-registered` y `bv:delivery-received`, sin colisionar con los
  prefijos e IDs históricos resueltos.
- `useCaseNotifications.ts` mantiene los avisos para eventos observados en vivo y
  suprime el anuncio inicial de hitos ya presentes al abrir por primera vez un
  intento anterior; las tarjetas permanecen consultables en «Mensajes».

### Validaciones

| Comando | Resultado | Casos | Tiempo |
| --- | --- | --- | --- |
| `pnpm --filter @cybersim/exercises exec vitest --run tests/bibliotecaviva.test.ts tests/bibliotecaviva-simplified.test.ts` | Aprobado | 35 | 7,99 s |
| `pnpm --filter @cybersim/frontend run test:unit` | Aprobado | 32 archivos, 235 | 8,33 s |
| `pnpm --filter @cybersim/frontend run test:components` | Aprobado | 28 archivos, 116 | 22,77 s |
| `pnpm test:integration:fast` | Aprobado | 10 frontend y 51 backend | 3,23 s / 7,73 s |
| `pnpm --filter @cybersim/frontend run build` | Aprobado | Frontend | Vite 16,96 s |
| `pnpm typecheck` | Aprobado | 5 paquetes | Sin medición independiente |
| `pnpm lint` | Aprobado | 821 archivos | 1,18 s |
| `node infra/integration/run.mjs` | Aprobado | 62 backend y 10 frontend | 29 415 ms, dentro del presupuesto de 180 s |

### Pendientes del entorno

- La revisión visual manual en navegador y la ejecución en CI remoto no se
  ejecutaron en esta sesión.
- Los cambios quedan locales, sin commit, push ni merge.

## Límites reales

- No se usa E2E ni Playwright; la cobertura es de dominio, componentes aislados
  e integración headless/PostgreSQL.
- El worker usa `sql.js` en memoria; no hay OPFS, archivos del equipo ni red.
- Las revisiones automáticas y la batería docente comprueban las condiciones
  técnicas; la valoración del razonamiento sigue siendo docente y el simulador no
  emite una calificación de competencia.
- Las validaciones remotas de CI no se ejecutaron en esta sesión; los cambios
  quedan locales sin push ni merge.
- La revisión nativa de Gentle AI no pudo iniciarse sobre este candidato
  (37 archivos, 6957 líneas): `review start` devolvió
  `lens_context_budget_exceeded` y no creó autoridad ni recibo. Queda pendiente
  dividir el cambio en candidatos más pequeños si se desea revisión nativa.
