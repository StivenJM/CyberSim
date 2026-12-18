# Avisos de orientación de los casos

Este documento describe el sistema compartido de mensajes de los ejercicios
investigados: AndinaPay (`cwe-321-andinapay`), BibliotecaViva
(`cwe-89-bibliotecaviva`), TalentoAndino (`cwe-434-talentoandino`),
AndeanLogix (`cwe-306-andeanlogix`) y NubeAndina (`cwe-502-nubeandina`). Los
escenarios clásicos conservan sus notificaciones de eventos.

## Principio

Los mensajes orientan sobre **responsabilidades y hechos observados**. No
resuelven el ejercicio, no revelan la causa técnica, no recomiendan la
alternativa correcta ni indican una secuencia de resolución. El panel se
presenta como una conversación con una persona responsable del caso, no como un
tablero administrativo.

- **Naranja** — situación, responsabilidad o comprobación pendiente.
- **Verde** — confirmación de un hecho concreto. Distingue «Recibido» o
  «Registrado» (se conservó un producto o una decisión) de «Comprobado»
  (existe un resultado técnico que respalda lo afirmado).

Los mensajes no muestran etiquetas de estado («Atendido», «Pendiente»,
«Confirmado»), contadores, encabezados internos ni referencias a «Partida», a
las fases del ejercicio o al expediente. El color no es la única señal: cada
mensaje conserva un título natural, su texto y un icono.

## Disparadores que nunca producen un aviso de acierto

Abrir un archivo, una revisión o un correo ajeno; seleccionar una configuración
o alternativa; encontrar un literal; guardar una nota; escribir palabras;
acumular notas o clics; permanecer inactivo. No hay recordatorios por
inactividad, pistas progresivas, puntuaciones ni ayudas técnicas nuevas.

## Secuencia de AndinaPay

1. **Aviso de Soporte** (naranja): se muestra al iniciar el intento y pide
   revisar el mensaje de Correo en el PC Analista.
2. **Aviso consultado** (verde): aparece cuando se consulta el correo concreto
   del incidente. Reconoce la consulta y explica que todavía falta comprobar
   qué ocurrió.
3. **Materiales del caso** (naranja): orienta hacia Visual Studio Code, el
   Repositorio y el Banco criptográfico; el estudiante decide por dónde
   comenzar.
4. **Explicación inicial** (naranja): aparece cuando el estudiante guarda su
   primera nota, sin esperar a que abra el panel de mensajes. No se activa por
   inactividad ni por abrir solo el correo.
5. **Explicación registrada** (verde): el diagnóstico sellado tiene recibo del
   servidor. No califica su corrección.
6. **Intervención** (naranja): solicita una decisión y cambios que atiendan el
   riesgo y conserven las operaciones legítimas.
7. **Intervención preparada** (verde): decisión registrada y paso explícito a
   verificación.
8. **Comprobaciones** (naranja): pide conservar pruebas e interpretación.
9. **Versión técnica recibida** (verde): entrega con recibo `technical`.
10. **Informe final** (naranja): solicita el informe de cierre.
11. **Cierre pendiente** (naranja) o **Entrega completa** (verde): según el
    recibo final.

Los resultados de las pruebas elegidas por el estudiante proceden únicamente de
`work.testHistory`. Cada mensaje se limita a la configuración y a los registros
evaluados, y conserva su significado factual: un contraste puede confirmar
exposición histórica o un límite de la intervención, y descifrar una copia
histórica no equivale a haber protegido los datos. Si la configuración cambió,
el resultado se presenta como «En la configuración anterior» y se emite una vez
«Configuración modificada». La batería automática (`work.review`) no genera
mensajes y no se ejecuta desde este sistema.

## Secuencia de BibliotecaViva

1. **Reporte de la biblioteca** (naranja): pide revisar el mensaje del PC de
   BibliotecaViva.
2. **Reporte consultado** (verde): aparece al abrir el correo concreto del
   incidente.
3. **Materiales del caso** (naranja): orienta hacia el portal con el registro
   de consultas y el proyecto en Visual Studio Code.
4. **Explicación inicial** (naranja): aparece después de abrir el portal o el
   proyecto, no solo el correo ni por inactividad.
5. **Explicación registrada** (verde): incluye «No lo sé» sin calificarlo.
6. **Intervención** (naranja): pide una decisión y un cambio que conserve las
   consultas legítimas.
7. **Intervención preparada** (verde): revisión aplicada, decisión registrada y
   confirmación explícita. Guardar sin aplicar no lo activa; el editor conserva
   «Cambios guardados. El portal continúa usando la revisión aplicada».
8. **Comprobaciones** (naranja): pide contrastar la búsqueda habitual y la del
   reporte.
