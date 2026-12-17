# BibliotecaViva · análisis y encargo de rediseño

## Análisis de la implementación actual

Revisión estática del recorrido desde el catálogo hasta la entrega, sobre la base Git `3eeee3c` y el árbol de trabajo de CyberSim. La guía de aplicación es [implementar ejercicios con el patrón de AndinaPay](../../guides/implementar-ejercicios-con-el-patron-andinapay.md). Se contrastaron el [alcance publicado de BibliotecaViva](bibliotecaviva-alcance-implementado.md), su [investigación técnica](investigacion/89-bibliotecaviva.md) y los capítulos «Evaluación de competencias en escenarios 3D» y «Del desempeño a la competencia del perfil» de la base de conocimiento local.

| Prioridad | Hallazgo verificable | Efecto en el estudiante y cambio propuesto |
| --- | --- | --- |
| Alta | `BibliotecaVivaPartida.tsx` usa `canWork`, resincroniza la pestaña con `bibliotecaVivaPhaseIndex` y muestra requisitos para desbloquear fases. `state/phases.ts` calcula la fase con `noticeRead`, `sealedDiagnosis`, `interventionReady` y `artifactSubmitted`. | El expediente se comporta como un formulario lineal. Pasar de actividad parece un logro técnico. Dar acceso a las cinco vistas y mostrar hechos del trabajo sin saltar de pestaña. |
| Alta | `submitDiagnosis` sella el diagnóstico. El editor exige `sealedDiagnosis`. El cierre ofrece «No lo sé» como ruta de desbloqueo y exige confirmar para un texto propio. | Se incentiva escribir algo para avanzar y la hipótesis que cambia al investigar queda fuera de su editor original. Guardar un diagnóstico revisable, con texto directo y notas opcionales. Preservar sellos anteriores como hechos reales de intentos antiguos. |
| Alta | Intervención repite el estado técnico del editor, la consigna y las etiquetas de notas. «Pasar a verificación» requiere un cambio aplicado y una decisión. | El botón registra un trámite y bloquea incluso una comprobación inicial. Dejar en Partida la decisión escrita. En el editor quedan las acciones reales de preparar, guardar y aplicar. |
| Alta | Verificación exige seleccionar dos ejecuciones, escribir una interpretación y congelar la versión. La entrega separa «Entregar versión», «Confirmar entrega», «Presentar informe» y «Confirmar cierre y obtener recibo». `prepareBibliotecaVivaSnapshot` exige la entrega técnica anterior para aceptar el informe. | Para presentar el trabajo se deben satisfacer formas específicas de registrar pruebas. La revisión actual llega tarde para corregir. Crear una comprobación accesible durante el trabajo y un único cierre para intentos nuevos o abiertos. El servidor debe aceptar un informe de trabajo incompleto. |
| Alta | Comprobación y cierre recorren `work.verification.checks` y muestran IDs, propiedades y evidencia interna. El evento «Comportamiento comprobado» se deriva de dos ejecuciones elegidas. | La pantalla expone detalles de la batería y sugiere una conclusión demasiado amplia a partir de dos ejecuciones. Mostrar pocas condiciones públicas con el resultado de la versión en uso. Conservar consultas propias, revisión automática y batería docente con procedencias independientes. |
| Alta | `simplified.ts` separa funcionamiento legítimo, reproducción del reporte y separación entre valores y consulta. Los tests ya muestran que quitar apóstrofos o acortar el título puede incumplir la propiedad de seguridad. En `BibliotecaVivaAppWindow.tsx` sí se ejecutan búsquedas contra SQLite aislado. | La continuidad del buscador es comprobable y depende del cambio. Debe permanecer visible. Un resultado vacío en el caso del reporte es insuficiente para dar luz verde si la consulta sigue alterando la entrada o si la búsqueda falló. Usar el contrato existente del caso para comprobar privacidad y funcionamiento. |
| Alta | El portal registra una búsqueda incluso si `record_execution` dio error, porque `registry.record` está después del `catch`. El estado general del resultado además comunica «La consulta no devolvió préstamos» ante un rechazo, un error SQL o un fallo técnico. | Puede quedar una traza de ejecución que la partida no conserva, y el alumno puede confundir un fallo con un resultado vacío. Registrar la ejecución vinculada a su revisión y dar un estado propio a cada resultado. |
| Media | VS Code muestra dos «Ver cambios», conserva un panel lateral de `historial.py` más allá de ese archivo y repite el código como vista previa. Las opciones usan etiquetas de mecanismos y el portal repite la opción seleccionada junto a la versión. | Cuesta distinguir la versión que se está leyendo, la guardada y la aplicada. Mostrar el texto de la versión una sola vez, una comparación cuando aporte y nombres neutrales que permitan elegir por el código. |
| Media | El portal duplica hora, SQL, parámetros y otros datos en `Mis préstamos` y en `Registro de consultas`. Allí muestra `Ana Demo · S101` u otros códigos. «Usar esta búsqueda» copia el texto de la consulta y conserva la sesión actual. | La operación suena a que copia la sesión o ejecuta la búsqueda. Mostrar resultados simples en el portal y detalles expandibles en el registro, con los mismos nombres y un botón que describa lo que copia. |
| Media | Encargo contiene «Ir a la oficina» y «Abrir Correo». Otras fases enlazan al portal o al editor. Correo también tiene tres accesos. El aviso inicial tiene una ruta heredada en `TarjetaLogNuevo` y hechos derivados en `bibliotecaVivaNotifications.ts`. | Se multiplican rutas y mensajes para las mismas acciones. Mantener un acceso directo al correo al empezar, el escritorio para abrir las herramientas y una notificación inicial deduplicada. No forzar el zoom solo por navegar a Oficina. |
| Media | `CaseEvidenceController.ts` exporta como pruebas del estudiante únicamente las ejecuciones seleccionadas en la entrega técnica. El ledger tiene una rama de entrega directa específica de AndinaPay. | El rediseño requiere coordinar UI, tienda, contrato de caso y persistencia. Una pantalla con «Entregar» encima de los bloqueos anteriores seguiría exigiendo los mismos formularios o congelaría trabajo inválidamente. |
| Baja | `LevelSelectionMenuList.tsx` dice «Blinda consultas del historial», y el texto de introducción, correo, notificaciones y productos repite la consigna. | La tarjeta debe presentar un síntoma. Los demás textos deben informar el encargo, el dato que se está leyendo o el efecto de una acción, una sola vez por superficie. |

