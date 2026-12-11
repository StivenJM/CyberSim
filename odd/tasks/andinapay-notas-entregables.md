# Notas del estudiante y entregables de AndinaPay

Objetivo: unificar notas, entregables de «Partida» y registro/exportación, sin duplicar formularios.
Rama: `new-branch`. Pruebas: `pnpm -r run typecheck`; `pnpm --filter @cybersim/{frontend,backend,exercises} exec vitest --run`; Playwright focalizado.

## Specs

- S1. Cada nota tiene una etiqueta persistida por revisión: `observation` («Observaciones») o `action` («Acciones»). Una nota nueva usa Observaciones por defecto; cambiarla no borra texto ni referencias.
- S2. La etiqueta se guarda en la revisión, el borrador, la operación pendiente y la exportación. Una nota antigua sin etiqueta se lee como Observaciones sin crear revisiones artificiales.
- S3. Cambiar solo la etiqueta crea una revisión si el intento es editable; guardar sin cambios no crea revisiones vacías.
- S4. El editor, el listado, el filtro de la bitácora, las revisiones y la preparación de entregables distinguen visualmente Observaciones (azul) y Acciones (ámbar), con texto además de color y foco visible.
- S5. «Partida» conserva sus cinco fases. El diagnóstico, la justificación, la interpretación y el informe se preparan seleccionando la revisión actual de una nota principal y notas de apoyo; no hay editores duplicados.
- S6. La presentación guarda una copia recuperable con texto, tipo, referencias, `noteId` y revisión. El servidor comprueba que la revisión pertenece al intento vinculado y coincide; una selección alterada se rechaza.
- S7. La copia presentada queda congelada: editar la nota después no cambia la entrega. Guardar una nota o cambiar su etiqueta no completa fases; solo la presentación confirmada por el servidor avanza.
- S8. El texto presentado admite 5000 caracteres; si la selección los supera se bloquea con aviso, sin recortar.
- S9. La bitácora elimina la pestaña «Diagnóstico» y conserva explicaciones posteriores y recibo de entrega en una sección de consulta; las notas se filtran por Todas/Observaciones/Acciones.
- S10. Los intentos anteriores se leen en modo compatible; los borradores viejos de «Partida» se conservan y no se convierten automáticamente en entregas.

## Tasks

- T1. Etiqueta de nota en contrato, backend, migración, repositorio y servicio. Hecho.
- T2. Etiqueta en proveedor, borradores, editor, listado, filtros y revisiones. Hecho.
- T3. Tipo de entregable en el snapshot del expediente y validación de copias. Hecho.
- T4. Preparación de productos desde notas en «Partida». Hecho.
- T5. Validación servidor de revisiones seleccionadas. Hecho.
- T6. Bitácora sin pestaña Diagnóstico y con filtros por tipo. Hecho.
- T7. Exportación de etiquetas/productos y compatibilidad. Hecho.
- T8. Pruebas y documentación. Hecho.

## Log

L1. «Implementa la integración entre las notas del estudiante, los entregables del ejercicio AndinaPay y las fases de la pantalla Partida... completa la persistencia, las validaciones, la sincronización, el avance de fases y la exportación para el docente.»

L2. Evidencia: migración `20261204000000_note_type` aplicada y columnas verificadas en PostgreSQL; Vitest frontend 133, backend 97 (+6 omitidas) y exercises 91; `NoteSelections.test.ts` 4/4; typecheck de todo el workspace OK; build de frontend OK; Biome OK. Playwright: `anotaciones.spec.ts` 3/3 (nota nueva en Observaciones, cambio a Acciones, guardado, recarga y reapertura) y `andinapay-notes-deliverables.spec.ts` 1/1 (prepara y presenta el diagnóstico desde una nota y verifica la copia enviada al expediente). `activity-3d-selection` pasó sola; bajo 4 workers coincidió con un flaky de coordenadas 3D.

L3. Limitaciones conocidas: la migración se aplicó y sus columnas se verificaron en PostgreSQL, pero no se ejecutó un recorrido HTTP autenticado contra esa base con una sesión real; la persistencia de notas se probó con el servicio y el repositorio en memoria, la validación de selecciones con Prisma simulado y el flujo de interfaz con la API simulada. La selección de notas usa la revisión actual de cada nota, no un navegador de revisiones históricas; la entrega conserva la revisión elegida y la bitácora permite abrir la nota actual por separado. El estudiante revisa las referencias de las notas seleccionadas, pero aún no elige un subconjunto de ellas para la entrega. La bitácora no muestra todavía un chip «usada en entrega» por nota; la identificación de la revisión está en la tarjeta de Partida y en la exportación. La validación cruzada de revisiones usa el intento de registro vinculado (`id_intento_ledger`); no cubre escenarios sin ese vínculo. La asociación entre cada cambio técnico aplicado y la revisión de justificación vigente se conserva al congelar la entrega técnica, no por cada operación intermedia. El espejo del diagnóstico en el registro se confirma después del expediente; si falla la red, queda pendiente en la cola local y el expediente sigue siendo la fuente autoritativa.

L4. Servicio de aplicación: se añadió la app «Despliegue» con estado verde/amarillo/rojo, inicio, detención y reinicio de pp-payments. El estado persistido incluye serviceStatus y serviceKey; tras publicar la recuperación, serviceKey sigue en legacy-demo hasta reiniciar. La fase 3 y las comprobaciones/entrega exigen servicio en ejecución con la clave configurada. Las variables de entorno ahora son editables y persisten en el expediente. Se eliminó la app «Cierre» y el banco criptográfico se reemplazó por la lista simple de variables.
