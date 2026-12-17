# Estándar de fases, revisión y entrega de ejercicios

**Estado:** estándar vigente de diseño y autoría para ejercicios nuevos o rediseñados.  
**Fecha:** 15 de diciembre de 2026.  
**Destinatarios:** autores de ejercicios, docentes, diseñadores y agentes que los implementan.

Este documento define cómo organizar el trabajo del estudiante sin convertirlo en una sucesión de formularios o pasos que revelan la solución. Se complementa con la [guía de orientación, ayudas y evidencias](diseno-de-orientacion-ayudas-y-evidencias.md).

Es una norma de diseño adoptada para CyberSim a partir de investigación y decisiones del propietario. Su publicación **no significa que todos los ejercicios actuales ya la cumplan** ni que su eficacia se haya comprobado con estudiantes. Adaptar un ejercicio existente requiere una tarea de implementación y su validación correspondiente. No modifica automáticamente el tutorial ni los intentos históricos.

## 1. Alcance y uso obligatorio

Antes de crear o rediseñar fases, el autor DEBE consultar ambas guías. La presente es la referencia para organización del trabajo, estados, revisiones y cierre; la guía complementaria regula cuánto orientar, qué mostrar y qué escritura solicitar. Los contratos técnicos existentes se consultan en [actividad y almacenamiento](flujo-de-actividad-y-almacenamiento.md). La autoridad de testing permanece en el [estándar de testing](estandar-de-testing.md).

**DEBE** indica obligación; **NO DEBE**, prohibición; **DEBERÍA**, preferencia cuya excepción se justifica; **PUEDE**, alternativa permitida. Una restricción de un contrato actual no autoriza a cambiar silenciosamente el objetivo educativo: se documenta la brecha y se planifica su adaptación.

Las fases describen actividades de trabajo. No certifican conocimiento por el hecho de avanzar. En esta guía, una **evidencia** es un elemento conservado que ayuda a juzgar una actuación: una configuración, un resultado o una explicación. Abrir una pantalla solo demuestra que se abrió.

## 2. Definir el encargo antes de dibujar fases

El autor DEBE dejar por escrito:

| Pregunta | Contenido requerido |
| --- | --- |
| ¿Qué se quiere observar? | Capacidad concreta: diagnosticar, intervenir, elegir comprobaciones, explicar límites u otra |
| ¿Qué debe saber previamente el alumno? | Conocimientos y uso de herramientas que no se enseñarán durante el intento |
| ¿Es práctica o evaluación? | Si se busca enseñar con apoyo o observar lo que ya sabe; recursos y ayudas permitidos |
| ¿Qué puede hacer realmente? | Aplicaciones disponibles, operaciones editables y materiales de solo lectura |
| ¿Qué se considera una solución válida? | Propiedades de seguridad y funcionamiento que deben conservarse, admitiendo alternativas |
| ¿Qué presentará? | Explicación y artefactos pertinentes; no pedir implementación donde solo se puede leer |
| ¿Qué puede quedar sin resolver? | Riesgo residual, incertidumbre y límites de las herramientas |
| ¿Cómo acaba el intento? | Presentación, plazo o abandono declarado, con tratamiento de incidencias |

Ejemplo: si el estudiante solo puede cambiar una configuración, NO DEBE afirmarse que se evalúa su capacidad de reescribir el backend. Si selecciona pruebas de un menú fijo, se observa selección e interpretación dentro de ese menú; no diseño independiente de pruebas.

## 3. Estructura común del trabajo

Cada ejercicio DEBE permitir reconocer estas actividades. Los nombres visibles pueden adaptarse al relato y no obligan a crear cinco pantallas.

| Actividad | Pregunta del estudiante | Producto observable | Posibles retornos |
| --- | --- | --- | --- |
| Familiarización | ¿Qué ocurre, qué me encargaron y con qué cuento? | Aviso y recursos accesibles; consulta registrada cuando proceda | Consultar de nuevo en cualquier momento |
| Investigación y diagnóstico | ¿Qué creo que sucede y en qué me baso? | Hipótesis revisable y fuentes pertinentes | Volver tras nueva información o un resultado contradictorio |
| Intervención | ¿Qué voy a cambiar y por qué? | Decisión y actuación efectiva sobre el entorno | Modificar, corregir o deshacer cuando la herramienta lo permita |
| Comprobación e interpretación | ¿Qué efectos tuvo y qué puedo concluir? | Entradas, resultados, versión y explicación de alcance | Antes o después de intervenir; nuevas pruebas o nuevas hipótesis |
| Entrega y cierre | ¿Qué presento y qué queda pendiente? | Instantánea identificable del trabajo y síntesis del estudiante | Volver al trabajo hasta presentar; después, preservar la entrega |