La intervención conserva el alcance del perfil simplificado. El estudiante puede investigar en Correo, el registro del portal y el proyecto, y cambiar el bloque que realmente ejecuta el buscador. La única actividad nueva para el alumno es pulsar **Comprobar intervención** para obtener los resultados de la versión que está en uso. El informe conserva el razonamiento y deja espacio para lo que falte por resolver. No se justifica añadir un gestor de datos, simular una reparación de red ni volver a activar las funciones de la especificación ampliada.

La investigación local favorece evidencias situadas y límites claros para su interpretación. El ejemplo de `catalogo.py` es material de trabajo autorizado y permite razonar por comparación. La edición con alternativas muestra una decisión técnica acotada. Las búsquedas ejecutadas por el estudiante permiten examinar qué exploró. Los focos muestran el estado de la intervención, y la interpretación de competencia requiere examinar también el diagnóstico, las notas, las acciones y el informe. El piloto deberá comprobar que esos productos figuran en los expedientes y que la interfaz permite llegar a ellos sin explicar la respuesta.

Como línea base, aprobaron 14 pruebas seleccionadas de tienda local, notificaciones y catálogo. Los 21 casos que quedaron fuera del filtro y la integración del recorrido nuevo no forman parte de esta validación. El encargo de abajo especifica un cambio pendiente de implementar.

## Prompt para el agente implementador

### 1. Objetivo y alcance

Rediseña únicamente BibliotecaViva (`cwe-89-bibliotecaviva`, catálogo 102) según [implementar ejercicios con el patrón de AndinaPay](../../guides/implementar-ejercicios-con-el-patron-andinapay.md). Lee también `AGENTS.md`, `docs/guides/estandar-de-testing.md`, `docs/guides/estandar-de-fases-de-ejercicios.md`, `docs/guides/diseno-de-orientacion-ayudas-y-evidencias.md` y `docs/project/ejercicios/bibliotecaviva-alcance-implementado.md`. Usa los textos literales de este encargo. En las tablas, las llaves representan datos dinámicos. Omite las etiquetas de implementación que no están en la columna de texto visible.

Mantén el caso en su posición del catálogo, su oficina, sus dispositivos, Correo, el portal y VS Code. La intervención sigue acotada a elegir, guardar y aplicar una consulta del historial. Mantén el campo libre de título, las sesiones sintéticas y su aislamiento, el fixture y los registros iniciales, el ejemplo de código en `catalogo.py`, y la batería docente. El escenario sigue usando SQLite aislado. No introduzcas conexiones a sistemas externos, insumos nuevos de ataque, otro control editable ni una segunda simulación de administración. No cambies el tutorial, AndinaPay ni los otros ejercicios. Usa cambios comunes solo donde el contrato compartido lo requiera y conserva sus pruebas.

La ruta queda así:

1. Entrar a Partida, abrir Correo desde Encargo y encontrar el reporte.
2. Explorar el portal, el Registro de consultas y los archivos de VS Code en el orden que decida el estudiante.
3. Escribir y revisar su diagnóstico y su decisión cuando tenga algo que registrar.
4. Guardar y aplicar un cambio de consulta. El portal usa la versión aplicada.
5. Pulsar **Comprobar intervención** para ver el resultado de las condiciones, antes o después de un cambio. Las búsquedas que el estudiante haga en el portal se conservan de forma independiente.
6. Escribir un informe breve y pulsar **Entregar**. La recepción también admite una intervención incompleta.

### 2. Partida, catálogo y navegación

Archivos principales:

- `apps/frontend/src/data/escenarios/escenarioEjercicios.ts`
- `apps/frontend/src/visual/features/escenarios-simulados/components/LevelSelectionMenuList.tsx`
- `apps/frontend/src/visual/features/bibliotecaviva/components/BibliotecaVivaPartida.tsx`
- `apps/frontend/src/visual/features/bibliotecaviva/state/phases.ts`
- `apps/frontend/src/visual/features/escenarios-simulados/pages/VistaOficina.tsx`
- `apps/frontend/src/visual/features/bibliotecaviva/state/briefing.ts` y `windowRequests.ts`

| Elemento | Texto literal |
| --- | --- |
| Título de catálogo | BibliotecaViva: un historial inesperado |
| Línea corta de catálogo | Préstamos ajenos en el historial |
| Descripción de catálogo | Una estudiante encontró préstamos de otras personas en su historial. Investiga qué ocurrió y comprueba los efectos de tu cambio. |
| Título de Partida | BibliotecaViva |
| Introducción | BibliotecaViva permite a los estudiantes consultar sus préstamos. Una estudiante informó que el buscador de su historial mostró también préstamos de otras personas. |
| Encargo común | Formas parte del equipo técnico de la biblioteca. Investiga lo ocurrido, decide qué cambiar y comprueba si el historial funciona como debería. En el informe, explica qué pudiste comprobar y qué quedó pendiente. |
| Desplegable | Recursos del caso |
| Contenido del desplegable | En el PC de BibliotecaViva encontrarás Correo con el aviso, BibliotecaViva con el buscador y el Registro de consultas, y Visual Studio Code con el proyecto. Solo puedes editar la consulta del historial. Las notas son opcionales. |
| Navegación de fases | Actividades del expediente |
| Fase activa | Actividad {n} de 5 |
| Estado cuando hay expediente abierto | Trabajo abierto · Puedes volver a cualquier actividad. |
| Sincronización sin red | Sin conexión. Tu trabajo se conserva en este equipo. |
| Fallo de sincronización | No se pudo sincronizar tu trabajo. Revisa la conexión y vuelve a intentarlo. |
| Fallo de guardado local | No se pudo guardar tu trabajo en este equipo. |
| Sesión en solo lectura | Este intento está en solo lectura. |

Fija `selected` a Encargo al entrar a Partida por primera vez. Después, un cambio de estado o una respuesta de red no mueve la pestaña elegida. Elimina `canWork` y el índice derivado para bloquear o señalar fases. Usa `aria-current` para la vista elegida. La columna de estado describe el dato registrado. Evita el estado de tarea «Entregado» antes de que cierre la partida, la marca verde por cambiar de pantalla y el contador de requisitos.

| Actividad | Texto en su panel | Estado bajo el título de la actividad |
| --- | --- | --- |
| Encargo | Lee el aviso de la biblioteca para conocer el incidente. | Aviso sin consultar / Aviso consultado |
| Investigación | Explica qué crees que ocurre y qué observaciones apoyan tu explicación. Puedes cambiarla si encuentras algo nuevo. | Sin diagnóstico registrado / Diagnóstico guardado |
| Intervención | Registra qué decidiste cambiar y por qué. El cambio se realiza en Visual Studio Code. | Decisión sin registrar / Decisión registrada |
| Comprobación | Revisa si el portal está usando el cambio guardado, si protege los préstamos ajenos y si las búsquedas habituales siguen funcionando. | Sin comprobar / Comprobación desactualizada / {n} de 3 condiciones cumplen / Comprobación incompleta |
| Entrega | Explica qué ocurrió, qué cambiaste, qué muestran los resultados y qué quedó pendiente. | Trabajo abierto / Confirmación pendiente / Entrega recibida |

Elimina «Producto esperado», los listados de requisitos, «Consulta», las consignas repetidas y los bloques técnicos duplicados. En Encargo conserva **Abrir Correo**. Quita «Ir a la oficina», «Abrir Visual Studio Code» y «Abrir BibliotecaViva» de las fases. La barra de navegación lateral debe abrir Oficina aunque todavía no se haya leído el aviso. Usa el mecanismo de entrada a Partida del escenario y elimina solo la dependencia de BibliotecaViva del reconocimiento de la introducción si obliga a pulsar un botón extra. El acceso directo al correo puede enfocar el PC y abrir esa ventana. Navegar a Oficina por su control normal conserva la gestión habitual de cámara.

### 3. Investigación, intervención y notas

En Investigación muestra un solo editor con etiqueta **Diagnóstico**. El texto de la fase ya explica qué escribir. Si el estudiante tiene dudas, deja que las explique en el mismo campo. Elimina «Presentar diagnóstico», la confirmación de diagnóstico, «No lo sé» como acción de desbloqueo y el texto de la fase ya entregada. Guarda los cambios con el mecanismo de borradores existente. Conserva una cadena legible entre el texto escrito, las notas seleccionadas y la copia guardada.

En Intervención, muestra un solo editor con etiqueta **Decisión de intervención**. Quita «Pasar a verificación», la consigna duplicada, el bloque de revisiones, el estado del editor y el aviso sobre la etiqueta Acciones. Mantén el registro real de guardado y aplicación en VS Code. Una decisión escrita puede coexistir con un cambio aún sin aplicar y el estudiante puede comprobar en ambos estados.

