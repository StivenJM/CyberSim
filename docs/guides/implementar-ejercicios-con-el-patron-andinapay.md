# Implementar ejercicios con el patrón de AndinaPay

Usa esta guía al crear o rediseñar un ejercicio investigativo de CyberSim. Parte del [estándar de fases](estandar-de-fases-de-ejercicios.md) y de la [guía de orientación, ayudas y evidencias](diseno-de-orientacion-ayudas-y-evidencias.md). Consulta el [estándar de testing](estandar-de-testing.md) para validar el cambio. El [expediente técnico de AndinaPay](../project/ejercicios/andinapay-partida-fases.md) documenta la implementación de referencia.

## 1. Definir una tarea que el estudiante pueda realizar

Antes de diseñar pantallas, llena esta tabla para el nuevo ejercicio. Cada acción incluida debe tener un control accesible, un efecto en el simulador y alguna forma de observar ese efecto.

| Decisión de autoría | Ejemplo de AndinaPay |
| --- | --- |
| ¿Qué recibe el estudiante? | Un aviso de Soporte con una muestra de los datos que circulaban. |
| ¿Qué puede investigar? | Relacionar el aviso y su adjunto con el proyecto de solo lectura y el historial del repositorio. |
| ¿Qué puede cambiar? | Guardar variables de entorno y controlar el servicio desde Despliegue. La credencial expuesta es el cambio relevante para el incidente. |
| ¿Qué debe seguir funcionando? | El servicio debe quedar en ejecución con la configuración que el estudiante guardó. |
| ¿Qué queda fuera de su intervención? | Las tarjetas ya difundidas y su bloqueo o reemplazo. El informe puede explicar esos límites. |
| ¿Qué recibe el docente? | Diagnóstico, decisión, informe, notas adjuntas, actividad registrada, configuración aplicada y resultados de revisión. |

Sigue una cadena por recurso evaluativo: **información → decisión posible → efecto observable**. Conserva el correo, el archivo, el registro o el control que aporta algo a esa cadena. Elimina menús y archivos auxiliares sin una decisión asociada. Una evidencia original puede vivir en un adjunto, sin repetirla detrás de otro menú. Reutiliza las aplicaciones del escritorio y la navegación de CyberSim. Añade una aplicación simulada solo cuando usarla aporte evidencia de la capacidad que se quiere observar.

Los recursos deben referirse a las mismas entidades. Si el correo muestra identificadores de documentos y tarjetas ficticias, conserva esas referencias en la evidencia relacionada. Los códigos internos de registros, instrumentos y pruebas sirven para enlazar datos. Etiqueta los controles visibles con el nombre del documento, la persona ficticia, el evento o la operación que el estudiante reconoce.

## 2. Delimitar cada actividad

Partida abre el caso. Presenta la situación, la responsabilidad del estudiante y una lista breve de recursos con sus permisos. Organiza las actividades como vistas del mismo expediente. El estudiante puede cambiar de actividad y volver a sus datos mientras el intento esté abierto. Si el caso exige un diagnóstico previo a la intervención, la restricción debe corresponder a un objetivo de evaluación definido y conservar la posibilidad de revisar la conclusión después.

| Actividad | Contenido visible | Evidencia que conserva |
| --- | --- | --- |
| **Encargo** | Situación, responsabilidad y recursos. El caso relata el síntoma con información que el estudiante puede encontrar. | Consulta del aviso, cuando se puede observar. |
| **Investigación** | Una explicación editable. Pregunta qué ocurre y qué evidencia la respalda. Admite dudas y notas opcionales. | Texto vigente y revisiones que el caso necesita conservar. |
| **Intervención** | Una decisión breve y su motivo. El cambio técnico se realiza en la aplicación que lo controla. | Decisión escrita, acción guardada y estado aplicado, cada uno con su evidencia. |
| **Comprobación** | Condiciones de resultado que dependen de la intervención. En el patrón AndinaPay, se revisan juntas con un botón. | Resultado de cada condición, momento y configuración comprobada. |
| **Entrega** | Un informe final breve, qué se conserva y aviso antes del cierre. Una acción principal para entregar. | Copia del trabajo vinculada a la confirmación del servidor. |

Un estado breve bajo cada actividad basta cuando aporta información nueva. «Diagnóstico guardado», «Decisión sin registrar» y «Sin comprobar» describen hechos. El contenido de la actividad explica la acción. Evita repetirlo en una lista de requisitos, un aviso y un bloque «Producto observable» en la misma vista. Los indicadores de estado técnico se colocan junto a la herramienta que controla ese estado.

