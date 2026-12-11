# Modo global de anotación

Objetivo: una sola entrada de anotación fuera de la simulación, con selección de elementos in situ.
Rama: `new-branch`. Runner: `pnpm --filter @cybersim/frontend exec vitest --run` y Playwright para E2E.

## Specs

- S1. Existe un único botón cuadrado «Anotar» fijo arriba a la derecha, debajo del botón de registros/notificaciones. Solo se muestra en `/`, `/redes` y `/dispositivos` cuando el intento permite escritura.
- S2. El botón alterna el modo anotación con `aria-pressed`; el estado activo se ve en el botón. `Escape` desactiva el modo.
- S3. En modo anotación se muestra una ayuda persistente («Modo anotación · Haz clic en un elemento resaltado. Esc para salir.»), el cursor es crosshair sobre elementos anotables y el elemento bajo el puntero se resalta con un contorno sólido; el resto usa contorno punteado.
- S4. Al hacer clic en un elemento anotable se abre el panel de anotación existente para su `resourceRef` y el modo se desactiva. Los controles interactivos dentro de una superficie anotable (botones, enlaces, campos) conservan su función.
- S5. Se eliminan todos los botones y menús contextuales de anotación dentro de la simulación: escena 3D, tarjeta de entidad, topología, iconos/ventanas del escritorio, correo y adjunto de AndinaPay, VS Code, repositorio y banco criptográfico.
- S6. En la escena 3D, las entidades interactivas muestran un anillo de anotación y un clic en modo anotación abre su nota.
- S7. En redes, los nodos anotables se resaltan y un clic en modo anotación abre su nota.
- S8. En el escritorio, iconos de aplicación y ventanas se resaltan y abren la nota de la herramienta.
- S9. En AndinaPay, el correo seleccionado, la vista previa de adjunto, el material del IDE, el archivo del repositorio y el resultado del banco son anotables desde su contenido.
- S10. Pruebas y documentación se actualizan; la suite de frontend, los tipos y el lint quedan en verde.

## Tasks

- T1. Estado global, registro de objetivos y listeners (S1-S4) — inline. Hecho.
- T2. Control visual y estilos de retroalimentación (S1-S3) — inline. Hecho.
- T3. Escena 3D (S5, S6) — inline. Hecho.
- T4. Redes (S5, S7) — inline. Hecho.
- T5. Escritorio (S5, S8) — inline. Hecho.
- T6. AndinaPay (S5, S9) — inline. Hecho.
- T7. E2E y documentación (S10) — inline. Hecho.

## Log

L1. «Quiero que revises todas las partes donde se hacen anotaciones... quites todo donde actualmente se pueden hacer anotaciones y en su lugar mejor pongas un botón "Anotar"... abajo del botón de notificaciones... se activará un modo en el que presionando el mouse en ciertos elementos que antes podía anotar (esto debe tener retroalimentación...).»

L2. Evidencia: `vitest` frontend 133/133; `typecheck` OK; Biome OK; Playwright `anotaciones.spec.ts` 3/3 y `activity-3d-selection.spec.ts` 1/1. `andinapay-partida.spec.ts` falla localmente por el aviso de sesión del registro contra el backend real con token E2E, no por este cambio.

L3. El panel de anotación quedaba detrás del escritorio simulado (`MonitorDesktopOverlay`, z-index 100). Se elevó la capa de actividad fuera de la simulación: backdrop 300, bitácora 301, panel de anotación 302, gates 400; botones externos a 160. E2E de anotaciones sigue 3/3.

L4. La retroalimentación no se veía en redes ni en 3D: en redes el atributo `data-node-annotatable` estaba en el hijo y el CSS lo buscaba en `.react-flow__node`; ahora el contorno punteado se aplica al nodo anotable (verificado por E2E). En 3D se añadió una etiqueta DOM «Anotar · <elemento>» con borde punteado sobre cada entidad interactiva, además del anillo; verificado por E2E en `activity-3d-selection`.

L5. Se retiró de la nota la sección «Vincular otro material o prueba ya accesible» y el método `addAnnotationReference`; la nota queda asociada solo al recurso desde el que se abrió. Se actualizaron el contador de la nota y la documentación. Vitest 133/133, Biome OK, Playwright `anotaciones.spec.ts` 3/3.

L6. Flujo de guardado: al confirmar el servidor, la nota nueva vacía el texto y muestra «Anotación guardada en el servidor.» con punto verde; el botón se deshabilita con texto vacío. Se eliminó «Archivar»/«Restaurar» de la interfaz y los métodos `archiveAnnotation`/`restoreNote`. Cada nota nueva se crea desde el recurso; editarla desde la bitácora conserva su texto y crea revisiones. E2E verifica guardado, vaciado, mensaje y ausencia de «Archivar».

L7. Anotación del PC en 3D: el menú radial «Configurar» podía quedar abierto al activar el modo y capturar el clic; ahora se cierra al activar el modo. La tarjeta flotante de la entidad también es objetivo de anotación. E2E de `activity-3d-selection` hace clic en la etiqueta 3D «Anotar · …» y verifica que se abre el panel.

L8. Bitácora simplificada: se quitaron el filtro por recurso, la casilla «Incluir archivadas», la etiqueta de modalidad («Evaluación») y el chip de versión «v1» de cada nota. Las notas archivadas de datos antiguos ya no se listan; la búsqueda sigue disponible. Vitest 133/133, typecheck OK y Playwright de anotaciones 3/3.
