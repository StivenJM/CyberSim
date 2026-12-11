# Avisos de orientación de los casos

Este documento describe el sistema compartido de avisos automáticos de
AndinaPay (`cwe-321-andinapay`) y BibliotecaViva (`cwe-89-bibliotecaviva`).
Los demás ejercicios conservan su comportamiento actual.

## Principio

Los avisos orientan sobre **responsabilidades y hechos observados**. No
resuelven el ejercicio, no revelan la causa técnica, no recomiendan la
alternativa correcta ni indican una secuencia de resolución.

- **Naranja** — situación, responsabilidad o comprobación pendiente.
- **Verde** — confirmación de un hecho concreto. Distingue «Recibido» o
  «Registrado» (se conservó un producto o una decisión) de «Comprobado»
  (existe un resultado técnico que respalda lo afirmado).

Presentar un diagnóstico no acredita que sea correcto; preparar una
intervención no demuestra que funcione; entregar el expediente no aprueba el
ejercicio.

## Disparadores que nunca producen un aviso de acierto

Abrir un archivo, una revisión o un correo ajeno; seleccionar una configuración
o alternativa; encontrar un literal; guardar una nota; escribir palabras;
acumular notas o clics; permanecer inactivo. El sistema no añade recordatorios
por inactividad, pistas progresivas, puntuaciones ni ayudas técnicas nuevas.

## Fuente de verdad

Los avisos se derivan del expediente del caso y de los recibos del servidor que
ya existen:

- `state.sealedDiagnosis`, `state.noticeRead`, revisiones y ejecuciones;
- `work.decision`, `work.interventionReady`, `work.testHistory`,
  `work.selectedRoutineExecutionId`, `work.selectedReportExecutionId`;
- `persistence.receipts` (`diagnosis`, `technical`, `report`),
  `persistence.pendingCheckpoint` y `persistence.finalReceipt`.

No se crea otro motor de fases, otro expediente ni otra fuente de verdad. Una
entrega optimista del navegador nunca se muestra como recepción confirmada:
aparece «Confirmación pendiente» o «Informe recibido; cierre pendiente».

## AndinaPay

| Aviso | Condición efectiva |
| --- | --- |
| `Aviso por revisar` | Hay intento y caso disponibles; queda pendiente hasta consultar el correo concreto del incidente. |
| `Causa y alcance por establecer` | El aviso del incidente fue consultado; queda pendiente hasta el diagnóstico confirmado. |
| `Diagnóstico recibido` | Diagnóstico sellado y recibo `diagnosis` confirmado. |
| `Respuesta pendiente` | Tras el diagnóstico; pendiente hasta preparar la intervención o entregar. |
| `Intervención registrada` | Decisión registrada y paso explícito a verificación para la configuración actual. |
| `Efectos por comprobar` | Tras preparar la intervención; pendiente hasta la entrega técnica. |
| `Configuración modificada` | Cambió la configuración técnica después de comprobaciones previas; una vez por configuración. |
| `Versión técnica recibida` | Entrega técnica con recibo `technical`. |
| `Informe pendiente` | Tras recibir la versión técnica; pendiente hasta el informe confirmado. |
| `Informe recibido; cierre pendiente` | Informe con recibo `report` y sin recibo final. |
| `Entrega completa` | Informe confirmado y recibo final de cierre. |

Los resultados de las pruebas elegidas por el estudiante proceden únicamente de
`work.testHistory`. Cada mensaje se limita a la configuración y a los registros
evaluados, y conserva su significado factual: un contraste puede confirmar
exposición histórica o un límite de la intervención, y descifrar una copia
histórica no equivale a haber protegido los datos. La comprobación automática
de la versión (`work.review`) no genera avisos y no se ejecuta desde este
sistema.

## BibliotecaViva