En ambos editores usa **Adjuntar notas** como título de un selector opcional, **Notas adjuntas** cuando haya selección y **Quitar nota** para retirarla. Investigación permite Observaciones. Intervención permite Acciones. Entrega permite Observaciones y Acciones. Si no hay notas disponibles, omite el selector vacío. Si ya hay notas seleccionadas, conserva su texto y su referencia por revisión exacta. Reutiliza la composición de texto y validación de `DeliverableNotesPanel.tsx` y `caseNotes.ts`. Si el componente compartido no admite esta presentación, agrega una opción compatible para BibliotecaViva. Evita cambiar la presentación actual de AndinaPay.

En `BibliotecaVivaVsCodeWindow.tsx` retira la dependencia de `sealedDiagnosis` para editar. La capacidad de editar se deriva del archivo seleccionado y de que el intento esté abierto y tenga permiso de escritura. La tienda debe aplicar ese mismo límite a los comandos de mutación. Los intentos históricos que ya congelaron la parte técnica mantienen ese bloqueo y pueden terminar su informe.

### 4. Correo, descubrimiento y avisos

En `data/mailbox.ts` usa el mismo remitente, dirección, ID y fecha del aviso. Actualiza los siguientes campos:

| Campo | Texto literal |
| --- | --- |
| Asunto | Préstamos ajenos en el historial |
| Vista previa | Una estudiante vio préstamos de otras personas en su historial. |
| Saludo | Hola, equipo: |
| Primer párrafo | Una estudiante inició sesión y buscó en su historial de préstamos. El resultado incluyó préstamos de otras personas. |
| Segundo párrafo | Dejé las búsquedas relacionadas con el aviso en el Registro de consultas de BibliotecaViva. El proyecto del buscador está abierto en Visual Studio Code. |
| Tercer párrafo | Necesitamos saber qué ocurrió y recuperar el funcionamiento del historial. |
| Firma | Lucía |

En `BibliotecaVivaMailWindow.tsx` elimina sus tres botones de abrir herramientas. Ajusta el montaje en `hardening-de-dispositivos/pages/Dispositivos.tsx` y pasa solo las propiedades que siga usando. Conserva las referencias del correo, el evento de lectura y la navegación normal del escritorio.

En `case-notifications/bibliotecaVivaNotifications.ts` y la ruta heredada de `TarjetaLogNuevo.tsx`, deja un solo aviso inicial y una sola confirmación de lectura por intento. Coordina `legacyNotice.ts`, `compileScenario.ts` y las claves existentes de deduplicación para que una revisión de textos o una recarga no repita un aviso ya emitido. Conserva las notificaciones históricas registradas.

| Disparador | Título | Texto literal |
| --- | --- | --- |
| Aviso disponible, aún no leído | Nuevo mensaje de la biblioteca | Hay un aviso sobre el historial de préstamos. Puedes leerlo en Correo, en el PC de BibliotecaViva. |
| Lectura confirmada | Aviso consultado | Ya consultaste el aviso de la biblioteca. |

Quita los avisos automáticos de materiales, explicación inicial, paso a intervención, paso a comprobaciones, resultados de cada búsqueda, «Comportamiento comprobado», entrega técnica y solicitud de informe. Las respuestas de búsqueda viven en el portal, la recepción en Entrega y las incidencias donde se originan. No añadas botones ni pistas a las notificaciones.

### 5. Visual Studio Code

Trabaja en `components/BibliotecaVivaVsCodeWindow.tsx`, `data/project.ts`, `styles/BibliotecaVivaEditor.module.css` y los metadatos de alternativas en `packages/exercises/src/bibliotecaviva/simplified.ts` si corresponde. Preserva los archivos y las anotaciones de archivo y bloque. En `README.md`, dentro del proyecto simulado, deja estos párrafos:

> El buscador muestra los préstamos de la persona que inició sesión. Filtra por el texto del título. Con el campo vacío, muestra todos los préstamos de esa persona.
>
> `src/historial.py` contiene el buscador. `src/catalogo.py` contiene la consulta del catálogo.

Muestra los controles de consulta solo con `src/historial.py` abierto. Usa el área principal de código para mostrar el bloque de la alternativa que se está preparando. Elimina el segundo bloque «Vista previa del bloque» y unifica los dos «Ver cambios». Muestra **Ver cambios** solo si existe una diferencia respecto a la versión en uso y **Volver al código** cuando la comparación esté abierta. La comparación muestra esas dos versiones. La lista permite examinar las cuatro alternativas con **Opción 1**, **Opción 2**, **Opción 3** y **Opción 4**, en el orden existente, sin añadir adjetivos o marcas de recomendación. Conserva las identidades de las alternativas en los datos. Si en algún lugar se muestra una variante con su nombre antiguo por tratarse de un registro histórico, no alteres sus bytes.

