# TalentoAndino — alcance implementado

> **Nota de estrategia vigente:** las menciones a recorridos E2E en este documento son evidencia histórica de la implementación; la estrategia actual no usa E2E ni Playwright. La cobertura se reparte entre dominio, componentes aislados e integración headless/PostgreSQL.

**Estado:** implementado en la oficina 3D con investigación, intervención,
comprobaciones propias, entrega técnica e informe. Esta página describe la
versión implementada y la distingue de la especificación completa de
[`cwe-434-talentoandino.md`](./cwe-434-talentoandino.md).

## Identidad

- Catálogo: id `103`, slug `talentoandino-cargas-seguras`, caso
  `cwe-434-talentoandino`, forma `A`.
- Título visible: «TalentoAndino: archivos inesperados».
- Tercer ejercicio investigado, después de AndinaPay y BibliotecaViva.
- La tarjeta no revela «implantar admisión, cuarentena y entrega mediada».

## Recorrido del estudiante

1. **Conocer el caso.** Partida abre el encargo, los recursos y las condiciones.
   No existe un botón «Ir a la oficina»; la barra lateral permite ir a Oficina y
   volver a Partida. El intento se reanuda sobre el estado persistido.
2. **Diagnóstico inicial.** Se prepara con notas de Observaciones o se declara
   «No lo sé». El diagnóstico queda sellado y las ampliaciones posteriores se
   conservan por separado.
3. **Intervención.** Visual Studio Code muestra `README.md`,
   `requisitos/lanzamiento.md`, `requisitos/servicio.md`,
   `web/postulacion.html`, `servicio/recepcion.policy`,
   `servicio/almacenamiento.policy` y `servicio/entrega.policy`. Los seis grupos
   de política (validación, tamaño, nombre, ubicación, entrega, publicación) se
   editan con alternativas neutrales y fragmentos del DSL de laboratorio.
   Guardar conserva una revisión inmutable; Aplicar cambia la revisión operativa;
   Descartar solo elimina el borrador.
4. **Verificación y entrega.** El portal permite preparar pruebas propias con
   archivo, operación, actor, canal y expectativa; conserva resultado observado e
   interpretación. La herramienta «Comprobar durante el análisis» conserva la
   secuencia recibir → recuperar → concluir sin depender de milisegundos reales.
   La entrega fija la revisión aplicada, el inventario efectivo y las pruebas
   seleccionadas.
5. **Informe y cierre.** El informe se prepara desde notas. El cierre usa los
   hechos del verificador del servidor y el recibo de persistencia.

## Oficina y Redes

La oficina representa una estación de análisis dentro de una red de empresa:

- `PC de TalentoAndino` (workstation), con Correo, Portal TalentoAndino y Visual
  Studio Code. No expone las aplicaciones genéricas de otros escenarios.
- `Servidor Talento` (server). Al seleccionarlo muestra que recibe y
  entrega documentos, y que su configuración y registros se consultan desde las
  dos aplicaciones del PC. No abre una consola adicional.
- `Datos Talento`, `Respaldo Talento`,
  `Switch Talento` y `Router Talento` completan la red local.
  El router también pertenece a Internet.
- `Soporte Talento` es una estación adicional de la oficina.

Todos los dispositivos pertenecen a la red local derivada del ECS y se muestran
tanto en la oficina 3D como en la vista Redes. La vista Redes conserva su
funcionamiento y permite anotar los dispositivos sin añadir objetivos.

## Portal TalentoAndino

Cinco pestañas:

- **Postulaciones.** Muestra «Hoja de vida», «Fotografía», «Solo PDF o JPG» y el
  flujo inicial. Conserva las solicitudes del incidente. Después del diagnóstico
  permite enviar archivos del catálogo por formulario o por solicitud directa.
  Nunca abre el selector de archivos del equipo anfitrión.
- **Archivos.** Inventario LG01–LG03 y cargas nuevas. «Inspeccionar» revela el
  perfil observado y el alcance del analizador. «Clasificar» registra un juicio;
  preparar cuarentena o migración modifica el borrador. Una acción puede
  retirarse antes de aplicar. El estado efectivo se consulta por objeto.
