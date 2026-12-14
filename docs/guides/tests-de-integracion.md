# Pruebas de integración sin E2E

> **Acceso operativo.** La fuente normativa principal de testing es el [estándar oficial de testing](estandar-de-testing.md). Esta página resume el uso de la suite de integración y enlaza al estándar para clasificación, reglas, presupuestos, seguridad y garantías residuales; si existe contradicción, prevalece el estándar.

CyberSim no mantiene pruebas E2E ni Playwright. El nivel máximo automatizado es la **prueba de integración**: ejercita dominios, contratos, React con DOM simulado (solo en componentes), rutas HTTP reales sobre Express, persistencia con PostgreSQL real y la sincronización frontend-backend, sin navegador real ni servicios externos (OpenAI, SMTP, n8n, Qdrant, Piper o Google Drive).

## Comandos

Ejecuta desde la raíz del repositorio. La semántica normativa y la verificación de scripts están en [Comandos oficiales](estandar-de-testing.md#42-comandos-oficiales-y-ejemplos-de-ejecución).

| Objetivo | Comando |
|---|---|
| Todas las pruebas permitidas (suite rápida + integración con PostgreSQL) | `pnpm test:all` |
| Pruebas rápidas sin PostgreSQL (unitarias, componentes, infraestructura, seguridad e integración rápida) | `pnpm test` |
| Solo unitarias de todos los workspaces | `pnpm test:unit` |
| Solo componentes React | `pnpm test:components` |
| Solo integración (incluye PostgreSQL desechable y presupuesto global de 180 s) | `pnpm test:integration` |
| Integración frontend + HTTP/evidencia sin PostgreSQL | `pnpm test:integration:fast` |
| Seguridad del guard de base desechable | `pnpm test:integration:safety` |
| Pruebas de políticas de seed y watch de infraestructura | `pnpm test:infra` |
| Un archivo unitario individual | `pnpm --filter @cybersim/frontend exec vitest --run tests/ECSManager.test.ts` |
| Un componente individual | `pnpm --filter @cybersim/frontend exec vitest --run tests/components/protected-routes.component.test.tsx` |
| Una integración HTTP localizada (desarrollo; sin PostgreSQL) | `pnpm --filter @cybersim/backend exec vitest --run --config vitest.integration.config.ts tests/integration/http/attempt.integration.test.ts` |
| Cobertura | `pnpm coverage` |

`pnpm test` ejecuta unitarias, componentes (Vitest + Testing Library + `happy-dom`), infraestructura, seguridad e integración rápida; no toca PostgreSQL. `pnpm test:integration` es el único comando que aprovisiona un contenedor desechable o valida una `CYBERSIM_TEST_DATABASE_URL` explícita, aplica migraciones/seed y ejecuta la suite completa de integración. Las pruebas PostgreSQL no deben ejecutarse fuera del mecanismo de seguridad y preparación correspondiente si hacerlo evita sus comprobaciones de aislamiento; actualmente no existe un modo por archivo en el runner que conserve esas garantías.

**Duplicación conocida:** en el estado actual verificado, `pnpm test:all` ejecuta `pnpm test` (que incluye `test:integration:fast`) y después `pnpm test:integration`, por lo que las integraciones del frontend y las integraciones HTTP/evidence del backend se ejecutan dos veces. Está registrado como problema pendiente en las [observaciones del estándar](estandar-de-testing.md#56-observaciones-de-consistencia-con-el-repositorio); no debe afirmarse que exista deduplicación.

## Cómo funciona `pnpm test:integration`

El orquestador es `infra/integration/run.mjs`:

1. Si existe `CYBERSIM_TEST_DATABASE_URL`, la valida con `infra/integration/safety.mjs`: solo acepta PostgreSQL en `127.0.0.1`/`localhost`, puerto >=1024 y base con prefijo `cybersim_test_*`. No usa `.env`, `DATABASE_URL` ni `DIRECT_URL` como respaldo.
2. Si no existe, crea un contenedor Docker efímero `postgres:16-alpine` con nombre, base, contraseña y puerto libres en `127.0.0.1`. El aprovisionamiento inicial se mide por separado (`provisionMs`) y no se suma al presupuesto interno que empieza después.
3. Inicia un presupuesto global de **180 s** (`INTEGRATION_BUDGET_MS`, nunca superior a 180000) que incluye preparación interna, generación Prisma, migraciones, seed, inicialización de la configuración de prueba, ejecución, validación de resultados, limpieza y reporte. El objetivo habitual es terminar en menos de 120 s.
4. Ejecuta `prisma generate`, `prisma migrate reset --force`, `prisma/seed.ts` y asegura la fila de coordinación sobre la base desechable.
5. Ejecuta las suites de integración backend y frontend con Vitest y reporter JSON. Cada reporte debe tener pruebas, 0 fallos, 0 omitidas, 0 `todo`, y todas las descubiertas aprobadas; una suite vacía o una ejecución incompleta falla.
6. Cada proceso hijo recibe un timeout con el presupuesto restante; al vencer se termina el árbol de procesos (en Windows con `taskkill /T /F`, en POSIX con grupo de procesos) y se devuelve código de error. No hay `continue-on-error` ni reintentos ocultos.
7. Conserva diagnósticos y `summary.json` en `INTEGRATION_REPORT_DIR` (por defecto un directorio temporal del sistema) y limpia el contenedor aunque haya fallo o interrupción.
8. Falla explícitamente si el total supera 180 s o si cualquier comando devuelve error.

En GitHub Actions el job `integration` usa un servicio PostgreSQL efímero (`postgres:16-alpine`) y define `CYBERSIM_TEST_DATABASE_URL` hacia `127.0.0.1` y `INTEGRATION_BUDGET_MS: '180000'`; el checkout y la instalación de dependencias se miden en pasos separados del runner. El workflow sube `integration-diagnostics` con `if: always()`. Consulta la [arquitectura de CI](estandar-de-testing.md#44-arquitectura-oficial-de-github-actions).

## Qué cubre la integración

Las rutas actuales verificadas son:

- `apps/backend/tests/integration/http/attempt.integration.test.ts`: Express real, HTTP/JSON real sobre loopback, comandos, idempotencia, conflictos y propiedad (con actor simulado a nivel de router).
- `apps/backend/tests/integration/evidence/`: controllers y ledger de evidencia de los casos AndinaPay, BibliotecaViva (SQLite real), TalentoAndino, AndeanLogix y NubeAndina, incluyendo replay, sellado de diagnóstico y rechazo de versiones o snapshots inválidos.
- `apps/backend/tests/integration/postgres/`: integración con PostgreSQL real para persistencia de intentos/evidencia con compare-and-swap, progreso, sesiones y notas del registro de actividad, login JWT real, autorización por rol/propiedad, creación de intentos por HTTP, comandos y envío de evidencia mediante HTTP con persistencia PostgreSQL.
- `apps/frontend/tests/integration/case-persistence.integration.test.ts`: cliente de sincronización del frontend + controller real + ledger en memoria, reintentos, conflictos y recuperación sin navegador.
- Pruebas de contratos en `packages/scenario-contract`, `packages/attempt-ledger` y `packages/exercises`, más la lógica pura de escena/actividad.

No se invoca OpenAI, SMTP, n8n, Qdrant, Piper ni Google Drive. El runner vacía esas variables, usa un `.env` vacío para que `dotenv` no cargue credenciales reales y genera secretos aleatorios de ejecución.

## Seguridad de la base de pruebas

- El guard `infra/integration/safety.mjs` rechaza cualquier URL ausente, remota, no PostgreSQL, con puerto privilegiado o con nombre distinto de `cybersim_test_*`.
- `prisma migrate reset --force` solo se ejecuta contra la base validada de la ejecución actual.
- No se usan secretos de producción ni variables de entorno ambiguas como fallback.
- Los scripts manuales de `tests/concurrencia/` siguen siendo manuales y no se ejecutan en la suite; requieren una API de prueba explícita.

Consulta [Seguridad de bases de datos de testing](estandar-de-testing.md#25-seguridad-de-bases-de-datos-de-testing) para la normativa completa y sus límites.

## Garantías residuales aceptadas al retirar E2E

La decisión del propietario elimina las pruebas de navegador completa. No se recuperan ni se simulan como cobertura gráfica:

- Renderizado WebGL real, shaders, carga de modelos GLTF/procedurales y pérdida de contexto.
- Interacciones gráficas reales: raycasting sobre mallas, doble clic por coordenadas y menús radiales sobre la escena.
- Layout, fuentes y desbordes reales del navegador (geometría visual de VS Code, paneles, etc.).
- Arranque completo de la aplicación en un navegador real, clickabilidad global y recorridos de usuario de extremo a extremo.
- Disponibilidad y comportamiento de servicios externos reales (OpenAI, SMTP, n8n, Qdrant, Piper, Google Drive).

Las pruebas de componentes con `happy-dom` y las de integración cubren estado, contrato, DOM lógico, HTTP/Express, PostgreSQL y reglas de dominio, pero **no sustituyen** esas garantías de navegador/WebGL/servicios. El propietario acepta ese riesgo residual; no se reintroducen E2E bajo otra modalidad. La normativa completa está en [Garantías residuales de la estrategia](estandar-de-testing.md#52-garantías-residuales-de-la-estrategia).
