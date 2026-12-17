# Guías

Procedimientos para ejecutar, usar y mantener CyberSim. Cada guía enlaza a los contratos técnicos cuando son necesarios. La fuente normativa principal de testing es el [estándar oficial de testing](estandar-de-testing.md); las guías de calidad e integración son accesos operativos y no la contradicen.

| Guía | Destinatario y resultado |
|---|---|
| [Estándar de fases, revisión y entrega](estandar-de-fases-de-ejercicios.md) | Organizar actividades revisables, separar guardado, actuación y comprobación, conservar historia y definir el cierre de ejercicios nuevos o rediseñados |
| [Diseño de orientación, ayudas y evidencias](diseno-de-orientacion-ayudas-y-evidencias.md) | Equilibrar autonomía y orientación, graduar pistas, separar pruebas del alumno y del corrector y evitar escritura repetitiva |
| [Implementar ejercicios con el patrón de AndinaPay](implementar-ejercicios-con-el-patron-andinapay.md) | Aplicar las lecciones de AndinaPay a las pantallas, textos, comprobaciones y cierre de otros ejercicios |
| [Desarrollo local](desarrollo-local.md) | Inicializar configuración privada, arrancar todo con Compose Watch y mantener el entorno |
| [Configuración](configuracion.md) | Completar variables con sus requisitos reales de arranque |
| [Google Cloud desde cero](google-cloud-desde-cero.md) | Crear el proyecto, el cliente OAuth y compartir la carpeta de Drive |
| [Uso del sistema](uso-del-sistema.md) | Registrar estudiantes, practicar y gestionar cursos como docente |
| [Estándar oficial de testing](estandar-de-testing.md) | Fuente normativa principal para diseñar, clasificar, escribir, ejecutar y validar pruebas sin E2E y con presupuesto global de 180 s |
| [Flujo de actividad y almacenamiento](flujo-de-actividad-y-almacenamiento.md) | Contrato técnico detallado del registro de actividad, anotaciones, borradores, entregas, ledger de evidencia y sincronización server-first para reutilizar en nuevos niveles |
| [Calidad para desarrolladores](pruebas-y-calidad.md) | Acceso operativo para preparar el entorno, asegurar lint, formato, tipos, tests y build y diagnosticar fallos |
| [Tests de integración](tests-de-integracion.md) | Acceso operativo a la integración headless con Express y PostgreSQL real desechable, presupuesto de 180 s y sin E2E ni servicios externos |
| [Escenarios y RAG](escenarios.md) | Crear, validar, publicar y sincronizar una revisión de escenario |
| [Mantenimiento para humanos e IA](mantenimiento.md) | Encontrar puntos de cambio y preservar reglas y documentación |
| [Operación y despliegue](operacion-y-despliegue.md) | Preparar build, migraciones, hosting y comprobaciones operativas |
| [Resolución de problemas](resolucion-de-problemas.md) | Diagnosticar arranque, rutas, correo, datos e integraciones |

Los comandos se ejecutan desde la raíz del repositorio salvo indicación expresa. La raíz define los checks comunes; usar filtros pnpm cuando se necesite comprobar una sola app. Las guías no presuponen que existan servicios externos solo por haber copiado una plantilla.

## Ejercicios investigados

- [Implementar ejercicios investigados](implementar-ejercicios-investigados.md): procedimiento y brechas; el dominio, los verificadores, los cinco casos y su integración en oficina/escritorio existen.
