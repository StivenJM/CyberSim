# AndeanLogix · CWE-306 (caso 104)

Rama `feat/andeanlogix-cwe306` · Worktree `workspace/worktrees/andeanlogix-cwe306` · Runner `pnpm --filter @cybersim/exercises test`, `pnpm -r run typecheck`, `pnpm --filter @cybersim/frontend test`, `pnpm --filter @cybersim/backend test`.

## Specs

- **S1 Identidad.** Caso 104, `caseId=cwe-306-andeanlogix`, slug `andeanlogix-funciones-criticas`, dispositivo `AL-IR-01` visible «PC de AndeanLogix», título «AndeanLogix: cancelaciones sin explicación». Los otros cuatro casos conservan ID, orden y contenido.
- **S2 Catálogo.** Descripción literal: «Soporte reportó cancelaciones que ningún operador reconoce. Investiga el servicio, prepara una intervención y comprueba sus efectos sin impedir el trabajo autorizado». Cinco fases: Introducción, Recursos, Fases seleccionables, Responsabilidad, Entregable/Estado real.
- **S3 Entrada.** Seleccionar el caso abre Partida; reanudar conserva progreso. Barra lateral da acceso a Oficina. Sin «Ir a la oficina» compensatorio en la introducción. Fase consultada ≠ fase activa.
- **S4 Correo.** `al-mail-incident-v1` (texto literal de la sección 2 del encargo, adjuntos `incident-access.log` e `incident-shipments.json`) y `al-mail-office-v1` (no confirma el incidente). Leer mensajes ajenos o abrir bandeja no dispara AL-02.
- **S5 Escritorio.** Cuatro iconos: Correo, Portal AndeanLogix (camión SVG), Visual Studio Code (`/assets/pictures/vscode-icon.webp`), Inspector de peticiones (flechas SVG). Sin iconos de Informe/Notas/Bitácora. Estación de análisis y servidor lógico, sin NPC ni recorridos.
- **S6 Portal.** Pestañas Seguimiento público, Panel interno, Expediente, Configuración. Seguimiento ejecuta dominio sobre copia. Login de laboratorio con Cliente/Operaciones/Soporte; botones según rol. Cada acción del panel es una prueba aislada con antes/después y la copia de datos es independiente. Configuración comparte borrador con VS Code; antes del diagnóstico solo muestra estado y el texto «Podrás preparar cambios después de presentar tu explicación inicial».
- **S7 VS Code.** Árbol `README.md`, `src/routes.ts`, `src/session-registry.ts`, `src/access-policy.ts`, `web/login.ts`, `config/network.conf`, `config/maintenance.conf`, `logs/incident-access.log`, `evidence/incident-shipments.json`. Mapeo explícito a fixtures canónicos (`routes-before.txt`, etc.). Código coherente con el motor y con cada alternativa; sin resaltar la vulnerabilidad. Alternativas cerradas tras el diagnóstico en orden D, A, E, B, C.
- **S8 Inspector.** Operación, método, red, condición de sesión, modo normal/mantenimiento, destino, cuerpo, encabezado opcional; expectativa e interpretación; ejecutar/guardar; resultado con solicitud, revisión, motivo traducido, llegada, identidad comprobada, antes/después y campos cambiados; historial filtrable sin borrado; pruebas antes del diagnóstico sobre la revisión inicial.
- **S9 Contrato técnico.** Motor determinista: catálogo/red → método → autenticación/autorización → cuerpo → recurso → efecto. 401/403/405/422/404/409, `connection_blocked`/`unavailable`, `technical_error`; rechazos sin mutar `shipments`/`drivers`; sesiones fijas del registro; `X-Role` nunca amplía permisos con `server_roles`; mantenimiento no omite la política esperada.
- **S10 Fases y transiciones.** Cinco fases con consignas literales; diagnóstico (notas múltiples o «No lo sé») desbloquea intervención; decisión + revisión aplicada + «Pasar a verificación»; verificación con selección e interpretación y entrega; informe y cierre con recibos. Guardar no acredita; ejecutar no completa verificación.
- **S11 Revisiones.** Borrador, guardada, aplicada y entrega con IDs separados. Guardar no aplica. Aplicar cambia panel e Inspector. «Conservar revisión inicial» y «Entrego el estado inicial sin cambios». Resultados de otra revisión siguen visibles y marcados.
- **S12 Mensajes.** AL-01…AL-22 con disparadores observables, tono e historial; sin chips sustitutos; sin éxito genérico.
- **S13 Anotaciones.** Reutilizar activity-registry; superficies anotables (correo, adjuntos, archivos/bloques, política, sesiones, logs, envíos, configuración, solicitud/resultado/diferencia). Notas conservan caseId, intento, recurso, revisión y ejecución.
- **S14 Evidencia.** Snapshot recuperable con ejecuciones completas, revisiones, versiones, recibos; backend valida y reconstruye el dominio; pruebas del alumno separadas de la batería docente; cierre solo con recibo.
- **S15 Verificador.** B306 (funciones legítimas exactas y seguimiento desde ambas redes), Q306 (144 peticiones, oráculo independiente del bypass, comparación completa de negocio, detección de denegación posterior a mutación), Q306-forged (F306), Q306-invalid (P306), U306 (seguimiento 2 redes), C306 (ops_only). Complementos 120/121, espacios, campo ausente, 409, configuración/operación no admitidas.
- **S16 Persistencia.** `CaseEvidenceController` soporta AndeanLogix; checkpoints diagnosis/technical/report; re-ejecución de pruebas seleccionadas; congelación tras entrega técnica; exportación docente existente.
- **S17 Regresión.** AndinaPay y BibliotecaViva conservan entrada, correo, editor, notas y entregas. No tocar `andinaPayNotifications.ts` salvo lo estrictamente necesario (evitar).

## Tasks

- T1 (S9, S15) Endurecer `model.ts`: oráculo independiente del bypass, efectos exactos, rechazo sin mutación, U306 y orden de decisión. · inline
- T2 (S14, S16) Añadir `andeanlogix/case.ts` (snapshot, revisión, entrega, preparación servidor) y exportarlo. · inline
- T3 (S16) Registrar manejador AndeanLogix en `CaseEvidenceController`. · inline
- T4 (S2, S3) Catálogo y fases; compuertas de investigación en `investigated.ts`. · inline
- T5 (S4–S12) Feature frontend `andeanlogix` (datos, estado, motor de presentación, ventanas, Partida). · inline
- T6 (S12) Notificaciones AndeanLogix y alcance compartido. · inline
- T7 (S5, S8) Integración en escritorio y Partida; persistencia global. · inline
- T8 (S16, S17) Pruebas focalizadas, typecheck y build; actualizar pruebas de alcance. · inline
- T9 (S13) Verificación visual/anotación y documentación de límites. · inline

## Log

### L1
Encargo completo del usuario recibido en la conversación (secciones 1–17). Resumen operativo en `## Specs`.

### L2 · evidencia
T1–T8 implementados. Dominio con oráculo independiente del bypass, efecto exacto y U306. Caso servidor con replay de pruebas. Backend conectado. Catálogo y compuertas ajustados. Feature frontend completa. Notificaciones AL-01…AL-22. Pruebas: exercises 127, frontend 182, backend 103+6 skipped, typechecks y build OK. Recorrido visual parcial en Vite: menú, Partida, correo, escritorio, portal, seguimiento e Inspector; el backend/BD no estaba disponible, así que persistencia, recibos, notificaciones y cierre quedan pendientes de verificación con el stack completo.