**Comprobar DEBE estar disponible durante el trabajo.** No se reserva para después de declarar terminada la intervención. Por ejemplo, una comprobación inicial permite comparar el comportamiento antes y después del cambio; se denomina línea base.

El alumno DEBE poder volver a investigar y revisar su diagnóstico mientras el intento siga abierto. NO DEBE volver a presentar todos los formularios para hacerlo. Si una restricción responde al dominio, debe explicarse: no poder recuperar un recurso destruido es diferente de bloquear una pantalla por orden de fases.

```mermaid
flowchart TD
    E["Encargo y recursos"] --> I["Investigar y plantear hipótesis"]
    I --> A["Intervenir"]
    I --> C["Comprobar e interpretar"]
    A --> C
    C --> I
    C --> A
    I --> P["Preparar entrega"]
    C --> P
    P --> I
    P --> F["Presentar"]
```

El diagrama muestra posibilidades, no un recorrido obligatorio. Revisar un diagnóstico no obliga a cambiarlo si la nueva evidencia lo respalda. Un fallo de comprobación tampoco exige siempre regresar a diagnóstico: puede deberse a aplicación incompleta del cambio o a una incidencia del instrumento.

## 4. Presentación en Partida y en las herramientas

Al entrar en un ejercicio investigativo, la vista inicial DEBE ser Partida, con contexto, responsabilidad y acceso al aviso inicial. DEBE poder consultarse de nuevo sin perder el trabajo. NO DEBE abrirse directamente una instrucción que identifique el control que resuelve el incidente.

La experiencia DEBERÍA organizarse en cuatro áreas comprensibles:

| Área | Contenido |
| --- | --- |
| Encargo | Qué investigar, recursos, límites y condiciones del intento |
| Mi investigación | Hipótesis y explicación revisables; notas opcionales |
| Herramientas | Aplicaciones del escenario para consultar, actuar y comprobar |
| Entrega | Síntesis, evidencias y previsualización de lo que se presentará |

Las actividades de la sección anterior pueden aparecer dentro de estas áreas. No hay contradicción entre cinco actividades y cuatro áreas de interfaz: no representan lo mismo. No se obliga a abandonar las aplicaciones para escribir en Partida después de cada operación.

Si se conservan pestañas llamadas Diagnóstico, Intervención y Verificación, DEBEN permitir retornos y distinguir registro de corrección. El botón «Siguiente» no acredita solución ni sustituye una comprobación. No se bloquean herramientas solo por no haber creado una nota.

## 5. Estados separados: escrito, hecho y comprobado

El sistema DEBE distinguir los estados siguientes, adaptando los que correspondan al ejercicio:

| Aspecto | Estados posibles | Evidencia necesaria |
| --- | --- | --- |
| Explicación | Sin registrar, borrador, revisión guardada, presentada | Texto y revisión |
| Actuación | Sin cambio, cambio guardado, cambio aplicado | Operación confirmada y estado efectivo |
| Comprobación | Sin resultado, resultado de versión actual, resultado histórico, fallo del instrumento | Entrada, salida y versión comprobada |
| Valoración docente | Pendiente, evidencia suficiente, parcial, contraria o insuficiente para juzgar | Criterio de revisión y evidencia utilizada |

Además, la evaluación distingue producto requerido no presentado, capacidad no observada e incidencia técnica. Estos casos no se convierten automáticamente en la misma calificación.

Ejemplo de AndinaPay: escribir «reemplacé la credencial» permite mostrar «Decisión guardada». Guardar una variable permite mostrar «Configuración guardada». Solo observar que el servicio la utiliza permite afirmar «Configuración aplicada». Ninguno de esos mensajes equivale a «Incidente resuelto».

Una marca V o verde DEBE indicar claramente qué confirma. NO DEBE representar a la vez guardado, actuación y aprobación. El texto «Producto registrado» puede ser insuficiente si el resto de la presentación parece un certificado de corrección.

## 6. Progreso que se puede mostrar

Se PUEDE indicar «Hipótesis guardada», «Dos resultados disponibles», «Una comprobación corresponde a una versión anterior» o «Explicación final pendiente». Son hechos del trabajo registrado.

NO DEBE publicarse un porcentaje general de «incidente resuelto» que mezcle documentos, cambios, propiedades técnicas y competencia. Tampoco se revela la cantidad de defectos ocultos mediante casillas vacías. Los criterios generales de calidad y los requisitos de presentación sí DEBEN estar disponibles desde el encargo.

El estudiante conoce el efecto de sus acciones mediante herramientas y resultados observables, conforme a la guía complementaria. La ausencia de una lista de respuestas no justifica ocultarle si un archivo abrió, si un cambio se guardó o si el instrumento falló.