La escritura directa debe ser suficiente para registrar la explicación. Permite adjuntar notas sin obligar a crear una para desbloquear cada actividad. Usa una única pregunta breve por decisión escrita. Si ya existe evidencia de una acción, como qué revisión se aplicó, consérvala automáticamente. Reserva el informe para la interpretación, el resultado y los límites. Si se ofrece orientación adicional según la política del ejercicio, ubícala en un área secundaria sin numerarla como actividad y registra cuándo se consultó. Si el encargo y los recursos bastan para empezar, elimina el bloque de ayudas.

## 3. Implementar la comprobación de la intervención

Para cada condición candidata, escribe una acción del estudiante que pueda modificar el resultado, el dato que demuestra el efecto y al menos un estado alcanzable donde la condición falle. Usa el estado que el servicio carga o ejecuta. Un clic en «Guardar», el texto del estudiante o el nombre de una configuración son evidencia de sus propios hechos.

| Condición propuesta | Decisión de diseño | Razón |
| --- | --- | --- |
| La API está en ejecución. | Mostrar. | Iniciar o detener el servicio cambia la condición. |
| El servicio usa una credencial distinta de la expuesta. | Mostrar. | Requiere que la credencial distinta esté en uso. |
| El servicio utiliza la configuración guardada. | Mostrar. | Guardar cualquiera de las variables puede crear una diferencia. Arrancar o reiniciar carga todas. |
| Los datos de una copia ya filtrada se pueden leer. | Tratar como antecedente o riesgo del caso. | Las acciones disponibles dejan intacta esa copia. |
| Las consultas habituales siguen funcionando. | Omitir de la revisión visible de AndinaPay. | El fallo independiente que detectaba esa fila dependía de controles de descifrado inaccesibles al estudiante. En un ejercicio con un buscador y un cambio que pueda romperlo, repetir la evaluación de pertinencia. |

En el patrón de revisión automática, **Comprobar intervención** actualiza todas las filas de una vez. Usa el símbolo y la etiqueta juntos. Emplea **Cumple**, **No cumple** y **Sin comprobar**. Muestra una explicación breve cuando aclara una causa real. Un fallo del simulador produce un resultado sin comprobar, con un aviso de incidencia. Un servicio detenido, cuando es parte del desafío, sí puede incumplir una condición. Si los datos se guardaron pero el servicio sigue ejecutando otra configuración, informa esa diferencia aunque el servicio esté encendido.

Guarda el resultado como revisión automática solicitada por el estudiante. Captura el momento, la versión de datos y del verificador, la identidad o firma de la configuración efectiva y el resultado por condición. Si cambia el estado relevante, conserva la revisión anterior y pide comprobar de nuevo. Editar una nota deja vigente la revisión. Si la partida antigua carece de datos para decidir, ofrece un estado sin comprobar hasta obtener una captura nueva mediante un control existente.

Mantén la batería docente y sus identificadores fuera de Partida. Las condiciones visibles comprueban los objetivos técnicos del ejercicio. Todos los focos en verde indican que la intervención cumple esas condiciones. El docente interpreta ese resultado junto con el diagnóstico, las notas, la justificación y la navegación observada. Si el propósito incluye elegir pruebas, las ejecuciones hechas en una herramienta del caso se registran por separado con su entrada y resultado. El botón de revisión acredita que se solicitó la revisión, y la herramienta acredita las pruebas que el estudiante realizó.

## 4. Redactar para que se entienda en la primera lectura

| Si encuentras este texto o elemento | Haz este cambio |
| --- | --- |
| «Ejecuta instrumentos de alcance declarado». | «Pulsa Comprobar intervención para revisar el estado actual». |
| «0 históricos». | «Sin comprobaciones realizadas», o «Resultados de una configuración anterior» cuando corresponda. |
| «El estado coincide con la credencial publicada». | Muestra el hecho que hace falta en ese lugar. En Intervención puede bastar «Decisión registrada». En Despliegue, «Hay cambios guardados que el servicio todavía no ha cargado». |
| Una etiqueta de tarea con un código como `C4` o `R01`. | Describe lo que se consulta o usa el identificador que ya aparece en el documento del caso. |
| «Producto observable», «instrumento», «firma», «instantánea», «verificador». | Nombra lo que verá el estudiante cuando haga falta explicarlo, como «Diagnóstico guardado», «Búsqueda realizada» o «Versión en uso». |
| «Éxito» al guardar texto o navegar. | Usa el hecho confirmado. «Decisión guardada» y «Aviso consultado» tienen alcances distintos. |
| Botones para abrir el escritorio desde varias fases, «Siguiente» y confirmaciones de pasos administrativos. | Usa la navegación existente y deja el control junto a la acción que realiza. Mantén una vía clara hacia el aviso inicial en Encargo. |
| Plan de pruebas obligatorio, selección de ejecuciones requerida e interpretación en otro formulario. | Para una revisión automática, conserva las ejecuciones en el expediente y permite interpretar lo pertinente en el informe. Solo solicita una predicción específica si la tarea evalúa esa actuación. |

