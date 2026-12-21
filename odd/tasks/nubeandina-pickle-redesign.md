# NubeAndina — rediseño completo del caso de deserialización insegura con pickle

Objetivo: sustituir el escenario visible por un caso realista y breve de `pickle.loads` sobre la vista de trabajo de EVT-204, con perfil nuevo P1–P4 y versiones `nubeandina-flow-3` / `nubeandina-fixtures-2` / `nubeandina-review-2` / `nubeandina-verifier-2`, preservando intentos históricos. Branch: `new-branch`; runner: `pnpm test`, `pnpm test:components`, `pnpm test:integration`; entrega: cierre local y `docker compose up --build -d`, sin push ni merge.

## Specs

- S1. Correo inicial exacto (Camila Torres · Operaciones, asunto, vista previa, cuerpo y resumen adjunto) con EVT-204, organizador@empresa.ec, rol organizador→administrador, 09:20:14/15/16 UTC y cuenta de servicio nubeandina-api.
- S2. Registros del nuevo escenario con cuatro antecedentes exactos (Apertura de evento, Recuperación de vista en proceso, Cambio de permisos con detalle expandido, Recuperación de vista error) y material «Vista guardada del incidente» localizable.
- S3. Proyecto visible `NUBEANDINA-API` con README.md y app/{main.py,vistas_trabajo.py,modelos.py,usuarios.py}; contenido exacto, `recuperar_vista` al inicio de `app/vistas_trabajo.py`; cuatro opciones exactas P1–P4 sin pistas de solución.
- S4. Motor nuevo con perfil P1–P4 y muestras inertes A–H; P1/P2 efecto de cambio de rol ante `ND-PICKLE-INCIDENTE`; P2 conserva efecto tras rechazo; P3 JSON sin validación acepta valores fuera de reglas; P4 JSON valida y rechaza sin efectos; entradas malformadas sin efectos; nunca ejecuta pickle.
- S5. Portal y transición: vistas JSON en Base64, recuperación con revisión aplicada; vistas pickle antiguas no se convierten con pickle; mensaje exacto «La vista guardada usa un formato anterior. Vuelve a guardar tus preferencias.», valores predeterminados y nuevo guardado JSON.
- S6. Edición, guardado, Despliegue y Ver cambios con estados exactos y diff aplicado vs borrador/guardado.
- S7. Comprobación con tres condiciones visibles exactas, resúmenes exactos, desactualización, servicio detenido, fallo como incidencia y botón «Comprobar intervención».
- S8. Notificaciones exactas sin duplicados para aviso, consulta, orientación a registros, guardado, aplicación y entrega.
- S9. Versiones e intentos históricos preservados: P1–P4 no reutilizan O1–O4; O/N y R0 histórico resolubles; servidor valida ambos perfiles; cierres históricos conservan versiones.
- S10. Pruebas A–F del prompt, documentación actualizada, validaciones locales/estándar y `docker compose up --build -d` verificado.

## Tasks

- T1 (S3): Proyecto visible y opciones Python P1–P4. Route: inline. Completed: `data/project.ts` with exact README/main/models/usuarios and P1–P4; `nubeAndinaProject.test.ts` + editor component tests passing.
- T2 (S1, S2, S3, S4, S9): Modelo perfil nuevo, fixtures inertes, compatibilidad histórica, servidor y motor. Route: inline. Completed: `pickle.ts`, `model.ts`, `case.ts`, `engine.ts`, `caseProgress.ts`, `CaseEvidenceController.ts`, `caseEvidence.ts`; `nubeandina-profile.test.ts`, backend evidence integration (7) passing.
- T3 (S5, S6, S7, S8): Portal, editor/Despliegue, comprobación, correo, registros y notificaciones. Route: inline. Completed: mailbox/subject/attachments, incident records, AppWindow legacy transition and JSON save, reviewView saved_configuration condition fix, three-condition UI, notifications, tests updated/added.
- T4 (S10): Pruebas, documentación, validaciones y Docker. Route: inline. Completed local validations and docs updated; Docker result in final report.

## Log

- L1: Encargo completo del propietario para rediseñar NubeAndina como caso de deserialización insegura con pickle, perfil P1–P4 y transición JSON, conservando intentos históricos y ejecutando Docker al final.
- L2: Estado inicial: rama `new-branch` con cambios sin confirmar previos de la interfaz docente y del arreglo de comparación JSONB; se integran sin revertirlos.
- L3 (2026-12-21): Implementación integrada y validada localmente: `pnpm typecheck` OK; `pnpm test:unit` 5 paquetes (frontend 39/293, exercises 16/255, backend 11/82, attempt-ledger 3/30, scenario-contract 4/27); `pnpm test:components` 36/37 archivos (193/196 pruebas) con solo 3 fallos ajenos de `andean-logix-partida.component.test.tsx`; `pnpm test:infra` 7/7 y `safety` 3/3; `pnpm test:integration` passed 23 886 ms (backend 66, frontend 11); `pnpm build` OK; Python de archivos visibles y 4 opciones compila con `py_compile`. Correcciones durante la tarea: `reviewView.ts` usaba `deployment` en vez de `saved_configuration` para la condición nueva; se corrigieron UTF-8 dañados por PowerShell en dos componentes restaurando desde HEAD y reaplicando cambios. Documentación `nubeandina-alcance-implementado.md` y sección 10 de `cwe-502-nubeandina.md` actualizadas. `docker compose up --build -d`: primer intento falló en `migrate` porque la revisión publicada 1 de `nubeandina-sesiones-no-confiables` en la base persistida tenía otro contenido; se incrementó el manifiesto de NubeAndina a revisión 2 en `apps/frontend/src/data/escenarios/escenarioEjercicios.ts` (conservando la revisión 1 archivada) y la ejecución final terminó con código 0: `migrate` sincronizó 10 revisiones, backend `healthy`, frontend HTTP 200, resto de servicios en ejecución. `pnpm lint` 851 archivos sin diagnósticos, integración final 24 071 ms con 66 pruebas backend y 11 frontend, build final correcto. Sin push ni merge.
