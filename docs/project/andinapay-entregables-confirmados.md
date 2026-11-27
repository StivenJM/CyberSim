# AndinaPay: entregables completos y confirmados

El flujo de Partida conserva los productos de las cinco fases en el servidor, dentro del JSON del intento evaluativo (`intento_evidencia.record`). El registro de actividad se vincula a ese intento y el JSON descargable del docente incorpora el registro completo. No se añade una tabla ni una migración de base de datos.

## Productos conservados

| Fase | Contenido |
| --- | --- |
| Familiarización | Consulta declarada del aviso, fuentes conservadas y copia de sus contenidos/versiones |
| Diagnóstico | Texto inicial, referencias y copia del expediente al sellar |
| Intervención | Configuración completa, decisión, alternativas y borradores de trabajo |
| Verificación | Pruebas elegidas, predicciones, interpretación, configuración de cada ejecución, resultados reportados y reproducción independiente cuando está disponible |
| Informe | Texto posterior a la entrega técnica y recibo de cierre del registro |

`caseEvidence` guarda la copia de trabajo más reciente, recibos y tres checkpoints inmutables: `diagnosis`, `technical` y `report`. Cada uno tiene intento contenedor, revisión, versión de esquema, hora del servidor, hash y contenido recuperable. Las versiones de tarea, forma, fixtures, motor, verificador y rúbrica permanecen en `AttemptRecord.versions`.

Las fuentes citadas incluyen sus bytes/texto del fixture, referencia, versión y hash. La copia técnica contiene configuración, decisión, predicciones, interpretación, revisión automática y ejecuciones. El informe posterior no reemplaza diagnóstico ni entrega técnica.

## Confirmación y recuperación

- El cliente conserva una solicitud con identificador estable antes de enviarla. Una respuesta perdida se reintenta con el mismo contenido e identificador.
- Diagnóstico, entrega técnica e informe solo cambian de estado tras recibir un recibo persistido del servidor.
- La escritura usa la comparación de secuencia del almacén existente y una revisión propia del expediente. Una edición obsoleta produce conflicto; no sustituye otra versión.
- Los borradores se sincronizan con una espera breve y se reintentan al reconectar. Los controles se bloquean cuando la recepción de un producto es incierta, conservando exactamente la versión enviada.
- Otro navegador recupera el intento vinculado al registro, los productos completos y el recibo final. No crea otro intento por un fallo de consulta.
- En un conflicto se ofrece exportar la copia local y cargar la versión del servidor conservando un respaldo. Los expedientes locales anteriores a este protocolo se respaldan y recuperan como borradores que deben volver a confirmarse.
- El cierre general requiere el informe final. Sus notas y borradores se comprueban con el flujo existente del registro de actividad. Una entrega técnica recibida no cierra por sí sola el caso.

## API e integración con el docente

- `POST /attempts/:attemptId/case-evidence`: recibe `operationId`, `checkpoint`, `expectedCaseRevision` y el expediente completo. Requiere cuenta estudiante propietaria. El endpoint general de comandos no admite saltarse este procesamiento.
- `GET /attempts/:attemptId`: recupera `record.caseEvidence` con comprobación de propiedad y de integridad del almacén.
- `GET /registro/:attemptId/delivery`: devuelve el recibo final exclusivamente al estudiante propietario.
- La descarga docente existente conserva los permisos por curso y contiene los productos en `technicalActions.ledger.record.caseEvidence`, además de diagnóstico, pruebas y explicación del ledger. El recibo final del registro congela el JSON exportado.

La batería B/Q/C se ejecuta de nuevo en el servidor sobre la copia entregada. Sus pruebas se registran con origen docente, separado de los IDs elegidos por el estudiante. Un producto incompleto o técnicamente incorrecto puede entregarse: las propiedades pendientes se conservan para su valoración. No se califica el razonamiento por cantidad de texto, clics ni palabras clave.

Esto aplica el Modelo de evidencia y validación y la Revisión del escenario AndinaPay de `cybersim-kb`. Los tiempos del cliente y los estados del simulador son observaciones reportadas; el sello del servidor acredita recepción y conservación, no acceso al pensamiento ni resistencia completa a manipulación del navegador. Las ejecuciones antiguas sin configuración reproducible conservan ese límite (`replayedPassed: null`).

## Despliegue y comprobaciones

La dependencia workspace de backend hacia `@cybersim/exercises` y sus copias en las etapas Docker se incluyen para ejecutar el verificador confiable. Incorporar frontend, backend y contratos juntos; instalar usando el lockfile actualizado. Los registros anteriores sin `caseEvidence` siguen siendo legibles.

Las pruebas automatizadas cubren el flujo de cinco fases, copias recuperables, pérdida de respuesta, fallos de persistencia, conflictos, inmutabilidad, aislamiento de usuarios, permisos docentes, exportación de todos los productos y recuperación del recibo final. Usan el servicio y verificador reales con almacén en memoria y transporte simulado; no acreditan una ejecución contra PostgreSQL real ni una revisión visual del navegador. Se realiza además comprobación de tipos y formato.
