# Partida de AndinaPay: fases y evidencia

El caso empieza mostrando el encargo en Partida. «Ir al puesto de trabajo» permite entrar a la oficina; volver a Partida conserva el avance. La introducción explica la empresa, el aviso, el rol y los productos solicitados sin identificar una clave, revisión o arreglo como respuesta. Se elimina el bloque azul y se usa el fondo gris, tipografía y superficies del resto de CyberSim.

## Fundamento y decisiones

Se consultaron las fichas locales de `cybersim-kb/Arquitectura`: **Revisión del escenario AndinaPay**, **Guía para evaluar las competencias de seguridad**, **Modelo de evidencia y validación** y **Evaluación de competencias en escenarios 3D**. Las cinco fases y su interfaz son una adaptación de producto, no una secuencia prescrita por esas fuentes.

Se evalúan productos y propiedades, no una ruta de clics. Consultar el aviso o incorporar H1 no demuestra un diagnóstico correcto. No se infiere comprensión por longitud del texto. Se separan registro del producto, resultados automáticos y revisión docente del razonamiento. La procedencia del incidente permanece abierta salvo evidencia suficiente. No se exige que todas las comprobaciones pasen para conservar una entrega con fallos.

## Consignas y transiciones

Los textos literales, productos y nombres se mantienen en `ANDINAPAY_PHASES`; los requisitos están en `phaseRequirements`, ambos en `apps/frontend/src/visual/features/andinapay/state/caseProgress.ts`. El manifiesto y el contexto de fases usan la misma definición.

| Fase | Consigna resumida | Estado que permite avanzar | Evidencia conservada |
| --- | --- | --- | --- |
| Familiarización | Comprender el encargo, distinguir afirmaciones y consultar fuentes en cualquier orden | Aviso consultado y al menos una fuente incorporada | Referencias reales añadidas desde las herramientas |
| Diagnóstico fundamentado | Proponer mecanismo, alcance y límites con referencias concretas | Diagnóstico no vacío sellado explícitamente | Texto inicial y copia de las referencias citadas en ese momento |
| Intervención justificada | Priorizar una decisión, considerar alternativas y rotar el token del archivo de liquidaciones | Decisión registrada, token reemplazado y confirmación de pasar a verificación | Decisión desde notas de Acciones y configuración resultante del reinicio |
| Verificación y entrega técnica | Elegir pruebas, anticipar resultados e interpretarlos | Prueba propia, interpretación, revisión automática de la versión y confirmación de congelación | Predicciones, resultados propios e historial, batería automática separada y copia técnica con revisión y hash |
| Informe y cierre | Comunicar hallazgos, decisión, alcance, exposición residual y desconocidos | Informe no vacío vinculado a la entrega técnica | Texto final, fechas y expediente exportable |

Las consignas futuras pueden consultarse. Las variables del entorno y el servicio se habilitan para editar después del diagnóstico; la fase se prepara con notas de Acciones y un comentario opcional. Los indicadores distinguen «Pendiente», «En curso» y «Producto registrado»; la selección visual de una fase no modifica el avance real.

## Elementos de interfaz

- Introducción sin tarjeta azul; recursos y condiciones desplegables.
- Navegación por cinco fases, con números, nombres y estado textual. La fase seleccionada se distingue de la fase en curso.
- Panel de fase: explicación, producto esperado, requisitos registrados y acciones pertinentes.
- Expediente lateral: fuentes, diagnóstico, pruebas de la versión actual, entrega técnica e informe. Los contadores expresan hechos registrados, no una nota.
- Diagnóstico inicial con confirmación de sellado; no se sobrescribe después de ver opciones de intervención.
- Intervención preparada como el diagnóstico: notas de Acciones con revisión fijada, opción explícita de no usar ninguna y comentario adicional opcional. No hay panel de controles ni selección de registros para migrar.
- El cambio técnico ocurre en las aplicaciones del escritorio: «Variables de entorno» guarda el token nuevo del archivo de liquidaciones y «Despliegue» reinicia `app-payments` para que lo tome. Reiniciar sin token se rechaza; un token distinto del filtrado aplica la recuperación de la copia operativa y la prevención.
- Verificación: pruebas elegibles con predicción previa, resultado observable e interpretación escrita. Una batería automática comprueba la versión, pero no se presenta como selección propia del estudiante.
- Confirmación específica antes de congelar; informe final y exportación JSON con huella SHA-256.
- Superficies grises, estados de color discretos, foco de teclado y estados textuales; sin resplandores. El diseño se apila en anchos pequeños.

## Estado y conservación

Un almacén compartido por estudiante sustituye las copias independientes de estado del escritorio y Partida. Las operaciones asíncronas se serializan para no perder fuentes añadidas simultáneamente. La lectura del aviso notifica inmediatamente al resto de las vistas. Se migra el formato anterior `{ state }`.

Cambiar variables o reiniciar el servicio invalida los resultados de la configuración anterior y la revisión automática; el historial de pruebas previas permanece conservado. La entrega técnica incluye copia de estado, decisión, resultados esperados, interpretación, pruebas y comprobación automática, identificada por revisión, fecha y huella. Después de congelarla solo se puede completar el informe; después del informe no se sobrescribe el expediente.

Los errores de almacenamiento, de operación y del registro remoto se muestran por separado; un fallo técnico no se convierte en un juicio sobre el estudiante. Se permite exportar el expediente aun si el registro remoto falla.

## Alcance de persistencia y evaluación

El expediente completo se guarda **en el navegador actual** y se exporta. Se reutiliza el adaptador existente de intentos para diagnóstico, comandos de entrega y explicación, pero ese contrato remoto conserva hashes y eventos, no el expediente completo restaurable desde otro navegador. Esta implementación no afirma haber añadido esa capacidad al backend. La copia exportada permite inspeccionar el contenido exacto y sus huellas; la persistencia remota de la copia completa y una interfaz de revisión/calificación docente requieren integración adicional.

El cierre significa que los productos fueron entregados. No emite una aprobación de competencia ni marca automáticamente el curso como aprobado. La valoración humana sigue pendiente hasta que exista una decisión docente registrada.

## Integración con trabajo paralelo

Se modifica `escenarioEjercicios.ts` para compartir las cinco fases, neutralizar el título/resumen y retirar los avisos posteriores que indicaban H1 y la prueba de una clave. Se conserva el primer mensaje de aviso; al integrar debe respetarse cualquier nueva redacción de ese primer mensaje hecha por otro agente.

`AndinaPayCaseWorkspace.tsx` pasa a compartir el almacén y elimina la completación de fase por adjuntar H1. La integración de otros paneles de despliegue o claves debe escribir en el mismo almacén mediante sus comandos; no debe volver a crear otra copia independiente del estado.

Los ejercicios tradicionales conservan su contexto ECS y ahora muestran su descripción de fase existente. Los tests antiguos de AndinaPay pasan por la nueva introducción antes de abrir el escritorio.