Revisa todos los estados, incluidos vacíos, errores y reintentos. Quita un párrafo si su ausencia deja igual de claro qué sabe el estudiante y qué puede hacer. El correo relata lo sucedido. El editor explica qué puede modificarse. El portal muestra resultados. Partida explica qué se pide y reúne los productos. Cada palabra de un aviso debe indicar un hecho nuevo, una consecuencia o un lugar útil. Evita notificaciones que den el paso siguiente de la solución. Un aviso de Correo y una confirmación de consulta bastan si los demás resultados ya se muestran junto a la acción.

## 5. Cerrar una sola vez y preservar la evidencia

Muestra en Entrega un editor y una explicación breve de qué se conserva. Si todo cabe en esa vista, integra allí la revisión previa y evita una pantalla adicional. El botón **Entregar** invoca el cierre canónico. La interfaz muestra **Entrega recibida** al completar las confirmaciones requeridas. Un envío fallido conserva los textos, las notas y los resultados. El reintento recupera el mismo cierre cuando una parte ya se confirmó. Si el intento está presentado, muéstralo en solo lectura con sus datos y recibos.

El cierre debe aceptar una intervención incompleta, un diagnóstico incierto o la ausencia de una revisión automática cuando el encargo lo admite. Los controles del servidor comprueban propiedad, estructura, versión, consistencia e inmutabilidad. El corrector docente aporta sus resultados sin convertirlos en requisitos de recepción. Conserva los contratos necesarios para leer entregas anteriores. Las nuevas reglas de revisión se versionan cuando cambian lo que un resultado significa.

## 6. Revisar el recorrido completo

1. Entra a Partida y llega al aviso usando las rutas habituales. Comprueba que la introducción describe el problema sin nombrar la opción correcta.
2. Visita las cinco actividades fuera de orden. Escribe sin notas, adjunta una nota existente y vuelve a editar el diagnóstico.
3. Distingue lo escrito, lo guardado, lo aplicado y lo comprobado. Para cada condición visible, demuestra que alguna actuación accesible modifica el resultado.
4. Comprueba un estado correcto, un estado incorrecto, una incidencia técnica y un resultado desactualizado. Verifica con el mismo cuidado la continuidad del uso legítimo que forma parte del encargo.
5. Entrega un caso incompleto. Simula la interrupción de una confirmación y comprueba que reintentar conserva el trabajo sin duplicar la entrega.
6. Abre un expediente anterior. Verifica que se leen el diagnóstico, las notas, las pruebas, las versiones y el informe sin reinterpretarlos con un criterio nuevo.

Aplica el nivel mínimo suficiente de testing para cada garantía. Usa pruebas de dominio para transiciones y condiciones, componentes aislados para mensajes y acciones, e integración para persistencia, propiedad y reintentos. El presupuesto global de integración es de 180 segundos según el estándar del repositorio.

## Trazabilidad de la referencia

La revisión de Git parte de `0f65f2b` (fases iniciales), `5beba98` (persistencia y recepción), `2d8bddb` (notas y despliegue), `2ad76e5` y `28c01e3` (eliminación de accesos redundantes), y del diff de AndinaPay sobre `3eeee3c`. El diff muestra cómo se retiraron el menú de comprobaciones, el plan, los estados técnicos repetidos, los materiales auxiliares y el cierre por formularios intermedios. El expediente enlazado al inicio distingue esos cambios de la implementación histórica.

La base de conocimiento local de CyberSim desarrolla el fundamento en «Evaluación de competencias en escenarios 3D» y «Del desempeño a la competencia del perfil». La regla adoptada aquí es pedir decisiones situadas, conservar actuaciones y dar al docente evidencia para interpretar los resultados. La comprensión de los textos y la dificultad del recorrido deben verificarse en el piloto del proyecto.