## 7. Escritura y productos durante las fases

Las notas de trabajo son opcionales. NO DEBE exigirse una nota por archivo, clic, intervención o repetición de prueba. El sistema DEBE registrar actuaciones y resultados que pueda observar; el alumno explica sus razones y conclusiones.

El producto escrito común DEBERÍA permitir estas tres partes, en una misma explicación revisable:

1. **Qué concluyo y en qué me baso:** hipótesis actual y evidencias que la sostienen o contradicen.
2. **Qué hice y por qué:** decisión, alternativa relevante y relación con cambios efectivos.
3. **Qué comprobé y qué queda pendiente:** resultados, interpretación, funcionamiento legítimo y límites.

La división en tres partes es una decisión de CyberSim, no una cantidad demostrada como óptima por la literatura. Si el encargo solo evalúa diagnóstico, se piden las partes pertinentes. No se exige inventar intervenciones.

El alumno DEBE poder escribir directamente y reutilizar notas o evidencias. No se exige fabricar una «nota principal» para habilitar un informe. Una misma evidencia puede respaldar varios argumentos sin contar como varias observaciones independientes. No se califica cantidad de notas, extensión o número de clics.

Cuando se observe la selección de pruebas, un plan breve PUEDE cubrir una comparación y sus repeticiones. Las predicciones se conservan antes de observar el resultado; no se rellenan después como si hubieran sido previas. La guía complementaria desarrolla esta regla.

## 8. Hipótesis y resultados conservan historia

El diagnóstico inicial PUEDE conservarse como una revisión histórica, pero NO DEBE impedir actualizar la conclusión actual. Si se necesita observar una hipótesis antes del primer cambio, debe existir una captura breve con una declaración de incertidumbre posible, sin convertirla en una respuesta definitiva.

Cada comprobación DEBE conservar, como mínimo, su instrumento, entrada, resultado, versión efectiva del entorno y momento. La justificación técnica de vigencia DEBE quedar definida por el autor: qué cambios afectan al resultado y cuáles no.

Si cambia un control relevante, una prueba anterior deja de demostrar el estado actual; se conserva como histórica. Editar una nota no invalida por sí solo un resultado técnico. Si no se puede determinar vigencia de forma fiable, se indica esa limitación y se permite repetir la prueba. No se presenta un resultado antiguo como validación vigente.

El fallo de una herramienta DEBE distinguirse de un rechazo esperado. «No se pudo ejecutar» no significa «Acceso bloqueado correctamente».

## 9. Preparar y presentar una entrega

El intento tiene tres estados de trabajo: abierto, preparando entrega y presentado. Los problemas de sincronización se indican aparte.

Al preparar la entrega, el alumno DEBE ver qué explicación, configuración y resultados quedarán conservados. Puede volver al trabajo. La revisión previa no congela definitivamente su intervención.

Al presentar, el sistema DEBE conservar una instantánea consistente e identificable de la explicación, artefacto efectivo, pruebas, ayudas recibidas y versiones de tarea y verificador. No se mezclan resultados de un entorno con una configuración posterior. La operación debe respetar las garantías existentes de almacenamiento, ownership y reintento; esta norma no prescribe reemplazarlas.

Solo tras confirmación de persistencia se comunica «Entrega recibida». Si el envío queda pendiente o falla, se informa ese estado y se preserva el trabajo. Una confirmación de recepción no implica aprobación.

NO DEBE exigirse que todos los contrastes internos sean satisfactorios para recibir la entrega. Una versión incompleta puede aportar evidencia de desempeño parcial. El alumno puede declarar «no pude determinar la causa» o «no conseguí aplicar la corrección»; la entrega es válida como producto presentado, aunque su contenido no satisfaga el criterio académico.

Una falta administrativa o un envío inválido se distingue de una solución técnicamente incompleta. El sistema puede rechazar un envío mal formado sin exigir acierto académico para presentarlo.

Después de presentar, la instantánea no se sobrescribe. Un nuevo intento o una entrega revisada, si se permiten, tienen identidad y condiciones explícitas. Se conserva la exposición previa a ayudas y soluciones.

Si hay plazo de sesión o abandono, la especificación DEBE indicar qué se guarda y si constituye borrador recuperable o entrega automática. Un borrador no se presenta como entrega voluntaria. Los intentos históricos no se migran ni eliminan como efecto secundario de aplicar estas guías.

## 10. Plantilla de autoría por actividad

Completar antes de implementar; los campos describen diseño, no nuevos campos obligatorios del formulario del alumno.