| Aviso | Condición efectiva |
| --- | --- |
| `Reporte por revisar` | Hay intento y caso disponibles; queda pendiente hasta abrir el correo concreto del incidente. |
| `Comportamiento por explicar` | Reporte consultado; queda pendiente hasta el diagnóstico confirmado. |
| `Diagnóstico recibido` | Diagnóstico sellado y recibo `diagnosis` confirmado (incluye «No lo sé»). |
| `Respuesta pendiente` | Tras el diagnóstico; pendiente hasta confirmar la intervención. |
| `Intervención registrada` | Revisión aplicada, decisión registrada y paso explícito a verificación. |
| `Resultados por contrastar` | Tras confirmar la intervención; pendiente hasta la entrega técnica. |
| `Nueva revisión aplicada` | Se aplicó otra revisión y existen búsquedas de una revisión anterior; una vez por revisión aplicada. |
| `Versión técnica recibida` | Entrega técnica con recibo `technical`. |
| `Informe pendiente` | Tras recibir la versión técnica; pendiente hasta el informe confirmado. |
| `Informe recibido; cierre pendiente` | Informe con recibo `report` y sin recibo final. |
| `Entrega completa` | Informe confirmado y recibo final de cierre. |

Guardar una revisión sin aplicarla no confirma la intervención ni una
corrección. El editor conserva la confirmación local «Cambios guardados. El
portal continúa usando la revisión aplicada».

Los resultados usan solo ejecuciones `origin: 'student'`; los registros
precargados son antecedentes y no se atribuyen al estudiante. Una búsqueda con
préstamos ajenos, un error de consulta o un fallo técnico del entorno producen
avisos factuales distintos. Una búsqueda vacía no confirma la corrección.
«Comportamiento comprobado» solo aparece cuando las búsquedas habitual y del
reporte seleccionadas para la revisión aplicada muestran el funcionamiento
esperado y ningún préstamo de otra persona. La batería del verificador no
participa.

## Identidad, versiones y persistencia

Cada aviso tiene un identificador estable:

- avisos de flujo: `ap:*` / `bv:*` fijos;
- avisos por configuración: `ap:effects:<hash>`, `ap:configuration-changed:<hash>`;
- avisos por revisión: `bv:results:<revisión>`, `bv:new-revision:<revisión>`,
  `bv:search:<ejecución>`, `bv:behavior-confirmed:<revisión>`.

El historial se guarda en `localStorage` bajo
`<clave del caso>:notifications`, con el `attemptId` del registro de actividad.
Un intento distinto archiva el historial anterior en
`:notifications:archive:<attemptId>`. Cada registro conserva:

- el momento del hecho (`occurredAt`, tomado de la evidencia; vacío si no existe);
- la notificación (título, texto, tono);
- el estado actual (`pending` o `attended`);
- la revisión o configuración que respalda una comprobación.

Recargar, remontar componentes, cambiar de vista o recibir de nuevo el mismo
estado no crea mensajes nuevos. Al reanudar un intento antiguo se reconoce la
evidencia existente; no se inventan fechas ni eventos anteriores. Cuando un
cambio de configuración o una nueva revisión aplicada deja pendientes de una
versión anterior, esos pendientes se marcan como atendidos sin borrar su
historial.

## Panel e integración

El panel derecho de registros muestra una sección «Avisos del caso» antes de
los eventos de la escena. Conserva las herramientas de anotación y la Bitácora,
muestra título, texto y estado legible (no solo color), mantiene el historial y
usa el indicador de mensajes nuevos cuando está cerrado. Funciona desde
cualquier vista del juego y no cierra ventanas ni cambia de pantalla.

El aviso inicial antiguo de estos dos casos (tarjeta flotante y su línea de
registro) se sustituye por esta sección únicamente cuando el intento está
disponible; si no lo está, se conserva el aviso heredado para no dejar al
estudiante sin orientación.

El botón «Siguiente» no se usa para producir, consumir ni avanzar ninguno de
estos avisos.

## Limitaciones

- Un intento histórico sin registros de una comprobación no puede reconstruir
  su fecha o su configuración; se muestra el estado actual sin inventarlos.
- Un aviso ligado a una configuración o revisión anterior se marca como
  atendido cuando otra lo sustituye, pero su texto histórico no se borra ni se
  presenta como vigente.
- Los avisos no sustituyen la revisión docente ni asignan una calificación.
