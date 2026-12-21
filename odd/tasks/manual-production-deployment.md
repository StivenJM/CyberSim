# Preparación del despliegue manual de producción

Fecha: 2026-12-21. Base: `7072b37`, rama `develop`. Entorno local: Windows,
Node 24.21.0, pnpm 12.14.0. Sin push, merge ni arranque de producción.

## Cambio realizado

- Revisiones explícitas: AndinaPay, BibliotecaViva, TalentoAndino y AndeanLogix
  pasan de 1 a 2; NubeAndina conserva 2 y su hash. AndinaPay recibe una revisión
  conservadora por los cambios históricos; el tutorial no se modifica. La
  sincronización mantiene su rechazo de hashes distintos en una revisión existente.
- Compose conserva construcción local, utiliza etiquetas de commit en las imágenes
  propias y fija el seed demo a false mediante el overlay exclusivo de producción.
- Se compilan los paquetes compartidos a JavaScript antes de empaquetarlos para
  Node nativo, sin cambiar sus exports de desarrollo. Se preparan permisos de
  los volúmenes de estado/cache para el backend no root.
- Plantilla y generador de secretos en el servidor; documentación de instalación
  y actualización manual y ADR 0026. No se construyeron ni arrancaron las imágenes
  en Ubuntu. El propietario excluyó la implementación de respaldos.

## Plan y cobertura

| Garantía | Nivel | Evidencia | Estado |
|---|---|---|---|
| Revisiones y hashes de los cinco ejercicios | Unitaria | `scenarioCatalog.test.ts` | Aprobada |
| Publicación sobre revisión previa y repetición idempotente | Integración PostgreSQL | `scenario-upgrade.pg.test.ts` | Pendiente: daemon no disponible |
| Seed prohibido en producción | Infraestructura | `seed-policy.test.mjs` y Compose config con seed=true | Aprobada |
| Paquetes runtime con artefactos JS | Infraestructura | `prepare-runtime-packages.test.mjs`; compilación de los tres paquetes e importación nativa en árbol temporal | Aprobada localmente |
| Configuración Compose de staging y producción | Infraestructura estática | `docker compose ... config` | Aprobada |
| Arranque de imágenes Docker y generador Bash | Manual en Ubuntu | Procedimiento `deploy/production.md` | Pendiente del propietario |

Se añadieron cuatro casos: catálogo, empaquetado, seed y actualización PG; no se
eliminaron pruebas ni se alteraron las suites, los intentos históricos o el tutorial.
El empaquetado y catálogo se verifican sin navegador, sin servicios externos y
sin persistencia de producción. La prueba PG se ejecuta solo a través del runner.

## Validaciones locales

| Comando | Resultado | Casos/tiempo observado |
|---|---|---|
| `pnpm lint` y `pnpm format:check` | Aprobadas | 854 archivos, 3 s y 1,983 s |
| `pnpm typecheck` | Aprobada | 5 workspaces |
| `pnpm test:unit` | Aprobada | 688 (27+30+255+82+294) |
| `pnpm test:components` | Aprobada | 195, 43,92 s |
| `pnpm test:infra` | Aprobada | 9, 1,217 s |
| `pnpm test:integration:safety` | Aprobada | 3, 0,196 s |
| `pnpm test:integration:fast` | Aprobada | 66 (11+55), 12,86 s + 11,44 s de Vitest |
| `pnpm test:integration` | Bloqueada | 0,756 s; no pudo crear PostgreSQL desechable porque el daemon Docker Desktop no está disponible |
| `pnpm build` | Aprobada | Backend y frontend; advertencia de bundle frontend >500 kB |
| Compilación de cada paquete y sus imports nativos | Aprobada | 3 paquetes, sin arrancar aplicación |
| `docker compose config` | Aprobada | Staging y producción; seed false incluso con variable true; SHA/etiquetas coherentes |
| `bash -n deploy/bootstrap-production.sh` | Bloqueada | Git Bash no inicia por error de permisos MSYS en Windows |

## Definition of Done y estado

**Cumplido:** análisis de fronteras, pruebas afectadas, pruebas positivas y negativas
localizadas, lint, formato, tipos, unitarias, componentes, infraestructura, build,
integración rápida, documentación y configuración. No E2E, WebGL, dependencias nuevas,
servicios externos reales, cambios de UI, eliminación de pruebas o aumento del
presupuesto de 180 s. No se han usado datos ni credenciales de producción.

**Pendiente:** integración PostgreSQL completa (incluida la prueba de actualización),
validación del generador Bash en Ubuntu, construcción y arranque real del overlay,
validaciones remotas CI y configuración de proveedores externos. No hay una medición
completa nueva de integración para comparar con la línea base; el tiempo de integración
rápida no representa la suite global. El arranque en Ubuntu corresponde al propietario.
Privacidad y RP-01 siguen siendo compuertas para datos reales. Git no recupera datos de
volúmenes perdidos; el respaldo queda fuera del alcance por decisión del propietario.

**Estado: parcialmente completado, con las validaciones locales disponibles aprobadas
y las comprobaciones anteriores pendientes.**