| Elemento o estado | Texto literal |
| --- | --- |
| Alcance del editor | Puedes cambiar la consulta del historial. Los demás archivos son de solo lectura. |
| Acciones del editor | Editar consulta / Cerrar edición / Guardar cambios / Aplicar cambios / Descartar borrador |
| Etiqueta del selector | Opciones de consulta |
| Identidad de la versión inicial | Versión inicial |
| Identidad de la revisión guardada o aplicada | Versión {n} |
| Estado normal | En uso en el portal: {versión}. |
| Si hay un borrador | Hay cambios sin guardar. |
| Si hay un cambio guardado | Cambio guardado. El portal sigue usando {versión}. |
| Tras aplicar | El portal ya está usando {versión}. |
| Consulta cerrada para una entrega | Esta entrega es de solo lectura. |
| Guardado fallido | No se pudieron guardar los cambios. |
| Aplicación fallida | No se pudo aplicar el cambio. El portal sigue usando {versión}. |

Desactiva **Guardar cambios** si no hay borrador, **Aplicar cambios** si no hay una revisión guardada aplicable o aún hay un borrador, y **Descartar borrador** si no hay borrador. Descartar vuelve al último archivo guardado o aplicado. No cambies el motor en respuesta a la vista previa o a un guardado. «En uso» corresponde a la revisión que utiliza el portal y su identidad se conserva en las búsquedas. Refleja los cambios desde la tienda, sin adivinar qué versión está en uso a partir del texto mostrado. Mantén los eventos de revisión guardada y aplicada una vez por operación.

### 6. Portal y Registro de consultas

Trabaja en `components/BibliotecaVivaAppWindow.tsx`, `styles/BibliotecaVivaApp.module.css`, `engine.ts` y el código que compone las referencias de búsqueda. Conserva la capacidad de buscar texto libre, con las reglas del perfil simplificado. Preserva la sesión de prueba como control del simulador separado del texto del título. No incluyas los IDs internos de sesiones en las etiquetas principales. Conserva el mapa de identidades y los valores almacenados.

| Superficie | Elemento | Texto literal |
| --- | --- | --- |
| Encabezado | Título | BibliotecaViva |
| Encabezado | Sesión identificada | Sesión: {nombre} |
| Encabezado | Sesión ausente | Sin sesión |
| Vistas | Pestañas | Mis préstamos / Registro de consultas |
| Buscador | Política y uso | Solo puedes ver tus préstamos. Con el título vacío, se muestra todo tu historial. |
| Buscador | Campo, ayuda y botón | Título / Escribe parte del título / Buscar |
| Buscador | Consulta en curso | Buscando… |
| Buscador | Versión aplicada | Versión en uso: {versión}. |
| Buscador | Sin coincidencias en una ejecución correcta | No se encontraron préstamos para esa búsqueda. |
| Buscador | Rechazo por sesión ausente | Inicia una sesión de prueba para buscar. |
| Buscador | Error de consulta | El buscador no pudo completar esta consulta. Puedes ver el detalle en el Registro de consultas. |
| Buscador | Fallo del entorno | No se pudo ejecutar la búsqueda por un fallo del simulador. |
| Buscador | Resultado previo al cambio | Resultado de {versión}. Haz una búsqueda para ver qué devuelve la versión en uso. |
| Buscador | Búsqueda no conservada | No se pudo guardar esta búsqueda en el registro. |
| Buscador | Título de la tabla | Resultados |
| Registro | Ayuda breve | Aquí están las búsquedas del aviso y las que hagas en el portal. |
| Registro | Cargando registros iniciales | Cargando las búsquedas del aviso… |
| Registro | Error al cargar esos registros | No se pudieron cargar las búsquedas del aviso. |
| Registro | Búsqueda original del incidente | Búsqueda del aviso |
| Registro | Estado breve de una fila | Completada / Sin sesión / Error de consulta / Fallo del simulador |
| Registro | Copia del texto | Copiar a Mis préstamos |
| Control de sesión | Etiqueta y opciones | Sesión de prueba / Ana / Bruno / Sin sesión |

En la tabla de préstamos, muestra **Préstamo**, **Título**, **Autor**, **Estudiante** y **Fecha** si representan columnas existentes. Presenta los nombres **Ana**, **Bruno** y **Cora** de forma consistente en la sesión y el campo «Estudiante». Las referencias anotables pueden conservar identificadores de consulta cuando identifican un evento real, como en el registro. No muestres el código de sesión como parte del nombre de la persona.

Retira el volcado técnico de «Mis préstamos», el texto de instrucciones al pie del formulario y los contadores decorativos. Muestra una sola vez los detalles de cada entrada en su detalle expandible del Registro de consultas. Etiquetas exactas del detalle: **Hora**, **Sesión**, **Texto buscado**, **Consulta ejecutada**, **Valores de la consulta**, **Préstamos devueltos**, **Versión usada**, **Estado** y **Detalle del error** solo si hay un error pertinente. Para datos ausentes usa **Campo vacío**, **Sin valores separados**, **No se ejecutó una consulta** y **Ninguno**, según el campo. Conserva las consultas iniciales y el orden que identifica la del aviso. Identifica ese evento por su referencia de origen, sin marcar como registro histórico una búsqueda nueva que coincide con su texto.