```text
Ejercicio y revisión:
Propósito: práctica / evaluación; capacidades que se observarán:
Conocimientos previos y herramientas que puede modificar:
Actividad y pregunta que debe poder responder:
Fuentes e instrumentos disponibles:
Producto observable, si corresponde:
Estado que se mostrará y evidencia que lo respalda:
Qué se registra automáticamente:
Qué explicación humana se solicita y por qué:
Qué permite volver, revisar o repetir:
Restricciones reales del dominio y su justificación:
Ayudas permitidas y vínculo a su política:
Cambios que vuelven históricos los resultados:
Condiciones de presentación, plazo y recuperación de fallos:
Soluciones alternativas y casos incompletos que se admitirán:
Comprobación de implementación y pilotaje educativo pendientes:
```

## 11. Ejemplos de aplicación a diferentes ejercicios

| Caso | Actuación y comprobación posibles | Revisión que debe permitirse |
| --- | --- | --- |
| Credencial expuesta | Cambiar configuración y comparar accesos y operación legítima | Revisar si el cambio se aplicó o si la hipótesis explica el acceso |
| Consulta SQL insegura | Aplicar una corrección disponible y contrastar entradas adversarias y legítimas | Revisar una corrección que impide el ataque pero rompe búsquedas válidas |
| Autorización | Cambiar el control y contrastar acceso propio y ajeno | Revisar si la restricción actúa en la frontera adecuada |

Son ejemplos de diseño. Solo se utilizan si las capacidades existen en la versión administrada. No se publican como lista de pasos o pruebas exactas que el alumno debe seguir. Si una copia filtrada continúa expuesta fuera de la organización, reconocer ese límite puede ser correcto: no exigir volver verde un efecto que la intervención no puede revertir.

## 12. Aceptación, adopción y mantenimiento

Un ejercicio cumple este estándar cuando se puede demostrar que:

- Se encuentra el encargo y se entienden los recursos sin conocer la solución.
- Guardar texto no acredita ejecución ni corrección.
- Se puede comprobar antes y después de intervenir y revisar la hipótesis.
- Volver al trabajo no exige repetir formularios ni borra evidencias.
- Los resultados indican versión y diferencian fallo técnico de resultado del dominio.
- Las notas no son un peaje por operación y la explicación final es reutilizable.
- Se admiten soluciones alternativas que satisfagan propiedades y se conserva desempeño incompleto.
- La entrega confirmada identifica una instantánea y no se sobrescribe.
- Las ayudas y el juicio docente permanecen separados de los hechos técnicos.

El autor DEBE contrastar estas condiciones con entregas sintéticas: sin cambios, texto convincente con mala actuación, actuación correcta sin explicación, resultado antiguo, alternativa válida, fallo de instrumento y entrega parcial.

La implementación futura selecciona pruebas de dominio, componentes, contratos e integración según el estándar de testing. No se añaden E2E, automatización de navegador completo ni WebGL real. La revisión manual de comprensión con personas es una validación educativa distinta de las pruebas de software.

Para un ejercicio existente, registrar diferencias y plan de adaptación; no declarar cumplimiento por renombrar pestañas. Versionar cambios y preservar intentos anteriores. El tutorial puede seguir enseñando acciones explícitas; no se cambia por aplicar retroactivamente reglas de evaluación a una actividad introductoria.

## 13. Fundamento y límites de la norma

La investigación focalizada local está en `workspace/investigacion1`, con 114 fichas: 104 consultas de resumen o resumen con secciones, nueve de extractos y una bibliográfica. No son 114 textos completos ni estudios independientes. Las referencias siguientes permiten usar esta guía aunque esa carpeta no acompañe una copia del repositorio.

| Referencia | Qué fundamenta | Qué no demuestra |
| --- | --- | --- |
| Pedaste et al. (2015), [Phases of inquiry-based learning](https://doi.org/10.1016/j.edurev.2015.02.003) | Investigación, revisión y reflexión conectadas | La máquina de estados exacta de CyberSim |
| Panadero (2017), [Six Models of Self-regulated Learning](https://doi.org/10.3389/fpsyg.2017.00422) | Planificación, seguimiento y revisión del trabajo | Que una distribución de pantallas sea óptima |
| Kane (2013), [Validating the Interpretations and Uses of Test Scores](https://doi.org/10.1111/jedm.12000) | Justificar lo que se concluye de una evidencia | Competencia amplia desde un resultado técnico aislado |
| Rahimi y Shute (2023), [Stealth assessment](https://myweb.fsu.edu/vshute/pdf/ETRD2023.pdf) | Vincular indicadores y capacidades mediante un modelo explícito | Validez automática de eventos o puntuaciones de CyberSim |

La organización, los estados visibles y la síntesis de tres partes son decisiones adoptadas para el proyecto. Su efectividad requiere pilotaje: comprobar comprensión de estados, navegación, carga de escritura y suficiencia de evidencia. No asignar umbrales supuestamente científicos sin medirlos.