9. **Revisión nueva aplicada** (naranja): una vez por revisión aplicada cuando
   existen búsquedas de otra revisión.
10. **Versión técnica recibida** (verde), **Informe final** (naranja),
    **Cierre pendiente** (naranja) y **Entrega completa** (verde).

Los resultados usan solo ejecuciones `origin: 'student'`; los registros
precargados son antecedentes y no se atribuyen al estudiante. Una búsqueda con
préstamos ajenos, un error de consulta o un fallo técnico del entorno producen
mensajes factuales distintos. Una búsqueda vacía no confirma la corrección.
«Comportamiento comprobado» solo aparece cuando las búsquedas habitual y del
reporte seleccionadas para la revisión aplicada muestran el funcionamiento
esperado y ningún préstamo de otra persona. Los resultados de revisiones
anteriores se presentan como «En la revisión anterior» y no comprueban la
revisión vigente.

## Identidad, versiones y persistencia

Cada mensaje tiene un identificador estable:

- mensajes de flujo: `ap:*` / `bv:*` fijos;
- mensajes por configuración: `ap:intervention:<hash>`,
  `ap:verification:<hash>`, `ap:configuration-changed:<hash>`;
- mensajes por revisión: `bv:intervention:<revisión>`,
  `bv:verification:<revisión>`, `bv:new-revision:<revisión>`,
  `bv:search:<ejecución>`, `bv:behavior-confirmed:<revisión>`.

El historial se guarda en `localStorage` bajo
`<clave del caso>:notifications`, con el `attemptId` del registro de actividad.
Un intento distinto archiva el historial anterior en
`:notifications:archive:<attemptId>`. Cada registro conserva el momento del
hecho, el título y texto, el tono, el estado interno y la configuración o
revisión que respalda una comprobación.

La versión 2 del historial sustituyó la presentación administrativa anterior.
Un historial de versión 1 se descarta al leerlo y se reconstruye desde la
evidencia actual; no contiene evidencia del estudiante. El panel muestra la
conversación completa: la orientación vigente y el historial de mensajes ya
atendidos, en orden, sin etiquetas ni contadores. Así se conserva, por ejemplo,
el aviso inicial naranja junto a la confirmación verde y la siguiente
orientación naranja.

Los mensajes solo se derivan cuando el expediente del caso pertenece al intento
de actividad activo (`persistence.activityAttemptId === attemptId`). Esto evita
que un intento nuevo herede la presentación de uno anterior o que una sesión en
conflicto mezcle estados. Recargar, remontar, cambiar de vista o recibir de
nuevo el mismo estado no crea mensajes nuevos; al reanudar un intento antiguo se
reconoce la evidencia existente sin inventar fechas.

## Panel e integración

El panel derecho existente se titula «Mensajes» en estos dos casos. Muestra
únicamente la conversación del caso; no muestra el encabezado «Logs», contadores
ni el estado vacío de los eventos de la escena. Conserva las herramientas de
anotación y la Bitácora, usa el indicador de mensajes nuevos cuando está cerrado
y funciona desde cualquier vista del juego. No cierra ventanas ni cambia de
pantalla.

Cada mensaje nuevo, incluido el aviso inicial, se anuncia además con un aviso
temporal emergente con su título, texto y tono. Las notificaciones que llegan
juntas se muestran en orden, una tras otra; el aviso no se repite al recargar,
remontar o cambiar de vista, y el panel conserva el historial completo. Este
aviso temporal se aplica en los cinco ejercicios investigados; los escenarios
clásicos conservan su tarjeta flotante para cada notificación de eventos.

El aviso inicial antiguo (tarjeta flotante y su línea de registro) se sustituye
por esta sección para los casos investigados cuando el intento está disponible;
si no lo está, se conserva la orientación heredada.

El botón «Siguiente» no se usa para producir, consumir ni avanzar ninguno de
estos mensajes.

El frontend de desarrollo se sirve con Vite desde el contenedor. Una pestaña
abierta o restaurada antes de reconstruir la imagen conserva el JavaScript
anterior en memoria hasta que se recarga; el servidor no puede sustituir ese
documento a distancia. Para ver una versión nueva hay que recargar esa pestaña
o abrir el caso en una pestaña nueva. No es un problema del bundle servido: el
módulo actual se puede comprobar en
`/src/visual/features/case-notifications/useCaseNotifications.ts`.

## Limitaciones

- Un intento histórico sin registros de una comprobación no puede reconstruir
  su fecha o su configuración; se muestra el estado actual sin inventarlos.
- La explicación inicial depende de que el registro de actividad confirme la
  apertura de un recurso del caso. Si el registro no está disponible (por
  ejemplo, sin conexión), el mensaje permanece oculto para no pedir la
  explicación antes de la exploración.
- Los avisos no sustituyen la revisión docente ni asignan una calificación.