El único botón de copia cambia al buscador y rellena el título. La sesión no se cambia y el botón no ejecuta la consulta. Vincula cada resultado nuevo a la revisión que usó, incluso cuando se aplica una versión distinta mientras la operación está pendiente. Si la ejecución no se guardó, el aviso lo indica y no se registra como prueba guardada. «Sin coincidencias» se reserva para `ok` sin filas. Conserva el texto anterior en el registro al aplicar cambios. En una entrega cerrada conserva la consulta de resultados; desactiva las operaciones que modificarían el expediente.

### 7. Comprobación automática de la intervención

Archivo de vista `components/BibliotecaVivaPartida.tsx`. Lógica compartida en el dominio simplificado de BibliotecaViva y en `state/caseProgress.ts`. Integra la operación con el estado autorizado del caso. Usa la infraestructura de SQLite aislado y los contrastes ya presentes para emitir hechos de la versión aplicada. Extrae o reutiliza el cálculo pertinente del dominio. La vista no deduce resultados leyendo el texto de una alternativa ni ejecuta toda la batería docente para luego filtrarla. Mantén `verifyBibliotecaVivaSimplified` como batería independiente de la entrega. Sus IDs, consultas internas, propiedades y evidencias detalladas quedan fuera de la UI del estudiante.

| Fila visible | Cumple si | No cumple si | Resumen cuando cumple / cuando no cumple |
| --- | --- | --- | --- |
| El portal usa la versión guardada | La versión que ejecuta el portal coincide con el último cambio guardado, o sigue usando correctamente la versión inicial si todavía no hay otro cambio guardado. | Hay una revisión guardada distinta de la aplicada. Un borrador sin guardar, por sí mismo, no cambia la condición. | El portal usa la versión guardada. / Hay un cambio guardado que el portal todavía no usa. |
| El buscador protege los préstamos de otras personas | La versión aplicada conserva la identidad de sesión y trata el texto buscado como dato. El contraste existente del reporte se completa y respeta el alcance permitido. | Una búsqueda muestra préstamos ajenos, el cambio altera el significado del texto introducido o la consulta falla por la forma en que quedó configurada. | La búsqueda respetó el historial de cada sesión comprobada. / El buscador aún no protege el historial en todas las búsquedas comprobadas. |
| Las búsquedas habituales siguen funcionando | La versión aplicada conserva los resultados legítimos de los casos de perfil simplificado pertinentes, incluido el historial propio completo y la búsqueda por parte del título. | Devuelve filas distintas de las esperadas, cambia el sentido del filtro o rompe una consulta normal. | Las búsquedas habituales devolvieron los préstamos esperados. / Alguna búsqueda habitual no devolvió los préstamos esperados. |

Usa para privacidad las comprobaciones internas ya definidas que corresponden al constructor editable y a la identidad de la sesión. No agregues a la pantalla la prueba de modificación de datos, la sonda interna de fallos o controles invariables para todas las alternativas. El caso debe detectar que una entrada se modificó aunque el resultado quede vacío. Conserva los resultados legítimos por identidad y los límites del fixture. Un error de consulta provocado por el cambio es distinto de una interrupción de SQLite, del worker o del adaptador. La interrupción se presenta como **Sin comprobar**. Si no puede determinarse su causa, conserva ese estado neutral. Evalúa la condición de versión por separado para que pueda informar incluso si el motor falla.

| Estado o elemento | Texto literal |
| --- | --- |
| Botón en estado normal | Comprobar intervención |
| Botón mientras se ejecuta | Comprobando… |
| Encabezado de las filas | Condiciones de la intervención |
| Etiquetas con símbolo y color | Cumple / No cumple / Sin comprobar |
| Aún no se ha ejecutado | Pulsa Comprobar intervención para revisar la versión en uso. |
| Cambió la versión guardada o aplicada | La versión cambió. Vuelve a comprobar la intervención. |
| Falló una condición por incidencia | No se pudo comprobar esta condición por un fallo del simulador. |
| Las tres condiciones son vigentes y cumplen | Objetivo técnico de la intervención cumplido. |

El botón funciona con la versión inicial y queda disponible después de cualquier cambio, aunque Diagnóstico o Decisión estén vacíos. Elimina los formularios de intención, interpretación, selección de dos búsquedas, entrega técnica y revisión de códigos. Muestra una instantánea de las condiciones actuales y un aviso cuando una revisión previa pierda vigencia. No mantengas en verde un resultado de una versión anterior. La partida presentada muestra el resultado que se conservó con la entrega sin ejecutar el motor de nuevo para representarlo.

Identifica cada revisión automática con ID, versión de reglas, versión de datos, momento, revisión en uso, identidad de la configuración guardada y resultado por condición. Firma el conjunto de datos que afecta al resultado. Un guardado que deja una versión pendiente invalida la afirmación de coincidencia anterior. Aplicar una versión invalida la revisión previa. Cambiar una nota, escribir un borrador de consulta sin guardarlo o cambiar la sesión manual del portal conserva la vigencia de la revisión automática cuando los contrastes usan sus propias sesiones del fixture. Captura el estado al empezar, y conserva como anterior un resultado devuelto después de otro guardado o aplicación. Bloquea el doble clic mientras se ejecuta.

