# TalentoAndino — recorrido del estudiante, Comprobación y avisos

Objetivo: conectar investigación, edición, despliegue, envío, comprobación, retiro de archivos y entrega con componentes compartidos, avisos literales y vista previa correcta. Branch: `new-branch`; runner: `pnpm test`.

## Specs

- S1. Partida reutiliza `DeliverableNotesPanel` compartido en Investigación, Intervención y Entrega, y `PresentedDeliverablePreview` en solo lectura para diagnóstico, decisión e informe presentados; notas opcionales, sin bloquear herramientas y sin vista manual de párrafos.
- S2. Textos literales de entrega y cambios pendientes; cierre confirmado con el recibo real del servidor; «Reintentar confirmación» sin crear otra entrega; intervención incompleta presentable; «Entrega recibida» separado de la valoración docente.
- S3. Recorrido real por Correo → Administración → Visual Studio Code → Despliegue → Portal → Comprobación → Administración → Entrega; edición de recepción aplicada por la misma revisión; eliminación confirmada con constancia y documento legítimo conservado; aislamiento como contención.
- S4. Comprobación visible con tres grupos (Cambios en uso, Recepción de documentos, Archivos del incidente), evidencia separada del envío del estudiante y de la observación automática, resumen recalculado, estaleness de servicio/inventario, servicio detenido y fallo de herramienta con los textos exactos.
- S5. Vista administrativa por identidad/contenido representado: CV y foto válidos con vista previa directa y sin «En revisión» ni «Admitido» en flujo normal; pendientes legibles conservando estado/restricciones/registro; sin pantalla de espera; históricos incompatibles con aviso y fragmento; documento desconocido con mensaje de no disponible; «Aislado» conservado y sin efectos por previsualizar.
- S6. Ocho avisos literales en `talentoAndinoNotifications.ts` integrados al sistema compartido, con tonos correctos, disparadores por evidencia persistida, deduplicación por intento y hecho, sin avisos tardíos ni verdes por operaciones fallidas/canceladas, y sin colisión con familias históricas.
- S7. Pruebas de todos los recorridos y documentación del alcance con recorrido y tabla de avisos; validación local completa; sin E2E, push ni merge.

## Tasks

- T1 (S1-S2): Partida compartida, avisos de entrega y cierre con recibo. Route: inline. Evidencia: `TalentoAndinoPartida.tsx`, prueba de Partida (7 pruebas).
- T2 (S3, S5): vista previa administrativa y flujo pendiente. Route: inline. Evidencia: `TalentoAndinoAdministracionWindow.tsx`, pruebas de Administración y flujo pendiente, prueba de recorrido completo con tienda real.
- T3 (S4): modelo de Comprobación visible y `reviewView.ts`; tres grupos y mensajes literales. Route: inline. Evidencia: `state/reviewView.ts`, `TalentoAndinoPartida.tsx`, prueba de Partida y prueba de tienda.
- T4 (S6): avisos literales y deduplicación. Route: inline. Evidencia: `talentoAndinoNotifications.ts`, `useCaseNotifications.ts`, pruebas de `talentoAndino.test.ts` (avisos, dedupe, prefijos históricos).
- T5 (S3, S6): recorrido completo y variante de retiro previo con entrega parcial. Route: inline. Evidencia: `talento-andino-route.component.test.tsx`, pruebas de tienda en `talentoAndino.test.ts`.
- T6 (S7): documentación actualizada y validación local completa. Route: inline. Evidencia: `docs/project/ejercicios/talentoandino-alcance-implementado.md`; lint, tipos, unitarias, componentes, infraestructura, integración rápida/oficial y build aprobados.

## Log

- L1: Solicitud del propietario para conectar investigación, edición de recepción, despliegue, envío, comprobación y retiro de archivos; reutilizar componentes compartidos de Partida; reflejar actuaciones reales en Comprobación; quitar el bloqueo «En revisión» de hojas de vida válidas; integrar ocho avisos literales; cubrir recorridos con pruebas y actualizar documentación sin push ni merge.
- L2: Decisiones. Se reutilizaron `DeliverableNotesPanel`, `PresentedDeliverablePreview` y `ReviewConditionsSection` con tres grupos visibles; los cinco contrastes internos permanecen para la batería automática. La vista previa administrativa se resuelve por perfil/contenido representado y no por la etiqueta de revisión. Los avisos usan IDs nuevos para no colisionar con prefijos históricos y se deduplican por hecho/recibo en el libro por intento.
- L3: Validación local del 18 de diciembre de 2026. `pnpm lint` aprobado (832 archivos, 1,86 s); `pnpm typecheck` aprobado en 5 paquetes; `pnpm test:unit` (27/30/237/82/251); `pnpm test:components` (33 archivos, 161 pruebas, 42,78 s); `pnpm test:infra` (7, 444,89 ms); `pnpm test:integration:safety` (3, 418,30 ms); `pnpm test:integration:fast` (frontend 10, 6,66 s; backend 52, 28,56 s); `pnpm build` aprobado (Vite 17,82 s); `node infra/integration/run.mjs` `passed` en 25 946 ms dentro del presupuesto de 180 s y objetivo de 120 s (backend 63, frontend 10). Pendientes: revisión visual manual, pilotaje con estudiantes, CI remoto y push/merge.
