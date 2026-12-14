# Estrategia de testing sin E2E — presupuesto 180 s

Rama: `feat/exercises/implement-andeanlogix-nubeandina-talentoandino` · Estrategia de entrega: `feature-branch-chain` · Runner: `Vitest`, `node:test`, PostgreSQL desechable.

## Specs

- **S1. Retirar Playwright/E2E.** Eliminar dependencias, configuraciones, specs, scripts, helpers exclusivos, instalación de Chromium, workflows y documentación obsoleta. No conservar E2E bajo otra modalidad.
- **S2. Niveles permitidos.** Mantener unitarias/dominio/contratos/infraestructura; reorganizar las 32 pruebas de integración existentes por frontera arquitectónica; añadir pruebas de componentes React con Vitest, Testing Library y un único entorno DOM simulado.
- **S3. Recuperación funcional.** Recuperar garantías relevantes de las 68 pruebas de navegador (50 E2E + 18 full-stack) con unitarias/componentes/integración; no duplicar cobertura ni inventar cantidades.
- **S4. PostgreSQL real.** Recuperar las 6 pruebas PostgreSQL omitidas y cubrir persistencia/HTTP/auth/evidencia con PostgreSQL real aislado y desechable; sin fallback a producción.
- **S5. Presupuesto de integración.** Limitar la suite global de integración a 180 s incluyendo preparación interna, migraciones, fixtures, servidores, ejecución, limpieza y resultados; objetivo habitual <120 s. Medir checkout/instalación/aprovisionamiento por separado.
- **S6. Timeout y fallos.** Implementar timeout que termine procesos y descendientes, conserve diagnósticos y devuelva error; sin `continue-on-error`, sin skips inesperados, sin suites vacías, sin éxito en ejecución incompleta.
- **S7. CI en dos jobs paralelos.** Calidad (lint/formato, typecheck, unitarias, componentes, infraestructura, build) e Integración (frontend, backend, HTTP, PostgreSQL, contratos), misma revisión; conflicto de merge explícito; `concurrency` para cancelar ejecuciones obsoletas.
- **S8. Cobertura y documentación.** Mejorar medición de cobertura sin exclusiones artificiales ni umbrales arbitrarios; actualizar documentación vigente y documentar garantías residuales aceptadas.

## Tasks

| ID | Specs | Tarea | Estado |
| --- | --- | --- | --- |
| T1 | S1,S2,S8 | Reorganizar pruebas y añadir pruebas de componentes; retirar Playwright y configuraciones/helpers/specs/scripts | hecho |
| T2 | S2,S4,S5,S6 | Construir suite/runner de integración con PostgreSQL desechable y timeout global de 180 s | hecho |
| T3 | S4,S5 | Recuperar 6 pruebas PostgreSQL y ampliar integración HTTP/auth/persistencia/contratos | hecho |
| T4 | S6,S7 | Rehacer workflow CI en dos jobs paralelos, merge explícito, concurrency y timeouts | hecho |
| T5 | S8 | Actualizar documentación vigente y reportar garantías residuales | hecho |
| T6 | S5,S6 | Ejecutar validaciones y ≥3 mediciones completas de integración; actualizar evidencia | hecho |

## Log

### L1
Solicitud de implementación de la nueva estrategia de testing de CyberSim autorizada en la conversación (2026-12-14): eliminar E2E/Playwright, conservar niveles permitidos, recuperar cobertura con componentes/integración/PostgreSQL real, límite global de 180 s y CI en dos jobs paralelos.

### L2 — Implementación y evidencia
- Playwright eliminado: dependencia `@playwright/test`, configuración, 50 E2E mock, 18 E2E full-stack mal llamadas integración, helpers, instalación de Chromium, scripts, `.gitignore/.dockerignore` y workflow E2E.
- 32 pruebas de integración existentes reorganizadas: 7 frontend + 25 backend en `tests/integration/`; 2 pruebas de sesiones separadas como unitarias. Se añadieron 4 pruebas de evidencia AndeanLogix/NubeAndina, 3 de persistencia PostgreSQL y 2 HTTP/auth/JWT reales.
- 6 pruebas PostgreSQL omitidas recuperadas y activas; suite de integración con PostgreSQL real desechable, runner con presupuesto global de 180 s, timeout que termina el árbol de procesos, validación de reportes (sin suites vacías/skips) y diagnósticos.
- Pruebas de componentes: 18 casos en 6 archivos con Vitest + Testing Library + happy-dom (notas/diagnóstico, decisiones, notificaciones, rutas protegidas, panel/modo anotación, Sidebar, AuthPage).
- Cobertura: `pnpm coverage` en todos los workspaces; sin exclusiones artificiales de archivos frontend; sin umbrales arbitrarios.
- Validación local final: `pnpm lint` 2,04 s; `pnpm format:check` 0,98 s; `pnpm typecheck` 34,22 s; `pnpm test` (quick) 37,73 s con 544 casos; `pnpm build` 52,51 s; `pnpm coverage` 35,56 s. Integración ejecutada 4 veces (1, 2, 3, 4/5): 4 corridas aprobadas finales con 40 backend + 7 frontend, `totalMs` 25,8–29,8 s, `provisionMs` ~2,9–4,6 s, wall externo ~29,2–34,9 s; muy inferior al objetivo de 120 s y límite de 180 s. Prueba negativa de timeout con presupuesto 9 s devolvió `INTEGRATION_TIME_BUDGET_EXCEEDED`, salida 1 y limpieza del contenedor.
- Estado total: 555 casos automatizados permitidos (480 unitarias, 18 componentes, 47 integración —incluye 11 PostgreSQL reales—, 10 infraestructura/seguridad), 0 omitidos, 0 E2E.
- Validación remota de GitHub Actions pendiente de comprobar en el remoto (no se hizo push ni se ejecutó CI remoto).