El servidor valida la captura contra las reglas de su versión y la procedencia contra las revisiones conocidas. Conserva las incidencias del simulador como evidencia de disponibilidad. Los resultados que afirman cumplimiento o incumplimiento necesitan las comprobaciones autorizadas de esa captura. Para casos donde el servidor pueda informar un resultado técnico y el cliente haya experimentado una incidencia, conserva la incidencia del cliente con su procedencia. Nunca sustituye un resultado verificado por un verde supuesto.

### 8. Entrega única y compatibilidad

Archivos de la ruta completa:

- `apps/frontend/src/visual/features/bibliotecaviva/state/caseProgress.ts` y `components/BibliotecaVivaPersistence.tsx`
- `packages/exercises/src/bibliotecaviva/case.ts`
- `apps/backend/src/attempt/infrastructure/CaseEvidenceController.ts`
- `packages/attempt-ledger/src/caseEvidence.ts`
- `packages/scenario-contract/src/caseEvidence.ts` y `src/attempt.ts` si es necesario adaptar el contrato

Presenta un editor **Informe final** con notas opcionales y la frase **Se guardarán tu diagnóstico, tu decisión, la versión en uso, tus búsquedas y el informe. Después de entregar, el trabajo será de solo lectura.**. En caso de guardar una revisión automática, inclúyela en la copia sin pedir que el alumno elija filas. Junto al editor basta la situación de la versión que va a conservarse, con el texto **Versión en uso: {versión}.**. Cuando hay un cambio guardado pendiente añade **Tu último cambio está guardado. La entrega conservará la versión que usa el portal.**. Si el alumno desea aplicar ese cambio puede regresar por la navegación habitual. El informe permite describir una intervención incompleta o una causa que no pudo determinar. El texto libre basta para entregar.

| Estado | Texto literal |
| --- | --- |
| Acción principal | Entregar |
| En curso | Enviando entrega… |
| Vacío al intentar enviar | Escribe el informe antes de entregar. |
| Fallo antes de confirmar el expediente | No se pudo enviar la entrega. Tu trabajo se conserva. |
| Confirmación global pendiente tras registrar el expediente | Tu informe está guardado. Falta confirmar la recepción. |
| Acción en estado pendiente | Reintentar confirmación |
| Éxito con los recibos necesarios | Entrega recibida. |
| Caso anterior con parte técnica ya cerrada | La versión que entregaste se conserva. Puedes completar el informe final. |

Implementa una operación de cierre en tienda que tome el informe y la copia exacta de diagnóstico vigente, decisión, revisión aplicada, notas, ejecuciones y comprobaciones con sus versiones. Para el nuevo flujo, prepara el checkpoint final en el servidor sin exigir los checkpoints antiguos de diagnóstico o entrega técnica. La decisión de flujo se basa en una versión de contrato validada y el estado del intento en el servidor. El ledger debe registrar el artefacto efectivo y la explicación con el mismo cierre. Reutiliza el patrón de AndinaPay en el ledger o extiéndelo de manera compatible; no uses campos, identificadores o banderas de AndinaPay como valores de BibliotecaViva.

Entrega adelantada, comprobación ausente, resultado rojo, diagnóstico vacío o cambio pendiente son estados posibles del trabajo. Conserva el estado que corresponde y acepta el informe si el envío es válido. No exijas `interventionReady`, dos IDs elegidos ni interpretación por separado en el flujo nuevo. La batería docente sigue generándose del lado servidor para la revisión que usa el portal, incluyendo cuando el resultado técnico sea desfavorable. Protege notas, propiedad del intento, versión y contenido confirmado con las validaciones existentes. No conviertas borradores o datos incompatibles en una nueva entrega sin autorización.

Conserva tres procedencias:

| Registro | Qué contiene |
| --- | --- |
| Búsqueda del estudiante | La operación que ejecutó en el portal y se conservó, con entrada, sesión, resultado, momento y revisión. Conserva la procedencia de «consulta ejecutada» aunque el resultado contenga filas ajenas. |
| Revisión automática solicitada | Las condiciones de una ejecución del botón, agrupadas con su versión efectiva y resultado. Un resultado antiguo sigue asociado a su versión. |
| Batería docente | Contrastaciones internas del lado servidor para la revisión presentada. |

Las búsquedas iniciales conservan su origen. Ni estas búsquedas precargadas ni los contrastes docentes se exportan como pruebas hechas por el estudiante. Los resultados que reclamen haber pasado y las verificaciones de propiedad se validan contra la revisión y fixture correspondientes. Un fallo de infraestructura conserva su categoría. Un fallo de guardado no genera una prueba de estudiante atribuida a una copia que no quedó almacenada.

