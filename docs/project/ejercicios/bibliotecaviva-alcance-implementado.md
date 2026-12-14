# BibliotecaViva — alcance implementado

> **Nota de estrategia vigente:** las menciones a recorridos E2E en este documento son evidencia histórica de la implementación; la estrategia actual no usa E2E ni Playwright. La cobertura se reparte entre dominio, componentes aislados e integración headless/PostgreSQL.

**Estado:** integrado en la oficina 3D con un recorrido completo de investigación,
intervención, verificación, entrega e informe. Esta página describe la versión
implementada y la distingue de la especificación completa de
[`cwe-89-bibliotecaviva.md`](./cwe-89-bibliotecaviva.md).

## Identidad

- Catálogo: id `102`, slug `bibliotecaviva-consultas-seguras`, caso
  `cwe-89-bibliotecaviva`, forma `A`.
- Título visible: «BibliotecaViva: un historial inesperado».
- Aparece inmediatamente después de AndinaPay en el catálogo publicado.
- La tarjeta no revela SQL Injection ni la reparación.

## Recorrido del estudiante

1. **Conocer el caso.** Partida presenta la introducción y los recursos. El
   aviso «Nuevo mensaje de la biblioteca» se publica como evento del escenario y
   lo muestra `TarjetaLogNuevo`, el mismo sistema de notificaciones de AndinaPay.
   La tarjeta es solo texto, no marca lectura y no añade botones; el acceso a
   Correo queda en Partida y en el escritorio.
2. **Diagnóstico inicial.** Se prepara desde notas de Observaciones o se declara
   «No lo sé». Al recibir confirmación del servidor se habilita la edición.
3. **Intervención.** Visual Studio Code muestra `README.md`, `src/historial.py`,
   `src/catalogo.py` y `datos/esquema.sql`. El bloque de consulta se edita con
   cuatro alternativas neutrales; el estudiante guarda, compara y aplica una
   revisión.
4. **Verificación.** BibliotecaViva ejecuta la revisión aplicada y permite
   seleccionar una búsqueda habitual y la búsqueda del reporte entre las
   ejecuciones de esa revisión. La entrega conserva versión, pruebas e
   interpretación.
5. **Informe y cierre.** El informe se prepara desde notas. El cierre usa los
   hechos del verificador y el recibo de persistencia.

## Oficina y Redes

La oficina `BibliotecaViva` contiene cuatro dispositivos con tipos existentes:

- `PC de BibliotecaViva` (workstation).
- `Servidor de BibliotecaViva` (server).
- `Servidor de datos` (server).
- `Router de la oficina` (router).

Todos pertenecen a la red local `BibliotecaViva`. No se dibuja una conexión a
Internet ni se exige reparar la red. La topología de Redes se deriva del ECS y
reutiliza las mismas referencias de anotación que la escena 3D.

## Portal y ejecución SQL

- Aplicación interna `BibliotecaViva` con vistas «Mis préstamos» y «Registro de
  consultas».
- Campo único `Título`, búsqueda por subcadena literal con `instr`/`lower`,
  campo vacío sin filtro y sin paginación.
- Sesión inicial `Ana Demo · S101`; el control confiable «Sesión de prueba»
  permite S101, S102 o sesión ausente sin convertir el propietario en un campo
  libre.
- Los tres registros iniciales (`BV-015`, `BV-016`, `BV-017`) se generan con el
  mismo constructor vulnerable y SQLite real. Permanecen inmutables.
- El worker SQLite vive en memoria, reconstruye el fixture sintético por
  consulta, limita el SQL a 4096 bytes y solo compila la primera sentencia.
  Un fallo del worker se registra como fallo técnico, no como protección.

## Editor y revisiones

- `Guardar` conserva una revisión; `Aplicar` cambia la revisión que ejecuta el
  portal; `Ver cambios` compara texto; `Descartar` elimina el borrador.
- Las alternativas «Quitar apóstrofos del título» y «Reducir la longitud del
  título» ejecutan su comportamiento real y no satisfacen el verificador.
- La edición no ejecuta pruebas automáticamente ni declara el caso resuelto.

## Notas, bitácora y entregables

- Se reutilizan el modo de anotación, el panel de notas, la bitácora, la
  selección de notas y la persistencia confirmada de AndinaPay.
- Son anotables el correo, cada consulta, el resultado de una búsqueda, los
  archivos y el bloque `buscar_prestamos`, además de dispositivos y redes.
- BibliotecaViva conserva su propio estado técnico: no usa el estado
  criptográfico de AndinaPay.
- Los recursos usan el prefijo `bibliotecaviva:` para no registrarse como
  recursos de AndinaPay.

## Perfil simplificado frente a la ficha completa

La ficha completa describe tres filtros (título, autor, fecha), paginación,
permisos de base de datos, sondas de escritura, errores públicos y un préstamo
disputado. La versión implementada **no** incorpora esos controles como tareas:
el problema y la solución quedan conectados por un único campo de título y la
separación entre SQL y valores. El modelo completo de
`packages/exercises/src/bibliotecaviva/model.ts` y su batería se conservan sin
debilitarse.

## Verificación ejecutada

- `pnpm --filter @cybersim/exercises test` — incluye SQLite real para los casos
  A–I y los checkpoints de servidor.
- `pnpm --filter @cybersim/attempt-ledger test`.
- `pnpm --filter @cybersim/frontend exec vitest --run`.
- `pnpm --filter @cybersim/backend exec vitest --run` — incluye
  `BibliotecaVivaEvidence.test.ts`.
- `pnpm --filter @cybersim/frontend run build`.
- `pnpm lint`.
- Recorrido E2E en Chromium con backend interceptado:
  `tests/e2e/bibliotecaviva.spec.ts`.

## Límites reales

- El recorrido E2E usa el backend interceptado; la persistencia PostgreSQL real
  no se ejecutó en esta sesión.
- El worker usa `sql.js` en memoria; no hay OPFS, archivos del equipo ni red.
- La valoración del razonamiento sigue siendo docente. El simulador no emite
  una calificación de competencia.
