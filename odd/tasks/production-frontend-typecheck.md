# Corrección de compilación del frontend de producción

## Cambio realizado

Se separa `typecheck:app` de `typecheck:tests` en `apps/frontend/package.json`.
`build` comprueba únicamente el código de aplicación antes de Vite; `typecheck`
mantiene ambas comprobaciones, incluida la de pruebas de integración para CI.
El Dockerfile y el workflow existentes no requieren cambios. Las pruebas de
integración importan código del backend, ausente en la etapa frontend de Docker.

## Cobertura

| Comportamiento | Nivel de prueba | Archivo | Resultado |
|---|---|---|---|
| Build independiente de pruebas y CI con ambos chequeos | Infraestructura | `infra/dev-watch.test.mjs` | Aprobado; regresión roja antes del cambio, verde después |
| Sin código backend accesible por las rutas relativas | Comprobación local de tipos | Copia temporal de frontend bajo su propio directorio | Pruebas: TS2307 esperado (cuatro imports); aplicación: exit 0 |
| Compilación de producción | Build local | `apps/frontend/package.json` | Aprobado |

## Pruebas

| Categoría | Existentes modificadas | Nuevas | Eliminadas |
|---|---:|---:|---:|
| Infraestructura | 0 | 1 | 0 |

## Validaciones

| Comando | Resultado | Casos | Tiempo |
|---|---|---:|---|
| `pnpm test:infra` | Aprobado | 10 | 413 ms del runner |
| `pnpm lint` | Aprobado | 854 archivos | 3 s |
| `pnpm format:check` | Aprobado | 854 archivos | 2 s |
| `pnpm typecheck` | Aprobado | 5 workspaces | No medido |
| `pnpm --filter @cybersim/frontend run build` | Aprobado | 1 build | 24,41 s de Vite, excluyendo tipos |
| Chequeos aislados de tipos | Aprobado (fallo negativo esperado de pruebas, éxito de aplicación) | 2 | No medido |
| `git diff --check` | Aprobado | — | No medido |

Vite conserva la advertencia de tamaño de chunks superior a 500 kB. Una primera
prueba de aislamiento en TEMP no pudo crear una junction de dependencias por
permisos; se sustituyó por la copia anidada, eliminada al terminar. Esta última
verifica TypeScript, no equivale a ejecutar todo el build en Docker.

## Rendimiento

No se modifica ninguna prueba de integración ni su presupuesto. No se midió una
línea base nueva de integración; el cambio afecta scripts de compilación, no
el runtime, contratos o persistencia. Entorno local Windows.

## Garantías residuales

El daemon local de Docker rechazó el acceso, por lo que falta reconstruir y
arrancar las imágenes en Ubuntu y ejecutar CI remoto. No se ejecutaron suites
unitarias, de componentes ni integración PostgreSQL al no cambiar sus módulos
o comportamiento. No se usaron datos/credenciales de producción.

## Definition of Done y estado

Cumplido localmente: revisión del estándar, módulos y pruebas afectados; nivel
mínimo de infraestructura, caso negativo reproducido, chequeos de tipos
completos, build, lint, formato y prueba de regresión. Sin E2E, WebGL real,
servicios externos, cambios de seguridad/UI, dependencias nuevas ni pérdida de
cobertura. No aplica nueva validación de autorización o persistencia, pues no
se modificaron. Pendientes: build/arranque Docker real y CI remoto. Sin push ni
merge. Estado: completado localmente con validación de despliegue y CI pendientes.
