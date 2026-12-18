# TalentoAndino — Archivos, Registros y Despliegue

Objetivo: unificar la gestión de documentos en Administración, consolidar la bitácora en Registros, retirar Pruebas del portal y sustituir Servicio por una aplicación independiente Despliegue que controle el servicio y el traslado al almacenamiento privado. Branch: `new-branch`; runner: `pnpm test`.

## Specs

- S1. Archivos: una sola lista `Archivos cargados` con `TA_LEGACY` y cargas admitidas del intento; vacío `Todavía no hay archivos cargados.`; filas con nombre, estado y `Ver detalles`; identificador estable para distinguir homónimos; procedencia, metadatos y anotaciones.
- S2. Archivos: botón de tres puntos al final de cada fila con nombre accesible `Acciones para {nombre}` y menú exacto `Aislar`, `Eliminar`; teclado y retorno de foco; `Aislado` deshabilita `Aislar`.
- S3. Confirmación modal del proyecto con `Cancelar`/`Aceptar`, títulos `Aislar archivo`/`Eliminar archivo` y textos literales; cancelar/cerrar no cambia estado; doble clic, persistencia y solo lectura protegidos; mensajes `Archivo aislado.`/`Archivo eliminado.` y fallos literales.
- S4. Modelo: `documentState` (`isolated`, `deleted`, `migrated`) y `documentEvents`; comandos y efectos distintos; cuarentena reutilizada; eliminación bloquea disponibilidad y conserva auditoría; compatibilidad con inventario histórico y lecturas antiguas.
- S5. Registros: lista única bajo `Registros` mezclando `TA_HISTORICAL_LOGS` y actividad, orden real descendente con desempate estable y sin fecha al final; filtros completos; eventos de aislamiento/eliminación; vacío literal; ejecuciones históricas consultables.
- S6. Administración con solo `Archivos` y `Registros`; sin `Pruebas del portal`; `Comprobar intervención` y mecanismos internos conservados.
- S7. Despliegue independiente en el escritorio: `Servicio web de TalentoAndino`, estados reales, `Iniciar`/`Detener`/`Reiniciar`, avisos de cambios pendientes y carga de guardados, borradores conservados, fallo de reinicio con estado efectivo y reintento, portal indisponible al detener, sección `Almacenamiento` con `Trasladar archivos al almacenamiento privado`.
- S8. VS Code guarda y descarta borradores sin segundo control de aplicación; `windowRequests` dirige `service` a Despliegue y `checks` a Registros; recursos de Partida, catálogo y exploración actualizados.
- S9. Textos simplificados: sin «versión en uso»; `Cambios guardados. El servicio todavía no los usa.`; `El servicio cambió después de la última comprobación. Vuelve a comprobar la intervención.`; texto de entrega con «los cambios aplicados».
- S10. Pruebas de dominio, tienda y componentes; documentación con brechas y validaciones locales, sin E2E, push ni merge.

## Tasks

- T1 (S4): modelo de estado/efectos de documentos y revisión con instantánea documental. Route: inline. Evidencia: `packages/exercises/src/talentoandino/model.ts`, `case.ts`; pruebas unitarias 38 aprobadas en paquetes de TalentoAndino.
- T2 (S1-S3): Administración con Archivos unificado, menú y confirmación. Route: inline. Evidencia: `TalentoAndinoAdministracionWindow.tsx`, `ConfirmDialog.tsx`; componente 8 pruebas.
- T3 (S5-S6): Registros unificado y retiro de Pruebas del portal/Servicio. Route: inline. Evidencia: componente Administración y pruebas de Registros.
- T4 (S7-S8): Despliegue, tienda de servicio, VS Code, solicitudes y escritorio. Route: inline. Evidencia: `TalentoAndinoDespliegueWindow.tsx`, `caseProgress.ts`, `windowRequests.ts`, `Dispositivos.tsx`; componente Despliegue 5 pruebas.
- T5 (S9-S10): textos, documentación y validaciones. Route: inline. Evidencia: `talentoandino-alcance-implementado.md`, suite completa local y runner de integración.

## Log

- L1: Solicitud del propietario: unificar Archivos en `Archivos cargados` con menú Aislar/Eliminar, consolidar Registros por fecha real, retirar Pruebas del portal, sustituir Servicio por Despliegue con Almacenamiento y simplificar textos de TalentoAndino.
- L2: Implementación completada. Se añadieron `documentState`/`documentEvents` y comandos `isolate_document`, `delete_document`, `migrate_document`; la revisión guarda `documentState` y `isTaReviewCurrent` lo compara. Administración queda en dos pestañas; Registros deduce y ordena la cronología; Despliegue controla `serviceStatus` y conserva borradores.
- L3: Validación local: `pnpm test:unit` (27/30/229/82/241), `pnpm test:components` (31 archivos, 138 en 25,48 s), `pnpm test:infra` (7), safety (3), integración rápida (10 frontend/51 backend), build Vite 15,89 s, typecheck, lint (828 archivos) y `node infra/integration/run.mjs` (`passed`, 28 023 ms). Pendientes: revisión visual manual y CI remoto.