- **Registros.** Separa «Antecedentes del incidente» y «Actividad de este
  intento». Filtra por objeto, solicitud, revisión y operación. Los antecedentes
  no cambian al corregir el servicio.
- **Comprobaciones.** Formulario de pruebas propias, herramienta de análisis por
  pasos, selección de comprobaciones para la entrega y declaración de omisiones.
  No ejecuta automáticamente la batería docente.
- **Servicio.** Muestra la revisión aplicada, la última guardada y el estado del
  inventario. Aplicar desde aquí realiza la misma operación de dominio que en
  Visual Studio Code.

## Motor y verificadores

El modelo `packages/exercises/src/talentoandino/model.ts` y la capa de caso
`case.ts` implementan:

- Canales separados `direct` y `handler`. El origen directo no pasa por el
  control del handler y, en S0, entrega contenido aun con D1 seleccionado.
- El reclutador asignado solo sirve las postulaciones de `candidato-1`; LG03
  pertenece a `candidato-2`.
- Una política nueva no privatiza objetos anteriores: LG01 sigue en su origen
  público hasta migrarlo o aislarlo.
- Resolver un handle dos veces devuelve el resultado registrado y no duplica
  objetos.
- El verificador TA-Q5 comprueba el inventario entregado; no aplica por su cuenta
  la cuarentena que falta.
- Las pruebas funcionales comprueban cuerpo, objeto, relación, actor y canal.
- Un fallo técnico se distingue de un rechazo de contenido.
- La batería conserva TA-B1/B2, TA-Q1–Q6 y TA-C1.

## Notificaciones, anotaciones y persistencia

- Se reutiliza el contrato compartido de mensajes, con remitente narrativo
  «Diego Salazar · Coordinación técnica», IDs estables, naranja/verde con icono y
  texto, e historial que no recolorea el aviso original.
- Se reutilizan el modo global de anotación, el panel, la bitácora y la selección
  de notas. Son anotables correo y adjunto, archivos y bloques del proyecto,
  objetos LG, cargas nuevas, registros, comprobaciones, resultados, secuencia de
  análisis, resumen de revisión y entrega.
- La persistencia reutiliza `CaseSubmissionClient` y los recibos idempotentes.
  El expediente se separa por estudiante, revisión de escenario e intento. El
  servidor reconstruye el snapshot, reejecuta el dominio y no confía en el
  booleano del navegador.

## Verificación ejecutada

- `pnpm --filter @cybersim/exercises exec vitest --run` — 117 pruebas.
- `pnpm --filter @cybersim/frontend exec vitest --run` — 185 pruebas.
- `pnpm --filter @cybersim/backend exec vitest --run` — 107 aprobadas, 6
  omitidas, incluida `TalentoAndinoEvidence.test.ts`.
- `pnpm --filter @cybersim/frontend run typecheck`,
  `pnpm --filter @cybersim/exercises run typecheck` y
  `pnpm --filter @cybersim/backend run typecheck`.
- `pnpm lint` — 747 archivos sin diagnósticos.
- `pnpm --filter @cybersim/frontend run build`.
- Recorrido E2E en Chromium con backend interceptado:
  `tests/e2e/talentoandino.spec.ts` — Partida y navegación lateral, portal y
  cinco pestañas, inspección del inventario, registros, anotación de LG02 con
  guardado y recuperación en Bitácora, guardado y aplicación de una revisión
  desde Visual Studio Code, y ejecución y guardado de una comprobación propia.

## Límites reales

- El E2E usa el backend interceptado; no se ejecutó PostgreSQL real ni el
  servicio completo con Docker en esta sesión.
- El analizador representa solo los fixtures del caso; no inspecciona PDF/JPEG
  reales ni promete detección universal.
- La valoración del razonamiento y del informe sigue siendo docente. El
  simulador no emite una calificación de competencia profesional.
- La alarma nocturna sigue sin correlación identificada y no se simula una
  intrusión ni la recuperación de copias ya descargadas.
