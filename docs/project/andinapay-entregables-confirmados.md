# AndinaPay: expediente revisable y entrega confirmada

El flujo de Partida conserva el trabajo en el servidor dentro del JSON del intento evaluativo (`intento_evidencia.record`). El registro de actividad se vincula a ese intento y la exportación docente conserva los productos completos sin añadir una tabla ni una migración de base de datos.

## Alcance técnico y educativo

- La intervención visible del estudiante es guardar `SETTLEMENT_ARCHIVE_TOKEN` en Variables de entorno y controlar el servicio `app-payments` en Despliegue (iniciar, detener o reiniciar).
- Cambiar la credencial o reiniciar el servicio **no** recifra registros, **no** retira claves del inventario, **no** configura prevención y **no** cambia la política de excepciones. El estado simulado conserva esas dimensiones como controles internos separados y no las atribuye al alumno.
- El reinicio solo aplica la configuración de entorno al servicio en ejecución. La batería interna comprueba que la aplicación en ejecución lee y escribe registros legítimos, que la credencial efectiva coincide con la guardada y no es la filtrada, y conserva contrastes internos de fixtures.
- `operationalExposure` describe el acceso efectivo actual; `historicalExposure` describe la copia histórica que sigue siendo legible con la clave expuesta. `residualExposure` reúne ambos. Corregir el acceso futuro no vuelve secreta la copia histórica; reconocerlo no es una tarea pendiente que deba ponerse en verde.

## Actividades y productos

| Actividad | Contenido | Qué conserva |
| --- | --- | --- |
| Encargo | Aviso inicial, recursos, permisos y límites | Aviso consultado y referencias de evidencia |
| Investigación | Diagnóstico único editable hasta presentar | Texto del diagnóstico vigente en la instantánea |
| Intervención | Decisión explicada y cambios de configuración/servicio | Estado de actividad «Decisión registrada» o «Decisión sin registrar», separado de las confirmaciones de Variables de entorno, Despliegue y Comprobación |
| Comprobación | Revisión automática de tres condiciones con un único botón | Momentos, versiones, configuración revisada, resultados por condición e incidencias de cada revisión |
| Entrega | Explicación final directa, vista previa, presentación y cierre | Instantánea inmutable con explicación, configuración, resultados, ayudas y versiones |

La navegación entre actividades no está bloqueada por productos previos. Guardar texto o guardar una decisión no acredita una intervención realizada ni convierte los resultados en aprobados.

## Diagnóstico, conclusión y explicación

- El diagnóstico inicial (`state.sealedDiagnosis`) se sella una sola vez y no se sobrescribe. La diagnóstico vigente (`work.currentConclusion`) puede revisarse mientras el trabajo esté abierto y la entrega identifica la versión presentada.
- Interpretación e informe admiten escritura directa sin crear notas previamente. Las notas son opcionales y se adjuntan por revisión exacta; la validación de propiedad y contenido de notas del servidor sigue vigente. La sección Comprobación ya no solicita ni muestra un formulario de interpretación.
- La explicación final puede declarar incertidumbre o trabajo pendiente. No se exige que todos los contrastes internos sean satisfactorios para presentar.

## Revisión automática, instrumentos históricos y batería interna

- La actividad Comprobación ofrece el botón «Comprobar intervención». Comprueba que la API esté en ejecución, que el servicio use una credencial distinta de la expuesta y que «El servicio usa las variables guardadas». El resultado técnico y la recepción de la entrega se presentan por separado.
- Cada revisión (`state.reviews`) guarda el momento, la versión del verificador (`andinapay-review-4`), la versión de datos (`andinapay-fixtures-3`), la firma de la configuración capturada, la configuración efectiva, el resultado por condición y las incidencias. La tercera condición compara cada variable guardada con su valor cargado al iniciar o reiniciar y presenta los resúmenes «El servicio usa todos los valores que guardaste.», «El servicio todavía no usa todos los valores que guardaste.», «El servicio está detenido.» y «Todavía no se sabe qué valores está usando el servicio.». El backend valida cada revisión con las reglas de su versión y conserva las revisiones 1, 2 y 3 con sus textos originales.
- Si cambia una configuración relevante o el estado del servicio, la revisión anterior deja de mostrarse como vigente sin borrarse y la pantalla indica «Has realizado cambios; vuelve a comprobar tu intervención.». La tienda también detecta cambios durante la ejecución de la revisión.
- Los contratos históricos permanecen: `ANDINAPAY_INSTRUMENTS` (estado del servicio, lectura de un registro, creación/relectura de una operación nueva, consulta de una copia histórica y comprobación de un registro actual con la clave expuesta), `state.observations` (identidad, instrumento, versión, entrada, resultado, momento, versión efectiva y plan previo) y `work.testPlan`. Ya no se muestran ni se ejecutan desde la interfaz de Comprobación; se conservan para leer y reproducir intentos anteriores.
- La batería del corrector (`verifyAndinaPay`, versión `andinapay-verifier-3`) usa identificadores internos (`B1`, `B2`, `Q1`, `C1`…`C5`) que no se publican como menú ni como lista de respuestas durante la evaluación. Sus resultados se guardan como `source: 'teacher'`; las revisiones automáticas y las observaciones históricas del alumno se guardan aparte como `source: 'student'`, sin reconstruirlas desde el informe del corrector. Una revisión automática se exporta como una sola prueba automática, no como pruebas individuales diseñadas por el estudiante.
- `C5` es un contraste interno de fixtures y no se presenta como una capacidad demostrada por el estudiante.