Usa `CaseSubmissionClient` y el cierre de la bitácora existentes. Distingue envío de expediente y confirmación general. Una doble pulsación o un reintento después de perder la respuesta debe conservar la identidad de la operación, reaprovechar los recibos que ya existan y evitar duplicados. Si se guardó el expediente y falló la confirmación general, muestra **Reintentar confirmación** en la misma vista, sin reenviar el informe. Deja la sola lectura cuando el expediente se haya confirmado y muestra **Entrega recibida.** solo cuando se tengan las confirmaciones aplicables. Preserva el borrador al abrir otro curso, recuperar la sesión o resolver conflictos de versión mediante las rutas existentes.

Versiona el nuevo flujo y la revisión visible. Mantén el perfil, fixture y verificador docente en su versión vigente mientras su semántica permanezca igual. Conserva la lectura de snapshots anteriores. Un intento abierto sin entrega técnica puede pasar a la interfaz nueva conservando su diagnóstico, notas, revisiones y búsquedas. Una entrega técnica histórica sin informe conserva su copia congelada y permite presentar el informe con el mismo control de Entrega. Una entrega cerrada queda intacta. Conserva los checkpoints y recepciones históricos. Evita inventar un diagnóstico inicial «sellado antes de editar» si el alumno escribió su explicación después. El servidor debe asociar esa propiedad solo al modo histórico que realmente lo garantizaba.

### 9. Aceptación y validación

Revisa las pruebas existentes antes de editarlas. Usa fixtures que ya están en el repositorio para las comprobaciones del caso y pruebas de integración que ejerciten el contrato real de persistencia. Conserva las garantías anteriores que todavía apliquen. Cambia las aserciones que hoy exigen pantallas, pasos o notificaciones retirados. Todos estos casos deben tener evidencia según el estándar:

| Nivel | Qué debe comprobar |
| --- | --- |
| Componente · Partida | Cinco actividades con nombres y estados literales. Puedes abrir Comprobación y Entrega al iniciar. Ningún acuse técnico cambia la actividad elegida. No aparecen confirmaciones de diagnóstico ni versión técnica, lista de requisitos, IDs de la batería o un plan de pruebas. |
| Componente · editores | Diagnóstico, decisión e informe admiten texto directo y notas opcionales. La edición de consulta está disponible durante el intento abierto y el modo de solo lectura desactiva los cambios. Aparecen un solo control de comparación y un solo bloque de código. |
| Dominio · versiones | Guardar se distingue de aplicar. El portal sigue usando la versión anterior hasta aplicar. La revisión detecta un cambio guardado pendiente aunque el buscador de la versión aplicada ya funcione. Un borrador sin guardar deja vigente la revisión. |
| Dominio · revisión pública | Comprueba la versión inicial, una versión válida, las alternativas que alteran el texto y el fallo de motor. Las condiciones pueden tener resultados diferentes. El éxito completo requiere las tres condiciones. |
| Frontend · portal | La búsqueda legítima muestra resultados de la revisión aplicada. Distingue sin coincidencias, sin sesión, error de consulta y fallo del simulador. Copiar del registro prepara el título sin ejecutar ni cambiar sesión. No genera prueba guardada si falla el registro. |
| Frontend · notificaciones | Una emisión y una confirmación de lectura por intento. Ningún aviso se duplica por la ruta heredada, por recargar o por nuevas búsquedas. |
| Frontend · persistencia | Los textos y notas sobreviven a una recarga. Las búsquedas y revisiones anteriores conservan su configuración, y editar texto no cambia la vigencia. Si se cambia de revisión durante una operación, el resultado se conserva con la revisión que la ejecutó. |
| Integración · cierre | Un intento nuevo puede entregar un informe con la versión inicial, sin diagnóstico ni comprobaciones, y otro con una intervención válida conserva la revisión en uso, los textos, notas y evidencia. El informe inconcluso conserva la evaluación técnica correspondiente. |
| Integración · integridad | Rechazo de condiciones alteradas, revisión ajena o nota de otro intento. Las búsquedas propias, revisiones automáticas y contrastes docentes quedan identificados de acuerdo con su fuente. |
| Integración · recuperación y compatibilidad | Reintento tras perder respuesta, parcial y doble pulsación. La entrega histórica congelada admite su informe sin reescribir la evidencia. La entrega cerrada se consulta sin mutar sus bytes. |

Puntos de prueba existentes. Añade una prueba enfocada solo para la garantía nueva que no esté cubierta.

- `packages/exercises/tests/bibliotecaviva-simplified.test.ts`
- `apps/frontend/tests/bibliotecaViva.test.ts`
- `apps/frontend/tests/caseNotifications.test.ts`
- `apps/frontend/tests/exerciseCatalog.test.ts`
- `apps/frontend/tests/components/case-notification-announcements.component.test.tsx`
- `apps/backend/tests/integration/evidence/bibliotecaviva-evidence.integration.test.ts`

Ejecuta dominio, componentes aislados, integración pertinente, tipos, lint y build según el estándar. Corre PostgreSQL mediante el runner oficial cuando corresponda, con el presupuesto de 180 segundos y sin automatización de navegador. Actualiza `bibliotecaviva-alcance-implementado.md` con los estados y recorridos que implementaste. Cierra con el informe de validación y Definition of Done del repositorio. Indica qué aprobó, qué quedó pendiente y las causas comprobadas. No hagas push ni merge.
