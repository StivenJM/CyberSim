# Registro de actuaciones y anotaciones del estudiante

Rama: `feat/registro-actividad-notas` · Worktree:
`C:\Users\stive\Documents\CyberSim-worktrees\registro-actividad-notas`

Objetivo: registrar actuaciones observables y declaraciones guardadas del
estudiante, con bitácora, diagnóstico, entrega congelada y exportación JSON
autorizada al docente, sin confundir el registro con una captura del pensamiento.

## Specs

- S1. El intento de registro tiene id confirmado por servidor, propietario
  autenticado, escenario y revisión, curso verificado y modalidad separada del
  estado.
- S2. La creación es idempotente; un timeout no produce dos intentos.
- S3. Un `401/403/5xx` al consultar no borra la referencia local ni crea otro
  intento; solo un `404` confirmado la descarta.
- S4. Un solo escritor activo por intento, con generación y vencimiento. La toma
  de control es explícita: “Este intento está abierto en otra sesión.” /
  “Continuar aquí”.
- S5. El catálogo de eventos es cerrado y versionado; el cliente no fabrica
  eventos de servidor ni elige `receivedAtServer`/`serverSequence`.
- S6. Referencias estables (`resourceId`, `resourceKind`, `scenarioRevisionId`,
  `artifactVersion`, `parentResourceId`, `label`, `locator`), incluida la
  revisión exacta de un archivo.
- S7. Clic derecho en un objeto 3D abre el menú, añade “Anotar” y mantiene las
  acciones existentes; también hay un control visible y acceso por teclado.
- S8. “Anotar” está disponible en recursos investigables de AndinaPay: correo,
  adjunto, archivo/VS Code, revisión/diff del repositorio y resultado de prueba.
- S9. El editor permite texto libre sin clasificar observación/hipótesis, una o
  varias notas por recurso, nota general y referencias a otros materiales.
  Límites: 10 000 caracteres y 30 referencias.
- S10. Borrador local con debounce, copia remota de recuperación y estados
  “Guardando…”, “Guardado.”, “Guardado en este navegador. Pendiente de
  sincronizar.”, “Sin conexión.”, “No se pudo guardar. Reintentar.”, “Hay una
  versión más reciente.”
- S11. Cada “Guardar cambios” con contenido o referencias distintas crea una
  revisión inmutable; guardar sin cambios no crea revisión vacía.
- S12. Archivar conserva contenido e historial y se puede restaurar; no hay
  borrado definitivo del historial.
- S13. Diagnóstico inicial sellado una vez, visible en modo lectura; ampliaciones
  y explicaciones posteriores se guardan como registros nuevos.
- S14. La entrega exige resolver borradores y sincronizar pendientes; el recibo
  incluye entrega, intento, fecha, versión, hash y corte.
- S15. El snapshot entregado es inmutable; los eventos posteriores se separan en
  `lateSupplement`.
- S16. El JSON se genera en backend desde datos persistidos, con nombre
  `cybersim-registro-{scenarioSlug}-{attemptId}-{exportTimestampUTC}.json`,
  cabeceras de descarga y auditoría de exportación.
- S17. El docente solo lista metadatos autorizados y descarga; no escribe ni ve
  prácticas personales ni intentos de otros cursos.
- S18. Los intentos históricos sin trazas no aparentan tener registro.
- S19. IndexedDB guarda cola, operaciones, borradores y metadatos por cuenta e
  intento; si falla, se avisa y no se anuncia persistencia local.
- S20. Lotes de hasta 50 eventos, 512 KiB por petición, 64 KiB por evento; no se
  trunca ni se borra en silencio.
- S21. La exportación declara cobertura, sesiones, eventos tardíos, huecos y
  límites; no promete exhaustividad absoluta.
- S22. No se exportan secretos reales, cookies, tokens, datos de otros
  estudiantes, borradores no guardados ni soluciones ocultas.

## Tasks

| ID | Specs | Ruta | Estado | Evidencia |
| --- | --- | --- | --- | --- |
| T1 | S5, S6, S21 | inline | done | `packages/scenario-contract/src/activity.ts`, `hash.ts` |
| T2 | S1, S3 | inline | done | `schema.prisma`, migración `20261127120000_activity_registry` |
| T3 | S2, S3, S4, S15, S16, S17 | inline | done | `apps/backend/src/activity-registry/**` |
| T4 | S9, S10, S19, S20 | inline | done | `features/activity-registry/core/**`, provider |
| T5 | S7, S8 | inline | done | `Model3D`, `RadialMenu`, `ECSSceneRenderer`, AndinaPay |
| T6 | S11, S12, S13, S14 | inline | done | `AnnotationPanel`, `Bitacora`, `AndinaPayCierreWindow` |
| T7 | S16, S17, S18 | inline | done | `RegistroActividadSection`, export backend |
| T8 | S21, S22 | inline | done | `docs/architecture/registro-actividad-y-anotaciones.md` |
| T9 | S1-S22 | inline | done | unit/integration tests below |

## Validation

- `pnpm --filter @cybersim/scenario-contract run typecheck` ✅
- `pnpm --filter @cybersim/backend run typecheck` ✅
- `pnpm --filter @cybersim/frontend run typecheck` ✅
- `pnpm lint` ✅ (646 files)
- `pnpm test` ✅ (contract 26, ledger 30, exercises 89, backend 78 + 6
  skipped, frontend 113)
- `pnpm --filter @cybersim/frontend run build` ✅
- Migración no aplicada a una base real en este worktree; validada con
  `prisma validate` y `prisma generate` ✅.

## Log

**L1 (extracto literal del brief):**

> “Implementa en CyberSim un sistema completo de registro de actuaciones y
> anotaciones del estudiante, con exportación JSON para el docente.”
>
> “Trabaja en un worktree propio para no interferir con otros trabajos activos.
> Registra tu rama, ruta, objetivo, archivos modificados, validaciones y
> dependencias en un único archivo identificado dentro de:
> C:\Users\stive\Documents\CyberSim\workspace\registro-worktree”
>
> “No edites los registros de otros agentes. Conserva los cambios ajenos.”

**Decisiones registradas:**

- Contratos en `@cybersim/scenario-contract`; el servicio backend y la cola
  frontend no dependen de React/Three.
- `registro_*` es aditivo; no se toca `intento_evidencia`.
- El ledger se vincula tarde mediante `POST /registro/:id/link-ledger`, validado
  por seudónimo y `caseId`; se evita duplicar el intento visible.
- El snapshot de entrega se crea después de leer notas/diagnóstico y antes de
  fijar el corte de eventos, para que el corte cubra las revisiones incluidas.
- La exportación activa se genera con lectura ordenada y corte declarado; los
  eventos posteriores al corte se separan.

**Dependencias de integración:**

- El árbol principal tiene cambios sin commit de otro agente en
  `AndinaPayCaseWorkspace.tsx`, `AndinaPay.module.css` y
  `andinapay-repositorio.spec.ts`. Este worktree parte de `e5043d0`; el
  integrador debe conservar ambos lados.
- Aplicar la migración antes de probar el flujo completo.