## Vigencia, ayudas y versiones

- La firma canónica `andinaPayConfigSignature` incluye configuración de entorno guardada y en uso cuando está registrada, estado del servicio, credenciales efectivas, índice, claves y prevención. Cambiar el servicio o la configuración vuelve históricas las observaciones anteriores sin borrarlas; editar texto o notas no invalida resultados técnicos.
- La interfaz de evaluación no muestra una sección de orientación ni ayudas. El modelo conserva `aids.ts` y el registro de oferta/exposición para snapshots históricos o una futura habilitación explícita; pedir ayuda no exige notas ni descuenta puntos.
- Las versiones actuales son `andinapay-fixtures-3`, `andinapay-verifier-3`, `andinapay-server-bqc-3`, `andinapay-instruments-2`, `andinapay-review-4` y `andinapay-aids-1`. Los intentos con `andinapay-fixtures-1` o `andinapay-fixtures-2` conservan su lectura y rechazan nuevos envíos con `CASE_VERSION_MISMATCH`. Las observaciones de instrumentos versión 1 conservan su dataset y sus bytes para reproducirlas.
- Los snapshots antiguos se conservan con su formato; el parser no fabrica plan, ayudas, revisiones ni diagnóstico vigente para ellos. Un snapshot histórico sin `reviews` se normaliza a lista vacía sin convertir observaciones antiguas en revisiones.

## Preparación y presentación

- La interfaz de Entrega usa un único botón «Entregar» y un aviso de que, una vez entregado, el diagnóstico, la intervención y el informe final ya no se pueden editar. El comando histórico de preparación (`checkpoint: 'technical'` o vista previa local) permanece en el modelo para compatibilidad, sin botones de vista previa en la pantalla.
- La entrega final usa un único cierre definitivo (`checkpoint: 'report'` para la versión nueva): vincula explicación final, diagnóstico vigente, configuración efectiva, resultados del alumno, repeticiones independientes del servidor, ayudas y versiones.
- La persistencia confirmada por el servidor es requisito para mostrar recepción. Un fallo de envío conserva el trabajo local y no muestra cierre confirmado. Los reintentos usan `operationId` estable y no duplican la presentación.
- Después de presentar, la instantánea confirmada es inmutable; el cierre global del registro de actividad sigue vinculado al recibo final. Una entrega técnica histórica con el formato anterior sigue siendo recuperable sin sobrescribirse.

## API e integración

- `POST /attempts/:attemptId/case-evidence` recibe `operationId`, `checkpoint`, `expectedCaseRevision` y el expediente completo. Requiere cuenta estudiante propietaria.
- `GET /attempts/:attemptId` recupera `record.caseEvidence` con comprobación de propiedad e integridad.
- `GET /registro/:attemptId/delivery` devuelve el recibo final solo al estudiante propietario.
- La exportación docente conserva permisos por curso y contiene `technicalActions.ledger.record.caseEvidence`. Las pruebas de estudiante y docente se distinguen por `source`, y las observaciones extendidas conservan instrumento, entrada, resultado, momento y versión efectiva.
- La validación de snapshots (`parseAndinaPaySnapshot`/`prepareAndinaPaySnapshot`) sigue siendo la frontera de confianza del servidor: valida campos cerrados, observaciones, planes, ayudas, revisiones, efectividad de configuración y congelación al presentar.

## Validación y pendientes

Las pruebas automatizadas cubren dominio, store, componentes, contratos e integración en memoria con el servicio y verificador reales. Siguen pendientes la ejecución remota de CI, la revisión visual manual del navegador, una prueba contra PostgreSQL real fuera de la infraestructura existente y el pilotaje educativo con estudiantes; las guías adoptadas no constituyen validación experimental.
