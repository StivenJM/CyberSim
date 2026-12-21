# ADR 0026: Despliegue manual desde Git y Docker Compose

- Estado: aceptado por solicitud del propietario (2026-12-21).
- Sustituye el mecanismo de distribución y disparo descrito en ADR 0021 y 0023,
  y el punto 7 de ADR 0024. Conserva el aislamiento y el ingreso HTTPS.

## Contexto y decisión

El propietario prefiere descargar el código con Git y construir sus imágenes en
el servidor. Se mantiene CI para validar los cambios; el operador decide cuándo
actualizar staging o producción con `git pull --ff-only` y Docker Compose.
No se implementan GHCR, agente pull, publicación de Releases ni `deploy.sh`.
Se conserva una plantilla separada para producción y se prohíbe su seed demo.

## Consecuencias

La infraestructura es más simple, pero la compilación consume recursos en el
servidor y puede causar una ventana de indisponibilidad. El propietario ha
excluido el respaldo automatizado y comprobará personalmente el arranque en
Ubuntu; una pérdida de datos persistentes no se recupera mediante Git. Las
compuertas de privacidad y autorización para datos reales no se eliminan.

## Evidencia y operación

El procedimiento vigente es [deploy/production.md](../../../deploy/production.md).
Los archivos de entorno reales no se versionan. Los ADR anteriores se preservan
como antecedentes, no como requisitos vigentes de automatización.
