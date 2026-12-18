# Estándar oficial de testing de CyberSim

**Estado:** normativa vigente y fuente normativa principal de CyberSim para el diseño, implementación, organización, ejecución y mantenimiento de todas las pruebas automatizadas.  
**Ámbito:** repositorio CyberSim completo (`apps/frontend`, `apps/backend`, `packages/*`, `infra`, documentación y GitHub Actions).  
**Fecha de esta revisión documental:** 2026-12-14, sobre la rama `new-branch` en el commit `3c4feaa`.

> Esta guía es la **única fuente normativa principal** de testing. Las guías [pruebas y calidad](pruebas-y-calidad.md) y [tests de integración](tests-de-integracion.md) son accesos operativos que resumen y facilitan la ejecución de este estándar; si existe contradicción, prevalece `docs/guides/estandar-de-testing.md`. Las instrucciones para agentes en [`AGENTS.md`](../../AGENTS.md) dirigen a esta guía y no sustituyen su lectura.

## Índice

1. [Propósito, alcance y autoridad](#1-propósito-alcance-y-autoridad)
2. [Terminología normativa](#2-terminología-normativa)
3. [Antecedentes y lecciones aprendidas](#3-antecedentes-y-lecciones-aprendidas)
4. [Política oficial de testing](#4-política-oficial-de-testing)
5. [Clasificación oficial de pruebas](#5-clasificación-oficial-de-pruebas)
6. [Árbol de decisión para elegir el tipo de prueba](#6-árbol-de-decisión-para-elegir-el-tipo-de-prueba)
7. [Matriz de selección por tipo de funcionalidad](#7-matriz-de-selección-por-tipo-de-funcionalidad)
8. [Organización de directorios, archivos y convenciones](#8-organización-de-directorios-archivos-y-convenciones)
9. [Procedimiento obligatorio para cada modificación](#9-procedimiento-obligatorio-para-cada-modificación)
10. [Plantilla reutilizable de plan de testing](#10-plantilla-reutilizable-de-plan-de-testing)
11. [Estructura interna de cada prueba](#11-estructura-interna-de-cada-prueba)
12. [Convenciones de nombres](#12-convenciones-de-nombres)
13. [Diseño sistemático de casos](#13-diseño-sistemático-de-casos)
14. [Técnicas de diseño de pruebas](#14-técnicas-de-diseño-de-pruebas)
15. [Reglas de aserciones](#15-reglas-de-aserciones)
16. [Mocks, stubs, fakes, spies y fixtures](#16-mocks-stubs-fakes-spies-y-fixtures)
17. [Aislamiento y reproducibilidad](#17-aislamiento-y-reproducibilidad)
18. [Control del tiempo y operaciones asíncronas](#18-control-del-tiempo-y-operaciones-asíncronas)
19. [Normativa para pruebas unitarias](#19-normativa-para-pruebas-unitarias)
20. [Normativa para componentes React](#20-normativa-para-componentes-react)
21. [Normativa para integración de frontend](#21-normativa-para-integración-de-frontend)
22. [Normativa para integración HTTP](#22-normativa-para-integración-http)
23. [Normativa para autenticación y autorización](#23-normativa-para-autenticación-y-autorización)
24. [Normativa para PostgreSQL](#24-normativa-para-postgresql)
25. [Seguridad de bases de datos de testing](#25-seguridad-de-bases-de-datos-de-testing)
26. [Normativa para contratos](#26-normativa-para-contratos)
27. [Normativa para servicios externos](#27-normativa-para-servicios-externos)
28. [Normativa para ECS y escena tridimensional](#28-normativa-para-ecs-y-escena-tridimensional)
29. [Normativa específica para ejercicios](#29-normativa-específica-para-ejercicios)
30. [Matriz de ejemplos específicos de CyberSim](#30-matriz-de-ejemplos-específicos-de-cybersim)
31. [Presupuesto temporal oficial](#31-presupuesto-temporal-oficial)
32. [Qué incluye el presupuesto de integración y tipos de tiempo](#32-qué-incluye-el-presupuesto-de-integración-y-tipos-de-tiempo)
33. [Timeouts individuales y por suite](#33-timeouts-individuales-y-por-suite)
34. [Reintentos y pruebas inestables](#34-reintentos-y-pruebas-inestables)
35. [Detección de regresiones de rendimiento](#35-detección-de-regresiones-de-rendimiento)
36. [Procedimiento para una suite demasiado lenta](#36-procedimiento-para-una-suite-demasiado-lenta)
37. [Paralelismo y uso de recursos](#37-paralelismo-y-uso-de-recursos)
38. [Gestión de recursos y teardown](#38-gestión-de-recursos-y-teardown)
39. [Prevención de ejecuciones incompletas](#39-prevención-de-ejecuciones-incompletas)
40. [Cobertura de código y cobertura funcional](#40-cobertura-de-código-y-cobertura-funcional)
41. [Redundancia de pruebas](#41-redundancia-de-pruebas)
42. [Comandos oficiales y ejemplos de ejecución](#42-comandos-oficiales-y-ejemplos-de-ejecución)
43. [Secuencia de ejecución durante el desarrollo](#43-secuencia-de-ejecución-durante-el-desarrollo)
44. [Arquitectura oficial de GitHub Actions](#44-arquitectura-oficial-de-github-actions)
45. [Reportes y diagnósticos](#45-reportes-y-diagnósticos)
46. [Catálogo de malas prácticas prohibidas](#46-catálogo-de-malas-prácticas-prohibidas)
47. [Revisión y mantenimiento de pruebas existentes](#47-revisión-y-mantenimiento-de-pruebas-existentes)
48. [Criterios para introducir dependencias de testing](#48-criterios-para-introducir-dependencias-de-testing)
49. [Definición de terminado (Definition of Done)](#49-definición-de-terminado-definition-of-done)
50. [Formato del informe de validación de cada agente](#50-formato-del-informe-de-validación-de-cada-agente)
51. [Ejemplos completos de aplicación](#51-ejemplos-completos-de-aplicación)
52. [Garantías residuales de la estrategia](#52-garantías-residuales-de-la-estrategia)
53. [Fundamentos de la investigación](#53-fundamentos-de-la-investigación)
54. [Referencias técnicas y científicas](#54-referencias-técnicas-y-científicas)
55. [Matriz de trazabilidad de la normativa](#55-matriz-de-trazabilidad-de-la-normativa)
56. [Observaciones de consistencia con el repositorio](#56-observaciones-de-consistencia-con-el-repositorio)

---

## 1. Propósito, alcance y autoridad

Esta guía establece una guía normativa, permanente, detallada y reutilizable para diseñar, implementar, organizar, ejecutar y mantener todas las pruebas automatizadas de CyberSim. Su finalidad es evitar que vuelva a ocurrir el problema de CyberSim en el que las pruebas automatizadas llegaron a consumir más de 30 minutos debido a decisiones inadecuadas sobre alcance, dependencias, timeouts, reintentos y arquitectura de testing.

La guía **DEBE** consultarse obligatoriamente cada vez que un desarrollador o agente de inteligencia artificial:

- Añada una funcionalidad.
- Modifique una funcionalidad existente.
- Corrija un error.
- Añada o modifique un ejercicio.
- Refactorice código.
- Modifique componentes visuales.
- Modifique el motor ECS o la escena tridimensional.
- Modifique contratos.
- Modifique el backend.
- Modifique la base de datos.
- Modifique dependencias.
- Modifique infraestructura.
- Modifique GitHub Actions.
- Añada, elimine o modifique pruebas.

El objetivo es que dos agentes diferentes, ante una misma modificación, apliquen criterios de testing razonablemente equivalentes. La guía **DEBE** poder comprenderse sin acceder a conversaciones previas y **NO DEBE** depender de que el lector investigue por su cuenta el significado de una instrucción.

La guía **NO DEBE** interpretarse como una recomendación opcional que el agente pueda ignorar cuando considere que tiene poco tiempo. La normativa específica de CyberSim prevalece sobre recomendaciones generales de fuentes externas.

## 2. Terminología normativa

Las palabras clave de esta guía tienen el siguiente significado:

| Término | Significado |
|---|---|
| **DEBE** | Requisito obligatorio. |
| **NO DEBE** | Comportamiento prohibido. |
| **DEBERÍA** | Recomendación preferente que admite excepciones justificadas. |
| **PUEDE** | Alternativa permitida. |

Los verbos en infinitivo y las descripciones de procedimientos se interpretan conforme a estas categorías cuando expresan reglas de obligado cumplimiento. Las excepciones a un **DEBERÍA** **DEBEN** justificarse con evidencia y mediciones cuando corresponda.

## 3. Antecedentes y lecciones aprendidas

### 3.1 Estrategia anterior

CyberSim utilizaba anteriormente:

- Vitest para pruebas rápidas.
- Playwright para pruebas de navegador.
- Chromium en GitHub Actions.
- Escenas tridimensionales durante pruebas automatizadas.
- Pruebas E2E con backend interceptado.
- Pruebas E2E full-stack llamadas incorrectamente integración.

En la investigación realizada sobre el commit `b28827a` se identificaron:

- 50 pruebas E2E convencionales.
- 18 pruebas E2E full-stack.
- 68 pruebas de navegador en total.
- 14 pruebas etiquetadas como `@slow`.
- Timeouts individuales de hasta 300 segundos.
- Dos reintentos adicionales en CI.
- Dependencia del servidor de desarrollo Vite.
- Dependencias innecesarias de la escena 3D.
- Un paso de GitHub Actions con `continue-on-error`.
- Ausencia de un presupuesto temporal global adecuado.

Una prueba con timeout de 300 segundos y dos reintentos adicionales podía consumir potencialmente:

`300 segundos × 3 intentos = 900 segundos`, es decir, hasta **15 minutos**.

Este cálculo representa un límite potencial, no una medición individual del tiempo realmente consumido.

Las pruebas lentas acumulaban aproximadamente:

- **3.150 segundos** de timeouts por una pasada.
- **9.450 segundos** considerando tres intentos.

Estos tiempos tampoco representan el wall-clock real, porque podían existir ejecuciones paralelas.

La lección principal fue que no basta con tener muchas pruebas automatizadas. Es necesario que cada prueba utilice el nivel más pequeño que permita conservar la garantía que se desea comprobar.

### 3.2 Migración a la estrategia sin E2E

Posteriormente se realizó la migración identificada por:

```text
878b894 refactor(testing): replace e2e with component and integration suites
```

La nueva estrategia quedó inicialmente con:

- 480 pruebas unitarias y de dominio.
- 18 pruebas de componentes React.
- 47 pruebas de integración.
- 10 pruebas de infraestructura y seguridad.
- 555 pruebas automatizadas activas.
- 0 pruebas E2E.
- 0 pruebas omitidas en la ejecución reportada.

Las mediciones locales de integración incluyeron:

- 25,840 segundos.
- 25,902 segundos.
- 26,332 segundos.
- 32,346 segundos.

Estas cifras constituyen una **línea base histórica**. **NO** son una obligación de mantener exactamente 555 pruebas ni exactamente 47 pruebas de integración. **NO** representan automáticamente el estado actual del `HEAD`. **NO** constituyen evidencia de rendimiento remoto en GitHub Actions. Antes de publicar cualquier cifra como vigente se **DEBE** comprobar el estado actual del repositorio y ejecutar las mediciones correspondientes; en una tarea exclusivamente documental se **DEBE** declarar que la línea base es histórica. La finalidad de esta sección es explicar los errores que no deben repetirse.

### 3.3 Por qué existe esta normativa

Esta normativa existe para evitar que se repitan decisiones como:

- Probar una regla pequeña montando una escena 3D o la aplicación completa.
- Depender de un navegador real y de un servidor de desarrollo para comprobar lógica de dominio.
- Ocultar inestabilidad con timeouts muy altos y reintentos automáticos.
- Aceptar suites vacías, omitidas o ejecuciones incompletas.
- Clasificar como «integración» una prueba E2E de navegador completo para eludir restricciones.
- Trasladar preparaciones costosas fuera del cronómetro para aparentar cumplimiento del presupuesto.
- Confundir una ejecución local con evidencia remota de CI.

## 4. Política oficial de testing

### 4.1 Nivel máximo permitido

El nivel máximo de testing automatizado permitido en CyberSim es la **integración**.

Se permiten:

1. Análisis estático.
2. Validación de formato.
3. Lint.
4. Comprobación de tipos.
5. Pruebas unitarias.
6. Pruebas de dominio.
7. Pruebas de componentes aislados.
8. Pruebas de contratos.
9. Pruebas de integración.
10. Pruebas de infraestructura.
11. Pruebas automatizadas de seguridad dentro de los niveles permitidos.
12. Validación de compilación.

### 4.2 Prohibiciones

No se permiten:

- Pruebas E2E.
- Playwright para recorridos E2E.
- Cypress para recorridos E2E.
- Selenium para recorridos E2E.
- Puppeteer para recorridos E2E.
- Automatización equivalente de navegador completo.
- Smoke tests E2E.
- E2E nocturnas.
- E2E programadas.
- E2E previas a releases.
- Workflows manuales destinados a ejecutar E2E.
- E2E con backend real.
- E2E con backend simulado.
- E2E ocultas bajo el nombre de integración.
- Montar toda la aplicación en un entorno DOM simulado con el propósito de reproducir una E2E encubierta.
- Renderizado WebGL real dentro del pipeline de testing.

Esta prohibición corresponde a una **decisión arquitectónica del propietario de CyberSim**. **NO DEBE** atribuirse falsamente a una recomendación universal de la literatura científica. Las pruebas E2E pueden proporcionar garantías válidas en otros proyectos; CyberSim ha decidido aceptar determinadas limitaciones a cambio de simplicidad, velocidad y mantenibilidad.

### 4.3 Regla fundamental

> **COMPROBAR CADA COMPORTAMIENTO EN EL NIVEL MÁS PEQUEÑO QUE PERMITA DETECTAR EL DEFECTO RELEVANTE.**

Aplicaciones de la regla:

- Si una función pura permite comprobar una regla, **NO DEBE** montarse un componente React.
- Si un componente aislado permite comprobar una interacción, **NO DEBE** inicializarse todo el frontend.
- Si un controlador permite comprobar una regla de negocio, **NO DEBE** levantarse innecesariamente un servidor completo.
- Si la garantía depende del protocolo HTTP real, **DEBE** utilizarse HTTP real en una integración localizada.
- Si la garantía depende de PostgreSQL, **DEBE** utilizarse PostgreSQL real de testing.
- Nunca se **DEBE** reducir el alcance de una prueba hasta el punto de perder precisamente la garantía buscada.

## 5. Clasificación oficial de pruebas

La clasificación de una prueba se determina por **lo que realmente ejecuta y comprueba**, no únicamente por:

- Nombre del archivo.
- Nombre del directorio.
- Runner utilizado.
- Cantidad de líneas.
- Duración.
- Cantidad de mocks.

Vitest puede ejecutar pruebas unitarias, de componentes y de integración. Una prueba rápida **PUEDE** ser una integración; una prueba lenta **PUEDE** ser una unitaria mal diseñada; una prueba que utiliza PostgreSQL real constituye una integración aunque tarde pocos milisegundos.

### 5.1 Pruebas unitarias

Comprueban una unidad lógica delimitada. Ejemplos:

- Funciones puras.
- Validadores.
- Transformaciones.
- Algoritmos.
- Reglas de negocio.
- Reductores.
- Máquinas de estado.
- Cálculos matemáticos.
- Servicios aislados mediante puertos controlados.

Características que **DEBEN** cumplirse:

- Entorno Node.js por defecto.
- Sin servidor HTTP.
- Sin PostgreSQL.
- Sin navegador.
- Sin WebGL.
- Sin dependencias externas reales.
- Datos pequeños y deterministas.
- Independientes del orden.

### 5.2 Pruebas de dominio

Son pruebas unitarias o integraciones localizadas que comprueban las reglas del dominio. En CyberSim incluyen:

- Reglas de los ejercicios.
- Validadores de soluciones.
- Resultados de comprobaciones.
- Estados de los intentos.
- Reglas de evidencias.
- Reglas de autorización.
- Máquinas de estado.
- Invariantes.

El término **dominio** describe qué se comprueba, no un nivel de testing adicional necesariamente independiente. Una prueba de dominio que utiliza el motor SQLite real de Biblioteca Viva **PUEDE** constituir una integración localizada si la garantía depende de la ejecución SQL. **NO DEBE** clasificarse artificialmente como unitaria solo por encontrarse dentro de `packages/exercises`.

### 5.3 Pruebas de componentes aislados

Comprueban el comportamiento observable de un componente React en un entorno DOM simulado. Herramientas:

- Vitest.
- React Testing Library.
- `happy-dom`.
- `user-event` cuando corresponda.

**PUEDEN** utilizar proveedores mínimos, callbacks y datos controlados. Comprueban:

- Contenido visible.
- Acciones del usuario.
- Formularios.
- Estados.
- Mensajes.
- Interacciones.
- Elementos habilitados y deshabilitados.
- Eventos emitidos.
- Resultados visibles.

**NO DEBEN** iniciar Vite dev server, Chromium o WebGL.

### 5.4 Pruebas de integración

Comprueban la colaboración real entre componentes arquitectónicos. Ejemplos:

- Componente React y store real.
- Store y servicio de persistencia.
- Cliente HTTP y contrato.
- Express y middleware de autenticación.
- Controlador y servicio.
- Servicio y repositorio.
- Repositorio Prisma y PostgreSQL.
- Eventos ECS y consumidores.
- Validadores de ejercicios y procesamiento de evidencias.

Toda prueba que pertenezca realmente a esta categoría **DEBE** formar parte de la suite global de integración. Una integración **NO DEBE** moverse a la suite unitaria para evitar el presupuesto de 180 segundos.

### 5.5 Pruebas de contratos

Comprueban acuerdos entre productores y consumidores. Ejemplos:

- DTO.
- Esquemas.
- Eventos.
- Versiones.
- Payloads.
- Respuestas HTTP.
- Códigos de error.
- Identificadores.
- Formatos de persistencia.

Una prueba de contrato **PUEDE** ejecutarse como unitaria o integración según las dependencias y límites reales. **NO DEBE** ejecutarse dos veces en CI únicamente porque pertenece a ambas categorías conceptuales.

### 5.6 Pruebas de infraestructura

Comprueban herramientas necesarias para operar el proyecto. Ejemplos:

- Scripts de inicialización.
- Configuración de testing.
- Seguridad de bases de datos.
- Supervisores de procesos.
- Timeouts.
- Códigos de salida.
- Limpieza de recursos.
- Políticas de seed.
- Detección de ejecuciones incompletas.

Utiliza Vitest o `node:test` según la infraestructura existente. **NO DEBE** introducirse un framework adicional sin justificación.

## 6. Árbol de decisión para elegir el tipo de prueba

El siguiente diagrama describe el procedimiento de decisión. Cada pregunta **DEBE** responderse en orden; solo se avanza a la siguiente cuando la respuesta es «No».

```mermaid
flowchart TD
    A["Inicio: identificar la garantía concreta que debe comprobarse"] --> Q1{"¿Puede comprobarse ejecutando directamente una función, regla, servicio aislado o máquina de estados?"}
    Q1 -- "Sí" --> U["Crear una prueba unitaria"]
    Q1 -- "No" --> Q2{"¿Depende de cómo un componente React muestra información o responde a una acción?"}
    Q2 -- "Sí" --> C["Crear una prueba de componente aislado"]
    C --> Q2B{"¿Además depende de varios módulos reales?"}
    Q2B -- "Sí" --> FI["Clasificar como integración de frontend"]
    Q2B -- "No" --> C2["Componente aislado"]
    Q2 -- "No" --> Q3{"¿Depende de la compatibilidad entre datos, esquemas, mensajes, eventos o versiones?"}
    Q3 -- "Sí" --> K["Crear una prueba de contrato"]
    K --> K2["Determinar si es unitaria o integración"]
    Q3 -- "No" --> Q4{"¿Depende de la colaboración real entre varios módulos?"}
    Q4 -- "Sí" --> IL["Crear una integración localizada"]
    Q4 -- "No" --> Q5{"¿Depende de routing HTTP, serialización, middleware, JWT o códigos de respuesta?"}
    Q5 -- "Sí" --> IH["Crear una integración HTTP con Express y fetch real sobre una instancia controlada"]
    Q5 -- "No" --> Q6{"¿Depende de SQL, transacciones, restricciones, concurrencia, relaciones o persistencia real?"}
    Q6 -- "Sí" --> PG["Crear una integración PostgreSQL aislada"]
    Q6 -- "No" --> Q7{"¿Depende de un navegador real, WebGL, GPU, layout visual completo o recorrido global de la aplicación?"}
    Q7 -- "Sí" --> RES["Registrar la garantía como limitación de la estrategia; no crear E2E; comprobar las partes lógicas independientes en niveles permitidos; revisión manual fuera de la suite si corresponde"]
    Q7 -- "No" --> REV["Revisar la garantía y volver a formular la pregunta de nivel mínimo"]
```

### Preguntas del árbol (texto normativo)

**PREGUNTA 1:** ¿La garantía puede comprobarse ejecutando directamente una función, regla, servicio aislado o máquina de estados?

- **SI:** Crear una prueba unitaria.
- **NO:** Continuar.

**PREGUNTA 2:** ¿La garantía depende de cómo un componente React muestra información o responde a una acción?

- **SI:** Crear una prueba de componente aislado. Si además depende de varios módulos reales, clasificar como integración de frontend.
- **NO:** Continuar.

**PREGUNTA 3:** ¿La garantía depende de la compatibilidad entre datos, esquemas, mensajes, eventos o versiones?

- **SI:** Crear una prueba de contrato. Determinar si es unitaria o integración.
- **NO:** Continuar.

**PREGUNTA 4:** ¿La garantía depende de la colaboración real entre varios módulos?

- **SI:** Crear una integración localizada.
- **NO:** Continuar.

**PREGUNTA 5:** ¿La garantía depende de routing HTTP, serialización, middleware, JWT o códigos de respuesta?

- **SI:** Crear una integración HTTP utilizando Express y `fetch` real sobre una instancia controlada.
- **NO:** Continuar.

**PREGUNTA 6:** ¿La garantía depende de SQL, transacciones, restricciones, concurrencia, relaciones o persistencia real?

- **SI:** Crear una integración PostgreSQL aislada.
- **NO:** Continuar.

**PREGUNTA 7:** ¿La garantía depende de un navegador real, WebGL, GPU, layout visual completo o recorrido global de la aplicación?

- **SI:** Registrar la garantía como una limitación de la estrategia. No crear E2E. Comprobar las partes lógicas independientes que sí puedan verificarse mediante los niveles permitidos. Si corresponde, efectuar una revisión funcional o visual manual fuera de la suite automatizada. No presentar esa revisión manual como cobertura automatizada.

## 7. Matriz de selección por tipo de funcionalidad

| Funcionalidad | Nivel preferido | Dependencia necesaria |
|---|---|---|
| Regla de negocio | Unitaria | Ninguna externa |
| Cálculo matemático | Unitaria | Node |
| Validación de entrada | Unitaria | Validador real |
| Máquina de estados | Unitaria | Estado controlado |
| Regla de ejercicio | Dominio | Modelo real |
| Transición de fase | Unitaria o integración | Store o máquina real |
| Texto de notificación | Unitaria | Generador real |
| Render de notificación | Componente | `happy-dom` |
| Notificación derivada de store | Integración frontend | Store real |
| Formulario | Componente | React |
| Navegación localizada | Componente o integración | Router controlado |
| Guard de ruta | Componente | Contexto de sesión |
| Autenticación JWT | Integración HTTP | Middleware real |
| Autorización | Integración HTTP | Servicio real |
| Contrato de evidencia | Contrato | Esquema real |
| Controlador HTTP | Integración | Express cuando proceda |
| Consulta Prisma | Integración PostgreSQL | PostgreSQL real |
| Restricción SQL | Integración PostgreSQL | PostgreSQL real |
| Transacción | Integración PostgreSQL | PostgreSQL real |
| Concurrencia de intentos | Integración PostgreSQL | Conexiones controladas |
| Selección lógica de dispositivo | Unitaria o integración | ECS |
| Posición de objetos | Unitaria | Matemática o Three.js sin WebGL |
| Evento de selección | Integración | Emisor y consumidor reales |
| Apertura de escritorio | Componente o integración | Estado/eventos |
| Renderizado real de oficina | Fuera de alcance | WebGL |
| Layout real del navegador | Fuera de alcance | Navegador real |
| Recorrido completo de ejercicio | Fuera de alcance E2E | Aplicación completa |
| Disponibilidad de OpenAI | Fuera de alcance automatizado | Servicio externo |

El «nivel preferido» **NO** significa que se **DEBA** crear automáticamente una prueba de esa categoría. La decisión depende de la garantía concreta y de la cobertura que ya existe. Una matriz **NO** autoriza a duplicar pruebas en todos los niveles.

## 8. Organización de directorios, archivos y convenciones

### 8.1 Estructura de referencia

La estructura establecida durante la migración es la siguiente. Los archivos existentes **NO DEBEN** moverse durante tareas documentales; las modificaciones futuras **DEBEN** respetar la ubicación predecible de cada workspace.

```text
CyberSim/
  apps/
    frontend/
      src/
      tests/
        components/
        integration/
        ...
    backend/
      src/
      tests/
        integration/
          http/
          evidence/
          postgres/
          helpers/
        ...
  packages/
    scenario-contract/
      src/
      tests/
    attempt-ledger/
      src/
      tests/
    exercises/
      src/
      tests/
  infra/
    integration/
      run.mjs
      safety.mjs
      safety.test.mjs
  docs/
    guides/
      estandar-de-testing.md
```

Estado real observado en esta revisión (2026-12-14):

- `apps/frontend/tests/*.test.ts`: pruebas unitarias y de dominio del frontend (ECS, sistemas, stores, notificaciones, catálogo, progreso, etc.).
- `apps/frontend/tests/components/*.component.test.tsx`: pruebas de componentes React aislados. El entorno DOM se activa por archivo con `// @vitest-environment happy-dom`.
- `apps/frontend/tests/integration/case-persistence.integration.test.ts`: integración localizada frontend–backend con cliente de sincronización, controller real y ledger en memoria.
- `apps/backend/tests/*.test.ts`: pruebas unitarias del backend (controladores con dobles, servicios, email, grupos, progreso, etc.).
- `apps/backend/tests/integration/http/attempt.integration.test.ts`: integración HTTP con Express y `fetch` real sobre loopback.
- `apps/backend/tests/integration/evidence/*.integration.test.ts`: integración de evidencias por caso (AndinaPay, Biblioteca Viva, TalentoAndino, AndeanLogix y NubeAndina).
- `apps/backend/tests/integration/postgres/*.pg.test.ts`: integración con PostgreSQL real.
- `apps/backend/tests/integration/helpers/` y `apps/backend/tests/helpers/`: helpers de pruebas; no son código de producción.
- `packages/scenario-contract/tests/*.test.ts`, `packages/attempt-ledger/tests/*.test.ts`, `packages/exercises/tests/*.test.ts`: pruebas unitarias, de dominio y de contratos de los paquetes.
- `infra/seed-policy.test.mjs`, `infra/dev-watch.test.mjs`, `infra/integration/safety.test.mjs`: pruebas de infraestructura y seguridad con `node:test`.
- `tests/concurrencia/*.mjs` y `tests/scripts/*.tests.ps1`: scripts manuales/heredados; no forman parte de los scripts `pnpm test*` raíz y **NO DEBEN** presentarse como suite automatizada de CI.

### 8.2 Convenciones de nombres para archivos nuevos

Convenciones preferentes, respetando la configuración de discovery existente:

| Patrón | Uso |
|---|---|
| `<nombre>.test.ts` | Unitarias y dominio en TypeScript. |
| `<nombre>.component.test.tsx` | Pruebas aisladas de React. |
| `<nombre>.integration.test.ts` | Integraciones en TypeScript. |
| `<nombre>.integration.test.tsx` | Integración de componentes React. |
| `<nombre>.pg.test.ts` | Integraciones que requieren PostgreSQL, respetando la configuración existente de discovery. |
| `<nombre>.test.mjs` | Pruebas `node:test` de infraestructura cuando corresponda. |

**NO DEBE** introducirse un patrón nuevo si contradice la configuración funcional existente. En particular, `vitest.integration.config.ts` del backend descubre `tests/integration/**/*.test.ts` (incluye `.integration.test.ts` y `.pg.test.ts`), mientras que la configuración unitaria del backend excluye `tests/integration/**`. En el frontend, los scripts `test:unit`, `test:components` e `test:integration` separan los directorios `tests/`, `tests/components/` y `tests/integration/`.

### 8.3 Reglas de ubicación y discovery

Los archivos de prueba **DEBEN**:

- Encontrarse en el workspace responsable.
- Tener una ubicación predecible.
- Estar incluidos en el runner correspondiente.
- No depender de rutas absolutas del equipo del desarrollador.
- No ejecutarse accidentalmente en varias suites.
- Poder ejecutarse individualmente.

Las pruebas que cruzan frontend y backend **DEBEN** utilizar un punto de integración claramente identificado. **NO DEBE** introducirse una dependencia de producción del frontend hacia el backend para facilitar testing; las importaciones cruzadas de pruebas deben ser utilidades o fronteras de test explícitas. Los helpers compartidos **DEBEN** mantenerse cerca de su dominio y ser exclusivamente utilidades de pruebas. **NO DEBE** crearse una arquitectura de testing más compleja que el propio comportamiento que se pretende verificar.

## 9. Procedimiento obligatorio para cada modificación

Todo agente **DEBE** aplicar el flujo de fases A–G. El diagrama siguiente resume la secuencia; las listas posteriores son normativas y no un resumen opcional.

```mermaid
flowchart TD
    A["FASE A: Comprender el cambio"] --> B["FASE B: Analizar el impacto"]
    B --> C["FASE C: Diseñar la estrategia"]
    C --> D["FASE D: Implementar"]
    D --> E["FASE E: Validación incremental"]
    E --> F["FASE F: Validación final"]
    F --> G["FASE G: Cierre y registro"]
    E -- "Falla localizada" --> D
    F -- "Falla obligatoria" --> D
    G --> H["Entrega verificable: resultado, pruebas, tiempos, riesgos y pendientes"]
```

### FASE A. Comprender el cambio

1. Leer `AGENTS.md` y las instrucciones pertinentes.
2. Leer `estandar-de-testing.md`.
3. Revisar requisitos y comportamiento esperado.
4. Identificar los archivos afectados.
5. Identificar las fronteras arquitectónicas afectadas.
6. Identificar dependencias.
7. Identificar riesgos.
8. Revisar pruebas existentes.
9. Identificar la línea base antes de modificar código.

**NO DEBE** comenzarse creando pruebas automáticamente sin comprender el comportamiento.

### FASE B. Analizar el impacto

Determinar si el cambio afecta:

- Dominio.
- Estados.
- Validadores.
- Eventos.
- Componentes.
- Contratos.
- API.
- Autenticación.
- Autorización.
- Persistencia.
- ECS.
- Configuración.
- Infraestructura.
- Dependencias.
- Rendimiento.

El análisis **NO DEBE** limitarse a los archivos modificados. **DEBEN** considerarse consumidores y módulos relacionados.

### FASE C. Diseñar la estrategia

Para cada comportamiento afectado:

1. Identificar la garantía esperada.
2. Identificar pruebas que ya la comprueban.
3. Decidir si la cobertura existente sigue siendo válida.
4. Elegir el nivel mínimo suficiente.
5. Identificar casos nuevos necesarios.
6. Determinar dependencias reales y simuladas.
7. Estimar el impacto temporal.
8. Identificar riesgos residuales.

### FASE D. Implementar

1. Crear o modificar las pruebas necesarias.
2. Implementar el cambio de producto.
3. Mantener los contratos existentes cuando corresponda.
4. Utilizar datos deterministas.
5. Asegurar aislamiento.
6. Evitar dependencias innecesarias.
7. Comprobar casos positivos y negativos.
8. Comprobar que las aserciones realmente detectan defectos.

En correcciones de errores, **DEBERÍA** preferirse reproducir primero el defecto mediante una prueba de regresión que falle. Cuando esto no sea viable, **DEBE** justificarse por qué.

### FASE E. Validación incremental

1. Ejecutar la prueba individual.
2. Ejecutar las pruebas del módulo.
3. Ejecutar las pruebas de consumidores afectados.
4. Corregir fallos.
5. Verificar limpieza de recursos.
6. Revisar la clasificación de las pruebas.

**NO DEBE** ejecutarse repetidamente todo el monorepositorio después de cada pequeño cambio cuando basta con una suite localizada.

### FASE F. Validación final

1. Ejecutar lint y formato.
2. Ejecutar typecheck.
3. Ejecutar las pruebas rápidas correspondientes.
4. Ejecutar integración cuando el cambio la afecte.
5. Ejecutar build cuando corresponda.
6. Verificar que no quedan pruebas omitidas inesperadamente.
7. Verificar los tiempos.
8. Documentar los resultados.

Las validaciones obligatorias de CI **NO DEBEN** omitirse porque el agente haya realizado una selección de pruebas durante el desarrollo local.

### FASE G. Cierre

Registrar:

- Qué se modificó.
- Qué comportamientos se comprobaron.
- Qué pruebas existentes se conservaron.
- Qué pruebas se añadieron.
- Qué pruebas se modificaron.
- Qué pruebas se eliminaron y por qué.
- Resultados de ejecución.
- Tiempos.
- Riesgos residuales.
- Comprobaciones pendientes.

**NO DEBE** afirmarse que una tarea está terminada si una validación obligatoria no se ejecutó.

## 10. Plantilla reutilizable de plan de testing

Para cambios relevantes **DEBE** utilizarse esta plantilla, adaptándola al alcance. No es una plantilla para rellenar de forma burocrática en cambios triviales.

```markdown
# Plan de testing

## Cambio

Descripción:

Requisito o comportamiento:

Archivos afectados:

Módulos consumidores:

## Análisis de cobertura

| Comportamiento | Prueba existente | Garantía | Acción necesaria |
|---|---|---|---|

## Diseño

| ID | Comportamiento | Nivel | Entrada | Resultado esperado | Dependencias |
|---|---|---|---|---|---|

## Casos negativos

- Entradas inválidas:
- Estados incompatibles:
- Errores:
- Permisos:
- Límites:
- Regresiones:

## Impacto temporal

Suite afectada:

Tiempo anterior:

Tiempo posterior:

Impacto sobre integración:

## Validación

| Comando | Resultado | Duración | Observaciones |
|---|---|---|---|

## Riesgos residuales

Garantías no comprobadas:

Justificación:
```

Esta plantilla **NO DEBE** convertirse en burocracia excesiva. Para cambios pequeños basta una versión breve en el informe del agente o en el registro de tarea. Para cambios críticos, nuevos ejercicios, persistencia, autenticación o infraestructura **DEBE** completarse con mayor detalle.

## 11. Estructura interna de cada prueba

Se adopta el patrón **Arrange–Act–Assert**:

- **ARRANGE:** preparar el estado y las dependencias necesarias.
- **ACT:** ejecutar el comportamiento que se desea comprobar.
- **ASSERT:** comprobar el resultado observable.

Ejemplo ilustrativo:

```typescript
import { describe, expect, it } from 'vitest'

function canAdvance(hasEvidence: boolean, isValid: boolean) {
  return hasEvidence && isValid
}

describe('canAdvance', () => {
  it('impide avanzar cuando la evidencia no es válida', () => {
    // Arrange
    const hasEvidence = true
    const isValid = false

    // Act
    const result = canAdvance(hasEvidence, isValid)

    // Assert
    expect(result).toBe(false)
  })
})
```

Las funciones anteriores son **ilustrativas**. En una prueba real, el comportamiento bajo prueba **DEBE** importarse desde el código de producción correspondiente. **NO DEBE** copiarse la implementación de producción dentro del test para comprobar esa copia.

Para pruebas de comportamiento **PUEDE** utilizarse también **Given–When–Then**. Ambas estructuras representan ideas equivalentes. **NO DEBEN** imponerse comentarios AAA en todas las pruebas triviales si la separación ya es evidente.

Reglas:

- Una prueba **DEBE** tener un propósito coherente.
- **PUEDE** tener varias aserciones relacionadas.
- **NO DEBE** imponerse una única aserción por prueba.
- **DEBE** evitarse comprobar múltiples comportamientos independientes en un mismo caso.
- El nombre **DEBE** describir el comportamiento esperado.
- Las precondiciones **DEBEN** ser identificables.
- La acción principal **DEBE** distinguirse de la preparación.
- Las aserciones **DEBEN** ser específicas.
- **DEBE** evitarse preparar estados enormes para comprobaciones pequeñas.
- **DEBE** evitarse lógica compleja dentro de las propias pruebas.
- **NO DEBEN** introducirse condicionales que permitan no ejecutar ninguna aserción.
- **NO DEBEN** capturarse excepciones y descartarse silenciosamente.

## 12. Convenciones de nombres

Los nombres **DEBEN** expresar comportamiento.

Preferir:

- «rechaza una evidencia perteneciente a otro estudiante».
- «conserva el diagnóstico cuando falla la persistencia».
- «impide avanzar si falta una comprobación obligatoria».
- «muestra la notificación cuando aparece el problema».
- «no modifica el estado ante una revisión inválida».

Evitar:

- «test 1».
- «funciona».
- «test del componente».
- «comprobación general».
- «prueba del backend».
- «debería funcionar correctamente».

La descripción **DEBE** permitir comprender por qué existe la prueba cuando aparece un fallo en CI. **DEBE** mantenerse el idioma y estilo predominante del módulo; **NO DEBEN** mezclarse idiomas sin necesidad. **NO DEBEN** renombrarse todas las pruebas existentes únicamente para imponer una nueva convención estética.

## 13. Diseño sistemático de casos

**NO DEBEN** crearse únicamente casos exitosos. Deben evaluarse las siguientes familias según el comportamiento. No todas las familias aplican a todas las funciones; los casos **DEBEN** seleccionarse mediante análisis de riesgo y **NO DEBEN** generarse combinaciones masivas sin valor adicional.

### A. Camino esperado

- Entrada válida.
- Estado válido.
- Resultado correcto.
- Efectos secundarios esperados.

### B. Entradas inválidas

- Datos ausentes.
- Datos incorrectos.
- Tipos incorrectos.
- Identificadores inexistentes.
- Versiones incompatibles.
- Campos prohibidos.

### C. Valores límite

- Mínimo permitido.
- Máximo permitido.
- Inmediatamente inferior.
- Inmediatamente superior.
- Colecciones vacías.
- Colecciones con un elemento.
- Colecciones con varios elementos.

### D. Estados

- Estado inicial.
- Transición válida.
- Transición prohibida.
- Estado terminal.
- Operación repetida.
- Restauración.

### E. Seguridad

- Sin autenticación.
- Token inválido.
- Token expirado.
- Rol incorrecto.
- Recurso ajeno.
- Operación no autorizada.

### F. Persistencia

- Creación.
- Lectura.
- Actualización.
- Eliminación cuando corresponda.
- Restricciones.
- Conflictos.
- Fallo de escritura.
- Transacción.
- Rollback.

### G. Concurrencia

- Operaciones simultáneas.
- Duplicados.
- Actualizaciones incompatibles.
- Idempotencia.
- Pérdida de actualización.

### H. Regresión

- Reproducir un error previamente identificado.
- Comprobar que el resultado defectuoso ya no ocurre.

### I. Fallos de dependencias

- Respuesta inválida.
- Timeout.
- Error de comunicación.
- Dependencia indisponible.
- Resultado incompleto.

## 14. Técnicas de diseño de pruebas

### 14.1 Particiones de equivalencia

Dividir entradas en grupos que deberían producir comportamientos equivalentes. Seleccionar representantes útiles de cada grupo. **NO DEBEN** probarse miles de valores que ejercen exactamente la misma regla.

### 14.2 Análisis de valores límite

Comprobar valores próximos a los límites donde cambia el comportamiento. Ejemplo conceptual: si se permiten entre 1 y 4 elementos:

- 0: inválido.
- 1: válido.
- 4: válido.
- 5: inválido.

**PUEDEN** añadirse valores interiores cuando aporten información.

### 14.3 Tablas de decisión

**DEBEN** utilizarse cuando varias condiciones determinan un resultado. Son especialmente útiles para:

- Roles.
- Permisos.
- Estados de intentos.
- Reglas de ejercicios.
- Validación de evidencias.

### 14.4 Transiciones de estado

Comprobar:

- Estado inicial + evento = estado esperado.

También **DEBE** verificarse que los eventos inválidos no modifican el estado.

### 14.5 Invariantes

**DEBEN** comprobarse propiedades que deben conservarse siempre. Ejemplos:

- Una evidencia no cambia de propietario.
- Un intento finalizado no se modifica sin una operación permitida por su contrato.
- Una revisión inválida no altera el estado confirmado.
- Una operación rechazada no produce efectos secundarios prohibidos.

### 14.6 Pruebas parametrizadas

**DEBEN** utilizarse `it.each` o `test.each` cuando los casos compartan exactamente el mismo procedimiento. Ejemplo ilustrativo:

```typescript
import { expect, it } from 'vitest'

it.each([
  { value: 0, expected: false },
  { value: 1, expected: true },
  { value: 4, expected: true },
  { value: 5, expected: false },
])('valida el límite $value', ({ value, expected }) => {
  const result = value >= 1 && value <= 4

  expect(result).toBe(expected)
})
```

En el código real **DEBE** llamarse al validador de producción en lugar de implementar la condición dentro de la prueba. **NO DEBE** utilizarse parametrización si hace que diferentes comportamientos resulten difíciles de entender.

### 14.7 Pruebas basadas en propiedades

**PUEDEN** considerarse cuando existen invariantes complejos, como transformaciones, serialización o máquinas de estado. **NO DEBE** introducirse una biblioteca nueva automáticamente. Si se utilizan datos aleatorios, **DEBE** existir:

- Semilla reproducible.
- Límite de casos.
- Límite temporal.
- Registro de contraejemplos.
- Reproducción determinista de los fallos.

### 14.8 Comprobación de capacidad de detección

Cuando exista duda sobre la utilidad de una prueba, **DEBE** realizarse una alteración controlada de la lógica en un entorno seguro y comprobar que la prueba falla. Ejemplos:

- Invertir una condición.
- Cambiar un código de respuesta.
- Omitir una validación.
- Simular una respuesta incorrecta.
- Eliminar un evento esperado.

El código **DEBE** restaurarse inmediatamente. **NO DEBEN** dejarse mutaciones artificiales dentro del repositorio. **NO DEBE** añadirse un framework de mutation testing obligatorio al pipeline sin medir su coste y obtener aprobación.

## 15. Reglas de aserciones

Una buena prueba **DEBE** fallar cuando el comportamiento relevante es incorrecto.

**DEBEN** evitarse aserciones débiles como:

- `expect(result).toBeDefined()`.
- `expect(result).toBeTruthy()`.
- `expect(response).not.toBeNull()`.

cuando la garantía requiere comprobar contenido, estado, identidad, permisos o efectos secundarios. Estas aserciones **PUEDEN** utilizarse cuando la existencia del valor es precisamente la garantía comprobada.

Se **DEBEN** preferir aserciones explícitas. Ejemplo conceptual:

Incorrecto:

```typescript
expect(response).toBeDefined()
```

Correcto:

```typescript
expect(response.status).toBe(403)
```

Además, si la operación debía ser rechazada sin efectos secundarios, **DEBE** comprobarse que el estado persistido no cambió. **NO DEBE** comprobarse solamente un código HTTP si el contrato también exige un resultado o efecto de negocio. **NO DEBE** comprobarse exclusivamente llamadas internas a mocks si el comportamiento real puede observarse mediante su resultado. **NO DEBEN** utilizarse snapshots gigantes como sustituto de aserciones. **NO DEBEN** actualizarse snapshots automáticamente para hacer pasar las pruebas sin revisar las diferencias. **NO DEBE** afirmarse que una función está correctamente probada porque el archivo alcanza determinada cobertura.

## 16. Mocks, stubs, fakes, spies y fixtures

Diferencias:

| Concepto | Definición |
|---|---|
| **MOCK** | Dependencia controlada que permite verificar interacciones esperadas. |
| **STUB** | Dependencia que proporciona respuestas predeterminadas. |
| **FAKE** | Implementación simplificada pero funcional, por ejemplo, un repositorio en memoria. |
| **SPY** | Mecanismo para observar llamadas o argumentos. |
| **FIXTURE** | Datos o configuraciones preparados para una prueba. |

Reglas:

- Simular únicamente dependencias ajenas a la garantía.
- Preferir dependencias reales cuando sean pequeñas, deterministas y económicas.
- No simular el módulo que se pretende comprobar.
- No simular toda la aplicación para probar una función.
- No duplicar innecesariamente lógica de producción en fakes.
- Los datos simulados **DEBEN** respetar contratos reales.
- Utilizar tipos, esquemas y constructores compartidos cuando corresponda.
- No devolver éxito automáticamente para todas las entradas.
- Restaurar mocks después de cada prueba cuando corresponda.
- Evitar mocks globales que afecten otros archivos.
- Verificar rutas de error.
- No utilizar datos sensibles.
- No almacenar credenciales reales en fixtures.

Ejemplos:

- Para comprobar un servicio que valida una evidencia, **PUEDE** utilizarse un repositorio en memoria, pero la prueba **DEBE** ejecutar el validador real.
- Para comprobar que Prisma aplica correctamente una restricción de unicidad de PostgreSQL, **NO** sirve simular Prisma con `vi.fn`; **DEBE** utilizarse PostgreSQL real.
- Para comprobar el tratamiento de una respuesta de OpenAI, **PUEDE** utilizarse una respuesta controlada del adaptador; **NO DEBE** simularse la función que procesa esa respuesta si esa es precisamente la lógica evaluada.

## 17. Aislamiento y reproducibilidad

Cada prueba **DEBE** poder ejecutarse:

- Individualmente.
- Dentro de su archivo.
- Junto a su suite.
- Después de otras pruebas.
- En un entorno limpio.
- En GitHub Actions.

El resultado **NO DEBE** depender del orden de ejecución.

**DEBE** evitarse compartir:

- Estado mutable.
- Stores globales sin reinicio.
- Objetos modificables.
- Registros de actividad.
- Sesiones.
- Usuarios.
- Archivos temporales.
- Puertos fijos.
- Identificadores reutilizados sin aislamiento.
- Conexiones abiertas.
- Variables de entorno alteradas permanentemente.

**DEBEN** utilizarse factories pequeñas que generen nuevos datos cuando cada caso necesite su propio estado. **NO DEBE** utilizarse una fixture global mutable para todos los casos.

La reutilización de infraestructura costosa **PUEDE** permitirse si los datos y estados de los casos permanecen aislados. Ejemplo: es válido reutilizar una instancia PostgreSQL por suite; no es válido permitir que una prueba dependa de los registros insertados por otra prueba.

**DEBE** utilizarse `beforeEach` cuando la preparación deba repetirse; `beforeAll` para infraestructura compartida cuando pueda mantenerse aislamiento; `afterEach` y `afterAll` para liberar recursos. **NO DEBE** desactivarse el aislamiento de Vitest globalmente para mejorar artificialmente el rendimiento. Cualquier excepción **DEBE** estar respaldada por mediciones y ausencia demostrable de estado compartido problemático.

## 18. Control del tiempo y operaciones asíncronas

Las pruebas **DEBEN** controlar el tiempo cuando sea relevante. Ejemplos:

- Expiración JWT.
- Reintentos.
- Temporizadores.
- Debounce.
- Sesiones.
- Animaciones lógicas.
- Fechas de entrega.
- Estados temporales.
- Retrasos simulados.

**PUEDEN** utilizarse:

- Relojes inyectables.
- Fechas explícitas.
- Fake timers de Vitest.
- Promesas controladas.
- Eventos.
- Condiciones observables.

**NO DEBE** esperarse realmente varios segundos cuando solo se necesita comprobar una transición temporal.

Ejemplo ilustrativo:

```typescript
import { expect, it, vi } from 'vitest'

it('ejecuta una acción tras el tiempo configurado', async () => {
  vi.useFakeTimers()

  try {
    const action = vi.fn()

    setTimeout(action, 30_000)

    expect(action).not.toHaveBeenCalled()

    await vi.advanceTimersByTimeAsync(30_000)

    expect(action).toHaveBeenCalledTimes(1)
  } finally {
    vi.useRealTimers()
  }
})
```

**NO DEBEN** utilizarse fake timers indiscriminadamente en PostgreSQL o HTTP real. **DEBEN** utilizarse cuando la garantía temporal y las dependencias implicadas sean compatibles con ellos.

Está prohibido utilizar esperas arbitrarias como:

```typescript
await new Promise((resolve) => setTimeout(resolve, 5000))
```

para intentar solucionar condiciones de carrera. Si una integración necesita esperar una condición real, **DEBE** utilizarse sincronización explícita o una espera acotada con diagnóstico.

Toda promesa relevante **DEBE** esperarse correctamente. **NO DEBEN** iniciarse tareas asíncronas que continúen ejecutándose después de finalizar la prueba.

## 19. Normativa para pruebas unitarias

Las unitarias **DEBEN** constituir la mayor parte de las pruebas de CyberSim. **NO** existe una proporción obligatoria 70/20/10 o similar; la distribución depende del sistema y sus riesgos.

Las unitarias **DEBEN**:

- Ejecutarse en Node.
- Importar la unidad real.
- Tener dependencias controladas.
- Utilizar datos mínimos.
- Verificar resultados específicos.
- Verificar errores relevantes.
- Ser reproducibles.
- Evitar infraestructura real.
- Evitar importaciones de módulos globales innecesarios.

Si una prueba unitaria necesita cargar todo el frontend, **DEBE** investigarse el acoplamiento antes de aceptar ese coste. Si necesita iniciar Vite, Express o PostgreSQL, **DEBE** revisarse su clasificación.

**NO DEBE** refactorizarse código únicamente porque sea extenso. **PUEDE** extraerse lógica cuando exista una frontera natural y la extracción mejore la capacidad de comprobarla. **NO DEBEN** crearse abstracciones destinadas exclusivamente a satisfacer una prueba mal diseñada.

## 20. Normativa para componentes React

**DEBEN** utilizarse Vitest, React Testing Library y `happy-dom`. **NO DEBE** utilizarse `happy-dom` para todos los tests del frontend: el entorno Node **DEBE** seguir siendo el predeterminado para lógica pura, y las pruebas de componentes **DEBEN** utilizar el entorno DOM únicamente cuando sea necesario.

En el estado actual verificado, el frontend usa Node por defecto y activa `happy-dom` por archivo con `// @vitest-environment happy-dom` en los archivos de `apps/frontend/tests/components/`. Esta configuración **DEBE** respetarse en pruebas nuevas salvo justificación.

Prioriza consultas semánticas en este orden:

1. `getByRole` con nombre accesible.
2. `getByLabelText`.
3. Consultas de texto visible.
4. Otras consultas semánticas apropiadas.
5. `data-testid` como último recurso justificado.

**NO DEBEN** utilizarse selectores CSS internos cuando existe una consulta basada en comportamiento observable. **DEBE** evitarse:

- Clases CSS específicas.
- Índices arbitrarios de nodos.
- Estructuras internas del DOM.
- Estados internos de React.
- Nombres de variables privadas.
- Detalles que pueden cambiar sin alterar la funcionalidad.

**DEBE** utilizarse `user-event` para interacciones representativas cuando corresponda. **DEBEN** esperarse las operaciones asíncronas:

- `getBy` cuando el elemento debe existir inmediatamente.
- `queryBy` cuando se comprueba ausencia.
- `findBy` cuando se espera aparición asíncrona.

`waitFor` **DEBE** utilizarse solo para condiciones asíncronas relevantes y con límites adecuados. **NO DEBEN** introducirse esperas artificiales.

Ejemplo ilustrativo:

```tsx
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'

it('notifica la acción al confirmar el formulario', async () => {
  const onConfirm = vi.fn()
  const user = userEvent.setup()

  render(
    <button onClick={onConfirm}>
      Confirmar
    </button>,
  )

  await user.click(
    screen.getByRole('button', { name: 'Confirmar' }),
  )

  expect(onConfirm).toHaveBeenCalledTimes(1)
})
```

En pruebas reales **DEBE** renderizarse el componente de producción, no una copia simplificada construida exclusivamente para hacer pasar la prueba.

**DEBEN** comprobarse:

- Estado inicial.
- Interacciones.
- Mensajes.
- Estados de carga.
- Estado de error.
- Acciones deshabilitadas.
- Confirmación.
- Cancelación.
- Validación.
- Cambios visibles.

**NO DEBE** afirmarse que `happy-dom` comprueba:

- Layout real.
- Tamaños reales.
- Desbordamientos gráficos.
- Fuentes reales.
- WebGL.
- Rendimiento del navegador.
- Clickabilidad real de elementos superpuestos.

## 21. Normativa para integración de frontend

Las integraciones del frontend **DEBEN** montar únicamente los componentes, stores y proveedores necesarios.

Ejemplos válidos:

- Componente de notificaciones y store real.
- Panel de actividad y registro real de eventos.
- Formulario de diagnóstico y lógica real de selección.
- Portal simulado y estado del ejercicio.
- Componente de anotación y persistencia controlada.

Ejemplos incorrectos:

- Arrancar toda la aplicación.
- Cargar una oficina 3D para probar una notificación.
- Inicializar una cámara para comprobar un formulario.
- Montar todos los ejercicios para comprobar una pestaña.
- Iniciar Vite para comprobar un reducer.
- Abrir un navegador para verificar un callback.

Cuando una interfaz depende del resultado de un módulo externo, **DEBE** simularse la frontera y ejecutarse la lógica propia. Cuando la colaboración entre módulos es precisamente la garantía, ambos módulos **DEBEN** ser reales. Todas las integraciones de frontend **DEBEN** pertenecer al presupuesto global de 180 segundos.

## 22. Normativa para integración HTTP

**DEBEN** utilizarse Express real y `fetch` nativo cuando la garantía dependa del protocolo HTTP. **NO DEBE** instalarse Supertest automáticamente si las herramientas existentes resuelven adecuadamente la necesidad.

La integración **DEBE** comprobar la frontera relevante. **PUEDE** iniciar una aplicación Express controlada sin iniciar todo CyberSim. La composición **DEBE** reutilizar componentes y middleware reales cuando estos sean la garantía evaluada. **NO DEBEN** copiarse manualmente las rutas de producción de manera que las pruebas puedan divergir del producto.

**DEBEN** utilizarse puertos dinámicos cuando corresponda:

```typescript
server.listen(0)
```

El servidor **DEBE** cerrarse al finalizar. **DEBEN** comprobarse, según el contrato:

- Método HTTP.
- Ruta.
- Serialización.
- Deserialización.
- Cabeceras.
- Validación.
- Código de estado.
- Respuesta.
- Efectos secundarios.
- Autorización.
- Tratamiento de errores.

**NO DEBE** simularse la autenticación si se pretende comprobar la autenticación real. Las identidades artificiales **PUEDEN** ser válidas en pruebas cuya garantía no depende de autenticación, pero **DEBEN** estar claramente identificadas. **NO DEBE** crearse un bypass de producción para facilitar testing.

## 23. Normativa para autenticación y autorización

Las pruebas **DEBEN** diferenciar:

- **AUTENTICACIÓN:** determinar quién realiza una solicitud.
- **AUTORIZACIÓN:** determinar qué puede hacer esa identidad.

Un token válido no implica acceso a cualquier recurso.

**DEBEN** comprobarse, cuando corresponda:

- Usuario válido.
- Usuario inexistente.
- Contraseña incorrecta.
- JWT válido.
- JWT inválido.
- JWT expirado.
- Ausencia de JWT.
- Rol insuficiente.
- Recurso perteneciente a otro estudiante.
- Acceso docente permitido.
- Acceso docente no permitido.
- Modificación no autorizada.
- Lectura no autorizada.
- Operaciones fuera de estado permitido.

**DEBEN** utilizarse middleware y reglas reales cuando estas sean las garantías comprobadas. **NO** se considera suficiente un guard del frontend. La autorización **DEBE** comprobarse en el backend.

Ante una operación rechazada, **DEBE** comprobarse, cuando sea relevante, que no se modificó el estado ni se revelaron datos protegidos. La autorización **DEBE** aplicarse de manera consistente a cada solicitud. **NO DEBEN** almacenarse contraseñas reales, JWT reales o secretos de producción dentro de los tests.

## 24. Normativa para PostgreSQL

Cuando se comprueben garantías de persistencia SQL, **DEBE** utilizarse PostgreSQL real.

- **NO DEBE** sustituirse por SQLite.
- **NO DEBEN** utilizarse mocks de Prisma para afirmar que se probaron restricciones o transacciones de PostgreSQL.
- SQLite **PUEDE** utilizarse cuando forma parte del dominio real de una funcionalidad, como Biblioteca Viva.

**DEBE** utilizarse la infraestructura existente:

- `infra/integration/run.mjs`.
- `infra/integration/safety.mjs`.

Las rutas y nombres actuales **DEBEN** inspeccionarse antes de documentarlos como vigentes. **NO DEBE** crearse otro orquestador de integración si el existente cumple su función.

- En desarrollo local **DEBE** utilizarse PostgreSQL desechable.
- En GitHub Actions **DEBE** utilizarse el servicio PostgreSQL efímero configurado para testing.
- **DEBE** mantenerse compatibilidad con la versión de PostgreSQL del proyecto. En el estado actual verificado se usa `postgres:16-alpine`; **NO DEBE** cambiarse la versión arbitrariamente.
- **DEBEN** ejecutarse migraciones reales.
- **NO DEBE** utilizarse `db push` como sustituto de la validación de migraciones si lo que se pretende comprobar son precisamente las migraciones versionadas.
- **PUEDE** prepararse una vez la infraestructura por suite cuando resulte seguro.
- **DEBEN** utilizarse fixtures mínimos.

**DEBEN** comprobarse, según apliquen:

- Restricciones de unicidad.
- Relaciones.
- Integridad referencial.
- Consultas.
- Tipos.
- Transacciones.
- Rollback.
- Idempotencia.
- Concurrencia.
- Compare-and-swap.
- Persistencia de estados.
- Persistencia de intentos.
- Persistencia de evidencias.
- Persistencia de anotaciones.
- Persistencia de sesiones.
- Errores relevantes.

**NO DEBEN** repetirse todas estas comprobaciones para cada módulo si no aplican. **DEBE** elegirse una estrategia de aislamiento:

- Transacciones.
- Esquemas.
- Bases independientes.
- Limpieza controlada.
- Ejecución serial.

**NO DEBE** asumirse que una transacción de prueba protege operaciones ejecutadas desde conexiones distintas. Si se utilizan workers paralelos, **DEBE** garantizarse aislamiento entre ellos. **NO DEBE** maximizarse el paralelismo cuando ello aumenta conflictos, conexiones o coste de inicialización.

## 25. Seguridad de bases de datos de testing

Es obligatorio utilizar una base aislada. Antes de ejecutar operaciones destructivas:

- Verificar configuración explícita de testing.
- Verificar identidad de la base.
- Verificar destino esperado.
- Verificar credenciales exclusivas de testing.
- Verificar que la infraestructura es desechable.
- Aplicar las comprobaciones de seguridad existentes.

**NO DEBE** confiarse exclusivamente en:

- `NODE_ENV=test`.
- Una palabra «test» en el nombre.
- Una dirección loopback.

Una dirección local podría redirigir hacia otro entorno. Las comprobaciones **DEBEN** combinarse con procedencia de configuración e infraestructura controlada.

**NO DEBEN** utilizarse como fallback:

- `DATABASE_URL` de producción.
- `DIRECT_URL` de producción.
- Variables procedentes accidentalmente de `.env`.

**NO DEBEN** ejecutarse migraciones, `truncate`, `drop` o seeds si existe duda sobre la identidad del destino. La ausencia de una base de testing válida **DEBE** producir un fallo explícito. **NO DEBEN** convertirse las pruebas PostgreSQL en `skipped` para obtener un resultado exitoso.

**NO DEBEN** utilizarse datos personales reales. **NO DEBEN** publicarse URLs que incluyan credenciales. **NO DEBEN** incluirse secretos en reportes. **DEBE** asegurarse la limpieza de datos y recursos al finalizar.

Estado actual verificado de la protección (2026-12-14): `infra/integration/safety.mjs` acepta únicamente URLs `postgresql:` explícitas en `127.0.0.1`/`localhost`, con puerto `>= 1024` y base con prefijo `cybersim_test_*`. El runner no usa `DATABASE_URL` ni `DIRECT_URL` ambientales como fallback para elegir la base: si no existe `CYBERSIM_TEST_DATABASE_URL`, crea un contenedor Docker desechable con nombre, base, contraseña y puerto aleatorios; además ejecuta los procesos con `DOTENV_CONFIG_PATH` apuntando a un archivo vacío, secretos aleatorios de ejecución y variables de proveedores externos vaciadas. El guard de URL es una comprobación necesaria de forma y destino, pero no demuestra por sí solo que un loopback no esté redirigido a otro entorno; por eso **DEBE** mantenerse la combinación con configuración explícita y una infraestructura controlada o desechable.

## 26. Normativa para contratos

CyberSim utiliza contratos compartidos entre:

- Frontend.
- Backend.
- ECS.
- Attempt Ledger.
- Scenario Contract.
- Exercises.
- Persistencia.
- Registro de actividad.

Las pruebas **DEBEN** verificar compatibilidad real. Ejemplos:

- Una evidencia producida por frontend es aceptada por el validador del backend.
- Una versión incompatible es rechazada.
- Un evento contiene los campos requeridos.
- Un identificador conserva su significado.
- Una respuesta HTTP cumple su contrato.
- Un snapshot válido puede reconstruirse.
- Una revisión inválida no altera el estado.
- Los datos persistidos respetan su formato.

**NO DEBEN** mantenerse fixtures manuales desvinculados de los contratos reales cuando pueda utilizarse una factory o esquema compartido. **DEBE** comprobarse compatibilidad hacia atrás cuando el contrato lo requiera.

**NO DEBEN** modificarse simultáneamente productor, consumidor y prueba para ocultar una ruptura no autorizada. **NO DEBE** confundirse coincidencia de tipos TypeScript con validación de datos en tiempo de ejecución: TypeScript no garantiza por sí solo que un JSON recibido desde una dependencia cumpla el contrato.

## 27. Normativa para servicios externos

Las pruebas obligatorias **NO DEBEN** depender de:

- OpenAI real.
- SMTP real.
- n8n remoto.
- Qdrant remoto.
- Piper remoto.
- Google Drive.
- APIs externas equivalentes.

**PUEDEN** utilizarse:

- Adaptadores controlados.
- Fakes.
- Stubs.
- Fixtures sanitizados.
- Servidores locales mínimos cuando corresponda.

**DEBEN** comprobarse, según apliquen:

- Solicitud generada.
- Payload.
- Cabeceras relevantes.
- Procesamiento de respuesta.
- Respuestas inválidas.
- Errores.
- Timeout.
- Indisponibilidad.
- Reintentos propios del producto cuando existan.
- Consecuencias sobre el estado.

Los reintentos del producto **PUEDEN** comprobarse mediante tiempo controlado. **NO DEBEN** confundirse con reintentos automáticos del runner para ocultar pruebas inestables. **NO DEBE** simularse la lógica que procesa los resultados externos. **NO DEBE** afirmarse que estas pruebas verifican disponibilidad, latencia o calidad real de un proveedor externo.

## 28. Normativa para ECS y escena tridimensional

**NO DEBE** inicializarse un contexto WebGL en las pruebas.

**NO DEBE** cargarse la oficina completa para comprobar una funcionalidad que pertenece al escritorio DOM. **NO DEBEN** inicializarse cámara, animaciones o modelos GLTF para comprobar:

- Notificaciones.
- Formularios.
- Anotaciones.
- Portales.
- Validaciones.
- Persistencia.
- Estados de ejercicios.
- Reglas de negocio.

Debe separarse conceptualmente:

- **A. Lógica de entidades.**
- **B. Lógica matemática.**
- **C. Eventos.**
- **D. Estado.**
- **E. Interacción.**
- **F. Renderizado.**

Las categorías A–E **PUEDEN** comprobarse mediante pruebas unitarias o integraciones cuando no dependan del renderizado real. Ejemplos:

- Identificador de dispositivo válido.
- Relación entre dispositivo y escenario.
- Posición matemática.
- Transformación.
- Cálculo de distancia.
- Selección lógica.
- Emisión de evento.
- Recepción de evento.
- Apertura de escritorio.
- Asociación con aplicación simulada.
- Transición lógica de cámara.
- Referencias de anotaciones.

**PUEDEN** utilizarse clases matemáticas y geométricas reales de Three.js en Node cuando no requieran WebGL. **NO DEBE** simularse el motor gráfico completo para afirmar que se comprobó el renderizado. **NO DEBE** introducirse una oficina o escena alternativa que modifique el comportamiento real del producto.

Las siguientes garantías quedan fuera del testing automatizado adoptado:

- Renderizado WebGL real.
- Carga y apariencia final de modelos.
- Shaders.
- Pérdida de contexto gráfico.
- Comportamiento real de GPU.
- Raycasting integrado con eventos reales de navegador.
- Clickabilidad gráfica completa.
- Layout visual final.
- Apariencia de animaciones.
- Rendimiento gráfico real.

Cuando una modificación sea exclusivamente visual, **DEBE** documentarse que la garantía visual requiere revisión manual si corresponde. **NO DEBEN** inventarse pruebas unitarias que aparenten verificar una propiedad que depende del renderizado real.

## 29. Normativa específica para ejercicios

Cada ejercicio **DEBE** comprobarse en niveles separados:

**CAPA 1: DOMINIO**

- Reglas.
- Restricciones.
- Invariantes.
- Estados.
- Acciones permitidas.
- Acciones rechazadas.
- Verificadores.
- Resultados esperados.

**CAPA 2: ESTADO DEL EJERCICIO**

- Inicialización.
- Transiciones.
- Restauración.
- Revisiones.
- Persistencia local.
- Errores.
- Reanudación.
- Condiciones de finalización.

**CAPA 3: COMPONENTES**

- Información presentada.
- Acciones disponibles.
- Formularios.
- Estados visibles.
- Notificaciones.
- Anotaciones.
- Navegación localizada.
- Respuestas a eventos.

**CAPA 4: CONTRATOS**

- Evidencias.
- Snapshots.
- Versiones.
- Recibos.
- Identificadores.
- Eventos.
- Payloads.

**CAPA 5: INTEGRACIÓN BACKEND**

- Validación real de evidencias.
- Reconstrucción de estados.
- Autorización.
- Reglas de intento.
- Procesamiento de entregas.
- Persistencia cuando corresponda.

**NO DEBE** crearse automáticamente una prueba por cada punto. **DEBEN** comprobarse los comportamientos relevantes para el ejercicio concreto. **NO DEBE** recorrerse el ejercicio completo mediante navegador. **NO DEBE** montarse la oficina para acceder a una aplicación simulada cuyo comportamiento puede comprobarse aisladamente.

Para un ejercicio nuevo, **DEBE** revisarse si las funcionalidades comunes ya están cubiertas por infraestructura compartida. **NO DEBEN** duplicarse todas las pruebas de autenticación, anotaciones, notificaciones o persistencia para cada ejercicio cuando utilizan el mismo componente y contrato. **DEBEN** crearse pruebas específicas si el ejercicio añade reglas, configuraciones o comportamientos particulares.

## 30. Matriz de ejemplos específicos de CyberSim

Los siguientes ejemplos muestran errores que **DEBEN** evitarse y su alternativa correcta.

### 30.1 AndinaPay

**Incorrecto:** cargar la oficina 3D, abrir el ordenador, navegar al editor, abrir variables de entorno, modificar el token y recorrer todo el ejercicio para comprobar una regla de rotación.

**Correcto:**

- Unitaria de la regla de rotación.
- Unitaria del estado resultante.
- Componente aislado del formulario correspondiente.
- Integración de persistencia o evidencia cuando esa sea la frontera comprobada.

### 30.2 Biblioteca Viva

**Incorrecto:** abrir la oficina completa para comprobar que una consulta SQL simulada devuelve el resultado esperado.

**Correcto:**

- Ejecutar la lógica SQL real del ejercicio.
- Comprobar el resultado.
- Verificar entradas inválidas.
- Probar el componente de resultados aisladamente.

### 30.3 TalentoAndino

**Incorrecto:** cargar cuatro veces la oficina para probar cuatro pestañas del portal.

**Correcto:**

- Montar el portal de forma localizada.
- Comprobar navegación entre pestañas.
- Comprobar la decisión de recepción y las garantías de documentos mediante dominio.
- Comprobar persistencia y evidencia en integración.

### 30.4 AndeanLogix

**Incorrecto:** simular todas las respuestas de autorización y afirmar que se comprobó la matriz de roles.

**Correcto:**

- Probar la matriz real de autorización.
- Comprobar efectos permitidos y prohibidos.
- Integrar la validación de evidencias con backend.

### 30.5 NubeAndina

**Incorrecto:** crear una respuesta de sesión válida mediante un mock del mismo módulo cuya recuperación se pretende comprobar.

**Correcto:**

- Ejecutar el mecanismo real de recuperación.
- Proporcionar una sesión controlada.
- Verificar integridad, expiración y estados inválidos.
- Comprobar publicación y persistencia cuando corresponda.

### 30.6 Notificaciones

**Incorrecto:** cargar todo el ejercicio para comprobar el texto de una notificación naranja.

**Correcto:**

- Unitaria de las condiciones y texto.
- Componente de notificación.
- Integración con el store si depende de varios módulos.

### 30.7 Anotaciones

**Incorrecto:** utilizar WebGL y selección gráfica completa para comprobar que una nota se guarda.

**Correcto:**

- Componente del panel.
- Prueba de generación del recurso anotable.
- Integración del registro y persistencia.
- Prueba lógica del evento de selección.

**Debe documentarse como residual** la interacción gráfica real.

## 31. Presupuesto temporal oficial

El tiempo **DEBE** considerarse un atributo de calidad. No basta con que todas las pruebas pasen; **DEBEN** hacerlo dentro de tiempos razonables.

- **Límite global obligatorio de integración:** **180 segundos de tiempo real**.
- **Objetivo operativo preferente:** **60 segundos o menos** cuando sea viable.
- **Objetivo general de funcionamiento habitual:** **menos de 120 segundos**.

**NO** existe obligación de consumir todo el presupuesto. Si la integración puede ejecutarse en 26 segundos, **NO DEBE** permitirse que crezca hasta 179 segundos sin analizar las regresiones.

Zonas internas:

| Zona | Intervalo | Significado |
|---|---|---|
| **VERDE** | 0 a 120 segundos inclusive | Dentro del objetivo habitual. |
| **AMARILLO** | Más de 120 y hasta 150 segundos | Requiere revisión. |
| **NARANJA** | Más de 150 y menos de 180 segundos | Alerta de regresión; investigar antes de aceptar. |
| **ROJO** | 180 segundos alcanzados o superados, o ejecución incompleta por agotamiento del presupuesto | Incumplimiento del límite. |

Los intervalos anteriores constituyen una **política interna de CyberSim**, no valores universales de la industria. El supervisor existente **DEBE** impedir que la suite continúe indefinidamente. **NO DEBE** aumentarse el presupuesto de 180 segundos sin autorización expresa del propietario.

**NO DEBEN** utilizarse presupuestos independientes de 180 segundos para cada aplicación: no se permite `180 segundos frontend + 180 segundos backend + 180 segundos PostgreSQL`, porque incumpliría el objetivo global.

Estado actual verificado de la implementación: `infra/integration/run.mjs` fija `HARD_BUDGET_MS = 180_000` y `TARGET_MS = 120_000`; `INTEGRATION_BUDGET_MS` solo puede reducir el presupuesto, nunca superar el máximo. El resultado de `summary.json` registra `budgetMs`, `targetMs`, `withinTarget` y `totalMs`. Esta implementación **NO DEBE** cambiarse como parte de una tarea documental; se documenta aquí como estado verificado.

## 32. Qué incluye el presupuesto de integración y tipos de tiempo

### 32.1 Dentro del presupuesto global

El tiempo global de integración **DEBE** incluir:

- Preparación interna de la suite.
- Inicialización del runner.
- Preparación de fixtures.
- Migraciones necesarias.
- Seed de testing.
- Inicialización de servidores HTTP.
- Apertura de conexiones.
- Pruebas backend.
- Pruebas frontend.
- Pruebas de contratos de integración.
- Pruebas PostgreSQL.
- Validación de resultados.
- Limpieza.
- Reportes internos.

### 32.2 Medido por separado

Se mide por separado:

- Checkout.
- Setup de Node.
- Setup de pnpm.
- Instalación general de dependencias.
- Aprovisionamiento inicial de PostgreSQL.
- Generación general de cliente Prisma cuando pertenezca al setup común.
- Subida de artefactos.

**NO DEBE** trasladarse preparaciones internas costosas fuera del cronómetro únicamente para cumplir el límite.

Estado actual verificado: en `infra/integration/run.mjs` el aprovisionamiento de PostgreSQL (`provisionDatabase()`) se ejecuta antes de iniciar `budgetStart` y se informa como `provisionMs` (el runner informa que cuando la base es externa, el aprovisionamiento inicial pertenece al servicio/setup de CI). Dentro del presupuesto quedan `prisma generate`, `prisma migrate reset --force`, seed, integración backend, integración frontend, validación de reportes, limpieza y reporte. El cronómetro del runner mide `totalMs` desde después del aprovisionamiento; en el flujo de fallo informa `totalMs` desde el inicio del proceso y `cleanupMs`.

### 32.3 Diferencia entre tiempos

**DEBEN** distinguirse:

- **TIEMPO DE INTEGRACIÓN:** presupuesto interno global.
- **TIEMPO DEL JOB:** preparación externa + integración + tareas posteriores.
- **TIEMPO DEL PIPELINE:** tiempo transcurrido hasta que finalicen todas las validaciones obligatorias, considerando paralelismo.
- **TIEMPO DE COLA:** tiempo esperando que GitHub Actions asigne un runner.

**NO DEBEN** sumarse como secuenciales los tiempos de jobs que se ejecutan simultáneamente.

### 32.4 Registro de mediciones

Toda medición relevante **DEBE** registrar, cuando aplique:

- Commit.
- Comando.
- Sistema operativo.
- Versión de Node.
- Versión de pnpm.
- Recursos disponibles.
- Workers.
- Estado de caché.
- Cantidad de pruebas.
- Preparación.
- Ejecución.
- Limpieza.
- Tiempo total.
- Código de salida.

**DEBE** distinguirse siempre el entorno local del entorno de CI; una medición local en Windows **NO DEBE** compararse directamente con Ubuntu CI como si fueran el mismo entorno.

## 33. Timeouts individuales y por suite

Los timeouts constituyen mecanismos de protección, no estrategias de optimización. Una prueba con timeout menor no se vuelve necesariamente más rápida; simplemente falla antes cuando queda bloqueada.

Valores iniciales **recomendados** (orientativos, internos):

| Categoría | Timeout orientativo por caso |
|---|---|
| Unitaria | 5 segundos |
| Componente aislado | 5 segundos |
| Integración localizada | 10 segundos |
| Integración HTTP | 10 segundos |
| Integración PostgreSQL | 15 segundos |
| Caso excepcional justificado | Hasta 30 segundos |

Estos valores son recomendaciones internas iniciales. **NO DEBEN** modificarse las configuraciones actuales durante una tarea documental; **DEBEN** inspeccionarse y documentarse los valores reales vigentes.

Cuando un caso requiera un valor diferente:

1. Medir su comportamiento.
2. Identificar por qué necesita más tiempo.
3. Comprobar que su alcance es correcto.
4. Comprobar si la preparación puede reducirse.
5. Justificar la excepción.
6. Verificar el impacto sobre los 180 segundos.

**NO DEBEN** introducirse timeouts de 60, 90, 180 o 300 segundos por prueba como solución rutinaria. **NO DEBE** aumentarse globalmente el timeout porque una prueba específica falla. Los hooks y operaciones de preparación **DEBEN** tener límites adecuados. Los timeouts de caso, hooks, comandos y job **NO** sustituyen el presupuesto global.

Estado actual verificado (2026-12-14):

- Configuración unitaria del backend: sin `testTimeout`/`hookTimeout` explícitos (valores por defecto de Vitest); excluye `tests/integration/**`.
- Configuración de integración del backend (`apps/backend/vitest.integration.config.ts`): `fileParallelism: false`, `testTimeout: 30_000`, `hookTimeout: 60_000`; descubre `tests/integration/**/*.test.ts`.
- Configuración del frontend (`apps/frontend/vite.config.ts`): sin timeouts explícitos de casos; entorno Node por defecto; los componentes usan `happy-dom` por anotación de archivo.
- Paquetes `packages/*/vitest.config.ts`: sin timeouts explícitos; entorno Node por defecto.
- Runner de integración: cada comando hijo recibe el tiempo restante del presupuesto global con reserva de limpieza de 8 segundos (`CLEANUP_RESERVE_MS`); no define un timeout por caso distinto del de Vitest.
- CI: `validate_quality` tiene `timeout-minutes: 15`; `integration` tiene `timeout-minutes: 10` y su paso de integración `timeout-minutes: 4`.

Estas diferencias respecto a la tabla orientativa se registran en [Observaciones de consistencia con el repositorio](#56-observaciones-de-consistencia-con-el-repositorio) y no se corrigieron en esta tarea documental.

## 34. Reintentos y pruebas inestables

Las pruebas obligatorias **DEBEN** funcionar sin reintentos automáticos utilizados para ocultar fallos. Valor preferido del runner: `retry: 0`.

Una prueba flaky es aquella que presenta resultados diferentes bajo condiciones que deberían ser equivalentes. **NO** se considera estable una prueba únicamente porque pasó en el segundo intento.

Cuando una prueba falle intermitentemente:

1. Registrar el fallo.
2. Conservar el diagnóstico original.
3. Ejecutar el caso individualmente.
4. Revisar estado compartido.
5. Revisar dependencias externas.
6. Revisar operaciones asíncronas.
7. Revisar limpieza de recursos.
8. Revisar orden de ejecución.
9. Revisar concurrencia.
10. Revisar temporizadores.
11. Revisar aleatoriedad.
12. Corregir la causa raíz.

Las repeticiones realizadas durante un diagnóstico **NO DEBEN** confundirse con reintentos automáticos de CI. **NO DEBE** aprobarse un PR porque una prueba fallida pasó posteriormente sin identificar la causa.

**NO DEBEN** utilizarse como soluciones permanentes a la inestabilidad:

- `sleep` arbitrario.
- Timeout mayor sin diagnóstico.
- `retry` mayor.
- `skip` silencioso.
- `continue-on-error`.

Estado actual verificado: no se encontraron configuraciones explícitas de `retry` en las configuraciones de Vitest ni pasos de reintento en el workflow. Vitest usa su valor por defecto `retry: 0`; el runner y el workflow no reintentan comandos.

## 35. Detección de regresiones de rendimiento

Cada cambio que afecte significativamente las pruebas **DEBE** comparar tiempos y registrar los datos indicados en [Registro de mediciones](#324-registro-de-mediciones). Como umbral interno de investigación, **DEBE** revisarse cualquier incremento del tiempo de integración que simultáneamente:

- Supere aproximadamente el **20%** respecto a la mediana de una línea base comparable.
- Añada al menos **5 segundos** de tiempo real.

También **DEBE** investigarse cualquier ejecución que entre en las zonas amarilla o naranja, aunque el incremento porcentual sea pequeño.

Estos umbrales son **alertas de investigación**, no una afirmación de significancia estadística. **NO DEBEN** realizarse optimizaciones prematuras por variaciones de pocos milisegundos.

Para cambios relevantes de rendimiento, **DEBERÍA** obtenerse preferentemente tres ejecuciones comparables. Con tres mediciones **DEBE** informarse:

- Mínimo.
- Mediana.
- Máximo.
- Número de muestras.

**NO DEBEN** presentarse P95 o P99 como métricas fiables cuando hay pocas observaciones. Si existe una cantidad suficiente de ejecuciones comparables, **PUEDEN** utilizarse percentiles indicando tamaño de muestra y método.

## 36. Procedimiento para una suite demasiado lenta

Cuando la integración supere su presupuesto o muestre una regresión importante, **DEBE** aplicarse este orden:

1. Identificar el comando lento.
2. Identificar la suite lenta.
3. Identificar el archivo lento.
4. Identificar los casos lentos.
5. Separar preparación de ejecución.
6. Identificar importaciones costosas.
7. Identificar inicializaciones repetidas.
8. Identificar fixtures innecesarios.
9. Identificar esperas artificiales.
10. Identificar recursos externos.
11. Identificar problemas de sincronización.
12. Identificar recursos no liberados.
13. Identificar paralelismo excesivo.
14. Identificar operaciones duplicadas.
15. Revisar el nivel real de testing.
16. Reducir dependencias que no aportan garantías.
17. Reutilizar infraestructura de forma segura.
18. Ajustar workers si las mediciones lo justifican.
19. Medir nuevamente.
20. Registrar la solución.

**NO DEBE** comenzarse por aumentar timeouts, eliminar pruebas, desactivar aislamiento, simular PostgreSQL, añadir runners o jobs, ni introducir herramientas nuevas. **DEBE** priorizarse eliminar el trabajo innecesario.

Si el límite no puede cumplirse sin perder una garantía crítica, **DEBE** informarse al propietario con evidencia. **NO DEBE** cambiarse el límite unilateralmente.

## 37. Paralelismo y uso de recursos

Más workers no significa necesariamente más velocidad. El paralelismo **PUEDE** aumentar:

- Consumo de CPU.
- Consumo de memoria.
- Coste de inicialización.
- Contención.
- Conexiones PostgreSQL.
- Colisiones.
- Variabilidad.

**DEBEN** analizarse:

- Paralelismo entre workspaces.
- Paralelismo interno de Vitest.
- Workers.
- Conexiones.
- Recursos compartidos.
- Procesos hijos.

**DEBE** evitarse paralelismo anidado excesivo entre pnpm y Vitest. **DEBEN** mantenerse configuraciones conservadoras cuando no existan mediciones que justifiquen otra estrategia. Las pruebas PostgreSQL **PUEDEN** ejecutarse serialmente si esto proporciona mayor estabilidad (estado actual: `fileParallelism: false` en la configuración de integración del backend). Los paquetes de dominio independientes **PUEDEN** aprovechar el paralelismo cuando resulte beneficioso.

**NO DEBE** habilitarse `test.concurrent` para pruebas que comparten datos o dependencias mutables. **DEBEN** medirse tiempo real y consumo de recursos antes y después. **NO DEBE** optimizarse exclusivamente la suma de duración de casos: el objetivo es reducir el wall-clock sin perder reproducibilidad.

## 38. Gestión de recursos y teardown

Toda prueba que adquiera un recurso **DEBE** garantizar su liberación. Ejemplos:

- Servidores HTTP.
- Conexiones PostgreSQL.
- Clientes Prisma.
- Pools.
- Timers.
- Workers.
- Streams.
- Procesos hijos.
- Sockets.
- Archivos temporales.
- Contenedores.
- Suscripciones.
- Event listeners.
- Stores globales.

**DEBEN** utilizarse:

- `afterEach`.
- `afterAll`.
- `try/finally`.
- Mecanismos equivalentes de cierre controlado.

La limpieza **DEBE** ejecutarse cuando la prueba pasa y cuando falla. En caso de timeout global, el supervisor **DEBE** terminar los procesos descendientes cuando corresponda y conservar diagnósticos. **NO DEBE** asumirse que terminar el proceso principal libera automáticamente todos sus hijos. **NO DEBE** utilizarse `process.exit(0)` para ocultar handles abiertos.

El comportamiento del supervisor **DEBE** comprobarse mediante pruebas de infraestructura. Casos: proceso exitoso, proceso fallido, proceso bloqueado, proceso con descendientes, terminación, códigos de salida y conservación de diagnóstico.

Estado actual verificado: el runner implementa terminación del árbol de procesos (`taskkill /T /F` en Windows y grupo de procesos en POSIX), conserva logs y `summary.json`, y ejecuta limpieza en el flujo normal, de error y ante `SIGINT`/`SIGTERM`. La prueba `infra/integration/safety.test.mjs` cubre el guard de base; no se verificó en esta tarea documental una prueba automatizada de todos los casos de supervisor enumerados.

## 39. Prevención de ejecuciones incompletas

Una suite **NO PUEDE** aprobar si:

- No descubre pruebas obligatorias.
- Se ejecuta parcialmente.
- Contiene skips inesperados.
- Contiene casos `todo` no autorizados.
- Contiene `only` en CI.
- Existen fallos.
- El runner termina prematuramente.
- El timeout interrumpe la ejecución.
- Faltan reportes obligatorios.
- No se ejecutan las pruebas PostgreSQL requeridas.

**DEBE** utilizarse el mecanismo existente de validación de reportes del runner de integración. **NO DEBE** introducirse `passWithNoTests: true` para ocultar una configuración incorrecta. **NO DEBE** utilizarse `continue-on-error: true` en validaciones obligatorias. **NO DEBE** confundirse `allowOnly` con la detección de skips. La configuración de discovery **DEBE** revisarse cuando se añaden o mueven archivos.

**NO DEBE** utilizarse una cantidad histórica de pruebas como único criterio para detectar ejecuciones incompletas; el número de pruebas puede aumentar o disminuir legítimamente. La comprobación **DEBE** basarse en archivos esperados, discovery, configuración y resultados completos.

Estado actual verificado: el runner valida cada reporte backend/frontend con `assertReport`: exige JSON válido, al menos una prueba y un archivo de suite, `success === true`, `failed === 0`, `pending === 0`, `todo === 0` y `passed === total`; una suite vacía o ejecución incompleta provoca fallo.

## 40. Cobertura de código y cobertura funcional

**DEBEN** diferenciarse:

- **COBERTURA DE LÍNEAS:** qué líneas se ejecutaron.
- **COBERTURA DE RAMAS:** qué alternativas de decisión se ejecutaron.
- **COBERTURA DE FUNCIONES:** qué funciones se ejecutaron.
- **COBERTURA DE SENTENCIAS:** qué instrucciones se ejecutaron.
- **COBERTURA FUNCIONAL:** qué comportamientos, requisitos y riesgos se comprobaron.

Una cobertura elevada **NO** demuestra por sí sola que las pruebas detecten defectos. Una línea ejecutada puede no tener una aserción útil.

**NO DEBEN** imponerse arbitrariamente umbrales globales de 80%, 90% o 100%. **DEBE** evaluarse criticidad. **DEBEN** priorizarse cobertura de ramas e invariantes en:

- Autenticación.
- Autorización.
- Validadores.
- Reglas de ejercicios.
- Persistencia.
- Evidencias.
- Máquinas de estado.
- Contratos.
- Operaciones destructivas.
- Concurrencia.

**DEBEN** incluirse los archivos relevantes del código de producción aunque no estén importados por pruebas. **NO DEBEN** excluirse componentes difíciles para mejorar métricas. **DEBEN** excluirse únicamente elementos justificados, como:

- Código generado.
- Artefactos.
- Declaraciones sin comportamiento ejecutable.
- Dependencias.
- Archivos ajenos al código de producción.

**DEBEN** mantenerse reportes por workspace cuando sea posible. **DEBE** documentarse qué suites participan en cada reporte. **NO DEBE** compararse una cobertura que mide archivos cargados con otra que mide todo el código de producción como si fueran porcentajes equivalentes. **NO DEBE** ejecutarse una segunda suite completa en cada PR únicamente para obtener coverage si no es necesaria.

Estado actual verificado: la cobertura usa el proveedor `v8`; frontend incluye `src/**/*.{ts,tsx}` y excluye `src/**/*.d.ts`; backend incluye `src/**/*.ts` y excluye `src/generated/**` y `src/**/*.d.ts`; los paquetes de workspace incluyen `src/**/*.ts` y excluyen `src/**/*.d.ts`. No se observaron umbrales (`thresholds`) configurados. El script frontend de cobertura excluye `tests/integration/**` y no excluye componentes; el script raíz `pnpm coverage` ejecuta `pnpm -r run coverage`.

## 41. Redundancia de pruebas

**NO DEBE** duplicarse exactamente la misma garantía en múltiples niveles sin justificación. Ejemplo: una regla matemática comprobada exhaustivamente mediante unitarias no necesita repetir todas sus combinaciones en una prueba de componente; el componente **DEBE** comprobar la interacción y conexión con esa regla, y la integración **DEBE** comprobar que los módulos colaboran.

**NO DEBEN** eliminarse pruebas simplemente porque se relacionan con la misma funcionalidad; pueden aportar garantías diferentes. Ejemplo válido:

- Unitaria que comprueba la regla de autorización.
- Integración HTTP que comprueba que la ruta utiliza realmente esa regla.
- Integración PostgreSQL que comprueba que no se modificaron registros no autorizados.

Estas pruebas son complementarias y **NO** son redundantes únicamente por tener relación con el mismo permiso.

## 42. Comandos oficiales y ejemplos de ejecución

Los comandos **DEBEN** ejecutarse desde la raíz del repositorio salvo indicación expresa. Los siguientes scripts fueron verificados contra `package.json`, los manifiestos de workspace y la configuración actual (2026-12-14). **NO DEBEN** renombrarse comandos durante una tarea documental sin autorización; si un comando no existe, **DEBE** documentarse la discrepancia en lugar de inventar scripts.

| Comando | Qué ejecuta realmente | Semántica |
|---|---|---|
| `pnpm install --frozen-lockfile` | Instalación reproducible con el lockfile. | Preparación. |
| `pnpm db:generate` | `prisma generate` en `@cybersim/backend`. | Preparación del cliente Prisma; no aplica migraciones ni requiere PostgreSQL. |
| `pnpm lint` | `biome check . --error-on-warnings`. | Lint, formato e imports; advertencias fallan. |
| `pnpm format:check` | `biome format .`. | Comprobación de formato sin escritura. |
| `pnpm typecheck` | `pnpm -r run typecheck`. | TypeScript por workspace. |
| `pnpm test:unit` | `pnpm -r run test:unit`. | Unitarias y dominio de todos los workspaces; sin PostgreSQL ni componentes frontend. |
| `pnpm test:components` | `pnpm --filter @cybersim/frontend run test:components`. | Componentes React aislados con Vitest + Testing Library + happy-dom. |
| `pnpm test:infra` | `node --test infra/seed-policy.test.mjs infra/dev-watch.test.mjs`. | Pruebas de infraestructura con `node:test`. |
| `pnpm test:integration:safety` | `node --test infra/integration/safety.test.mjs`. | Seguridad del guard de base desechable. |
| `pnpm test:integration:fast` | Frontend `test:integration` + backend `test:integration:fast` (`tests/integration/http` y `tests/integration/evidence`). | Integración rápida sin PostgreSQL. |
| `pnpm test` | `test:unit && test:components && test:infra && test:integration:safety && test:integration:fast`. | Suite rápida sin PostgreSQL. |
| `pnpm test:integration` | `node infra/integration/run.mjs`. | Todas las integraciones, incluidas PostgreSQL real, dentro del presupuesto global de 180 s. |
| `pnpm test:all` | `pnpm test && pnpm test:integration`. | Ejecuta la suite rápida y después la integración completa. |
| `pnpm build` | `pnpm -r run build`. | Compilación de workspaces. |
| `pnpm coverage` | `pnpm -r run coverage`. | Cobertura por workspace. |

> **Observación de duplicación comprobada:** `pnpm test:all` **NO** evita actualmente ejecutar dos veces las integraciones rápidas. `pnpm test` incluye `pnpm test:integration:fast`, que ejecuta las integraciones del frontend (`apps/frontend/tests/integration`) y las integraciones rápidas del backend (`tests/integration/http` y `tests/integration/evidence`); a continuación `pnpm test:integration` ejecuta el runner, que corre todas las integraciones del backend (`tests/integration/**/*.test.ts`, incluidas HTTP y evidence además de PostgreSQL) y todas las integraciones del frontend (`apps/frontend/tests/integration`). Se registra como problema pendiente para una corrección posterior autorizada; no se modificó en esta tarea documental. No debe afirmarse que existe deduplicación.

### 42.1 Ejemplos reales de ejecución focalizada

**Un workspace:**

```powershell
pnpm --filter @cybersim/exercises test:unit
pnpm --filter @cybersim/scenario-contract test:unit
pnpm --filter @cybersim/attempt-ledger test:unit
```

**Un archivo unitario:**

```powershell
pnpm --filter @cybersim/frontend exec vitest --run tests/ECSManager.test.ts
pnpm --filter @cybersim/backend exec vitest --run tests/Login.test.ts
```

**Un componente:**

```powershell
pnpm --filter @cybersim/frontend exec vitest --run tests/components/protected-routes.component.test.tsx
```

**Una integración HTTP:**

```powershell
pnpm --filter @cybersim/backend exec vitest --run --config vitest.integration.config.ts tests/integration/http/attempt.integration.test.ts
```

Este comando focalizado sirve para desarrollo de una prueba HTTP que no requiere PostgreSQL; para la validación oficial de integración **DEBE** usarse `pnpm test:integration`, que aplica el presupuesto global, el entorno aislado y la validación de reportes.

**Una integración PostgreSQL:**

```powershell
pnpm test:integration
```

Las pruebas PostgreSQL **NO DEBEN** ejecutarse fuera del mecanismo de seguridad y preparación correspondiente si hacerlo evita las comprobaciones de aislamiento. Actualmente el runner ejecuta la suite completa; no se documenta un comando directo de un solo archivo PostgreSQL porque omitiría la preparación y validación del runner. Para ejecutar una integración PostgreSQL completa de forma segura **DEBE** invocarse `pnpm test:integration`.

**Un caso por nombre:**

```powershell
pnpm --filter @cybersim/frontend exec vitest --run tests/ECSManager.test.ts -t "debe agregar una entidad correctamente al manager"
pnpm --filter @cybersim/backend exec vitest --run tests/Login.test.ts -t "debe retornar null si el usuario no existe"
```

**Cobertura:**

```powershell
pnpm coverage
```

## 43. Secuencia de ejecución durante el desarrollo

Durante una modificación pequeña:

1. Ejecutar prueba individual.
2. Ejecutar pruebas del módulo.
3. Ejecutar pruebas de módulos consumidores.
4. Ejecutar comprobaciones estáticas relevantes.

Durante una modificación significativa:

1. Establecer línea base.
2. Ejecutar unitarias.
3. Ejecutar componentes.
4. Ejecutar integración.
5. Ejecutar lint.
6. Ejecutar formato.
7. Ejecutar typecheck.
8. Ejecutar build.
9. Medir resultados.

**DEBEN** utilizarse los comandos efectivos del proyecto. **NO DEBEN** repetirse suites completas innecesariamente. **NO DEBE** exigirse generación de coverage para cada modificación trivial. En cambios de seguridad, persistencia, contratos, infraestructura o workflows, **DEBEN** ejecutarse las validaciones específicas correspondientes.

Si la comprobación final se delega a GitHub Actions, el agente **DEBE** declarar que la validación remota está pendiente hasta observar su resultado.

## 44. Arquitectura oficial de GitHub Actions

### 44.1 Estrategia de dos jobs

La estrategia establecida utiliza dos jobs principales.

**JOB 1: VALIDACIÓN DE CALIDAD**

Responsabilidades:

- Checkout.
- Instalación reproducible.
- Lint.
- Formato según la configuración real.
- Generación Prisma cuando corresponda.
- Typecheck.
- Unitarias.
- Componentes aislados.
- Infraestructura.
- Seguridad de infraestructura.
- Compilación.

**JOB 2: INTEGRACIÓN**

Responsabilidades:

- Checkout.
- Instalación reproducible.
- PostgreSQL efímero.
- Configuración segura.
- Preparación.
- Migraciones.
- Fixtures.
- Integración frontend.
- Integración backend.
- Integración HTTP.
- Integración PostgreSQL.
- Validación de reportes.
- Limpieza.
- Diagnósticos.

### 44.2 Diagrama del pipeline real vigente

```mermaid
flowchart TB
    PR["Pull request hacia develop o main: opened, synchronize, reopened"] --> CONC["concurrency: grupo ci-pr-REF, cancel-in-progress true"]
    CONC --> J1["Job validate_quality · ubuntu-latest · timeout 15 min"]
    CONC --> J2["Job integration · ubuntu-latest · timeout 10 min"]
    J1 --> J1A["Checkout head_ref + fetch base + merge --no-commit --no-ff origin/base"]
    J1A --> J1B["Setup pnpm + Node 24.22.0 con caché pnpm + pnpm install --frozen-lockfile"]
    J1B --> J1C["pnpm db:generate"]
    J1C --> J1D["pnpm lint + pnpm format:check"]
    J1D --> J1E["pnpm typecheck"]
    J1E --> J1F["pnpm test:unit + pnpm test:components + pnpm test:infra + pnpm test:integration:safety"]
    J1F --> J1G["pnpm build"]
    J2 --> J2A["Checkout head_ref + fetch base + merge --no-commit --no-ff origin/base"]
    J2A --> J2B["Setup pnpm + Node 24.22.0 con caché pnpm + pnpm install --frozen-lockfile"]
    J2B --> J2C["PostgreSQL 16-alpine efímero: cybersim_test_ci en 127.0.0.1:5432"]
    J2C --> J2D["pnpm test:integration con INTEGRATION_BUDGET_MS=180000 y timeout del paso 4 min"]
    J2D --> J2E["Subir artifact integration-diagnostics siempre: runner.temp/cybersim-integration"]
```

### 44.3 Revisión idéntica y conflictos

Ambos jobs **DEBEN** validar exactamente la misma revisión de código. Para `pull_request`, **DEBE** utilizarse el commit de integración generado por GitHub o un mecanismo explícito que garantice una revisión de integración idéntica. **NO DEBE** asumirse que dos merges temporales independientes validan necesariamente el mismo SHA. **DEBE** verificarse la composición real del workflow.

**Estado actual verificado del workflow (`.github/workflows/ci.yml`):**

- Se activa en `pull_request` hacia `develop` y `main` con tipos `opened`, `synchronize`, `reopened`.
- Declara `permissions: contents: read`.
- Define `concurrency` con grupo `ci-pr-${{ github.ref }}` y `cancel-in-progress: true`, lo que cancela ejecuciones obsoletas del mismo PR sin apuntar a otros PR.
- Ambos jobs hacen checkout de `github.head_ref` con `fetch-depth: 0` y ejecutan de forma independiente `git fetch origin "$BASE_REF"` y `git merge --no-commit --no-ff "origin/$BASE_REF"`.
- El conflicto de merge **NO** se silencia: si el merge falla, el paso muestra error y termina con `exit 1`; no existe `git merge ... || echo`.
- El job `validate_quality` ejecuta lint/formato, generación Prisma, typecheck, unitarias, componentes, infraestructura, seguridad de infraestructura y build.
- El job `integration` usa el servicio `postgres:16-alpine`, define `CYBERSIM_TEST_DATABASE_URL` hacia `127.0.0.1:5432/cybersim_test_ci` con credenciales exclusivas de testing, define `INTEGRATION_BUDGET_MS: '180000'`, ejecuta `pnpm test:integration` y sube `integration-diagnostics` con `if: always()`.
- No se observaron `continue-on-error`, Playwright, Chromium, WebGL, Docker Compose de toda la aplicación, servicios externos reales ni secretos de producción.
- Las acciones de terceros están fijadas por commit (`actions/checkout`, `pnpm/action-setup`, `actions/setup-node`, `actions/upload-artifact`).

**Discrepancia documentada:** los dos merges temporales independientes **NO garantizan** por sí solos la misma revisión de integración en todos los casos: la rama base puede avanzar entre checkouts, `github.head_ref` es una referencia mutable durante la ejecución y cada job crea su propio commit/árbol temporal sin usar el commit de merge generado por GitHub (`refs/pull/<n>/merge`). Normalmente parten del mismo head y base y producen el mismo contenido, pero no existe una garantía formal de SHA idéntico. Esta tarea documental **NO** modifica el workflow; queda registrado como discrepancia pendiente.

### 44.4 Reglas de CI a preservar

- La configuración de `concurrency` **DEBE** cancelar ejecuciones obsoletas del mismo PR sin cancelar otros PR accidentalmente.
- **NO DEBEN** silenciarse conflictos de integración.
- **NO DEBE** usarse `continue-on-error: true` en validaciones obligatorias.
- Los timeouts de job y pasos **DEBEN** mantenerse como protecciones secundarias.
- El presupuesto de integración de 180 segundos **DEBE** mantenerse independiente de los timeouts de job.
- **PUEDE** utilizarse caché de dependencias cuando corresponda.
- **NO DEBEN** almacenarse artefactos incompatibles con lockfile, plataforma, versión de Node, esquema Prisma o dependencias.
- **NO DEBE** ejecutarse la suite completa dentro de calidad y después repetir todas las integraciones en otro job. (El workflow actual ejecuta en calidad las suites unitarias/componentes/infraestructura/seguridad y en integración la suite de integración; no ejecuta `pnpm test` completo en calidad.)
- **NO DEBEN** introducirse Playwright, Chromium ni WebGL.
- **NO DEBE** levantarse todo CyberSim con Docker Compose.
- **NO DEBEN** utilizarse servicios externos reales ni secretos de producción.
- **DEBEN** mantenerse permisos mínimos.
- **NO DEBE** utilizarse `pull_request_target` para ejecutar código no confiable de una rama de PR.
- Las acciones de terceros **DEBEN** mantenerse ancladas conforme a la política de seguridad del repositorio.
- Los dos checks **DEBEN** ser obligatorios para aprobar un PR, según la configuración remota correspondiente. **NO DEBE** afirmarse que la protección de ramas está configurada si no se ha comprobado; este estado remoto no se verificó localmente en esta revisión.

## 45. Reportes y diagnósticos

Cada fallo **DEBE** proporcionar información útil. **DEBEN** conservarse cuando corresponda:

- Archivo.
- Nombre del caso.
- Aserción fallida.
- Resultado esperado.
- Resultado obtenido.
- Stack trace.
- Etapa.
- Tiempo.
- Código de salida.
- Estado de preparación.
- Resultado de limpieza.

Para integración **DEBEN** conservarse los reportes generados por el mecanismo existente, incluyendo `summary.json` si continúa siendo el formato vigente. Los reportes **DEBEN** identificar:

- Cantidad descubierta.
- Cantidad ejecutada.
- Aprobadas.
- Fallidas.
- Omitidas.
- Pendientes.
- Tiempo.
- Estado general.

**DEBEN** subirse diagnósticos en CI incluso cuando una validación falle, siempre que el runner permita hacerlo. **NO DEBE** convertirse el fallo de testing en éxito por subir correctamente un artefacto. **NO DEBEN** sobrescribirse reportes de diferentes suites. **NO DEBEN** guardarse contraseñas, tokens o datos sensibles. **NO DEBEN** introducirse reportes masivos sin una finalidad diagnóstica.

Estado actual verificado: el runner escribe en `INTEGRATION_REPORT_DIR` (o en el directorio temporal del sistema si no se define) los archivos `summary.json`, los reportes JSON backend/frontend y logs por comando; `summary.json` incluye estado, presupuesto, objetivo, tiempos, fases, suites y `reportDir`. El workflow define `INTEGRATION_REPORT_DIR: ${{ runner.temp }}/cybersim-integration` y sube ese directorio con `if: always()` y retención de 7 días.

## 46. Catálogo de malas prácticas prohibidas

| ID | Anti-patrón | Consecuencia | Alternativa recomendada |
|---|---|---|---|
| A1 | Probar todo el sistema para comprobar una función. | Ejecución lenta, frágil y acoplada a infraestructura innecesaria. | Prueba unitaria. |
| A2 | Cargar una oficina 3D para comprobar una pestaña. | Coste de WebGL/escena y timeouts para una garantía de UI localizada. | Componente localizado. |
| A3 | Utilizar cinco minutos de timeout para una acción. | Un bloqueo consume el presupuesto y oculta la causa real de la espera. | Investigar la espera y controlar su duración. |
| A4 | Reintentar pruebas hasta que pasen. | Oculta inestabilidad y defectos intermitentes. | Corregir inestabilidad. |
| A5 | Usar `sleep` arbitrario. | Aumenta tiempo, provoca flakiness y oculta condiciones de carrera. | Eventos, promesas y condiciones observables. |
| A6 | Compartir estado mutable entre pruebas. | Interferencias y dependencia del orden. | Factories e inicialización independiente. |
| A7 | Depender del orden. | Casos que fallan aislados o tras otro caso. | Aislamiento y precondiciones explícitas. |
| A8 | Simular el comportamiento evaluado. | La prueba verifica el mock, no el producto. | Ejecutar el módulo real. |
| A9 | Comprobar únicamente que no hubo excepción. | No detecta resultados incorrectos. | Aserciones de resultado. |
| A10 | Mock de Prisma para afirmar que se comprobó SQL. | No prueba restricciones ni transacciones reales. | PostgreSQL aislado. |
| A11 | Guard frontend como única prueba de autorización. | No demuestra autorización del servidor. | Middleware y backend reales. |
| A12 | Instalar herramientas innecesarias. | Más dependencias, instalación y mantenimiento sin garantía nueva. | Reutilizar Vitest y herramientas existentes. |
| A13 | Duplicar pruebas exhaustivas en todos los niveles. | Coste y mantenimiento sin garantía adicional. | Distribuir garantías. |
| A14 | Snapshots enormes sin revisión. | Aserciones frágiles y actualizaciones automáticas que ocultan cambios. | Aserciones específicas. |
| A15 | Selectores frágiles. | Rupturas por refactorizaciones sin cambio funcional. | Consultas semánticas. |
| A16 | Tests con secretos reales. | Exposición de credenciales. | Credenciales exclusivas de testing. |
| A17 | Conexión accidental a producción. | Riesgo de mutación destructiva o fuga de datos. | Safety guards y entorno desechable. |
| A18 | Ignorar pruebas fallidas. | Defectos sin detectar y falsa confianza. | Fallo explícito. |
| A19 | Suites vacías aprobadas. | Verde falso por discovery o configuración incorrectos. | Discovery y validación de reportes. |
| A20 | Desactivar cobertura sobre archivos difíciles. | Métricas engañosas y zonas críticas sin medir. | Cobertura representativa. |
| A21 | Perseguir porcentajes arbitrarios. | Se optimiza la métrica y no el riesgo o comportamiento. | Comprobar requisitos y riesgos. |
| A22 | Crear un contenedor por cada prueba sin necesidad. | Coste de inicialización y tiempo de suite. | Infraestructura compartida con datos aislados. |
| A23 | Paralelismo indiscriminado. | Contención, conflictos, variabilidad y agotamiento de recursos. | Medición y ajuste. |
| A24 | Importar todo el monorepositorio en pruebas pequeñas. | Arranque lento y acoplamiento innecesario. | Importaciones específicas. |
| A25 | Inicializar DOM para pruebas de dominio. | Entorno y coste innecesarios. | Entorno Node. |
| A26 | Dejar handles abiertos. | Procesos colgados, fugas y ejecuciones incompletas. | Teardown obligatorio. |
| A27 | Utilizar integración como nombre para una E2E. | Viola la política y presenta cobertura falsa. | Clasificar por comportamiento real. |
| A28 | Ocultar tiempo de preparación. | Se aparenta cumplir el presupuesto sin medir el coste real. | Medir todo el coste relevante. |
| A29 | Duplicar ejecuciones en CI. | Coste y tiempo de pipeline desperdiciados. | Suites sin solapamiento innecesario. |
| A30 | Afirmar que CI funciona porque pasó localmente. | Evidencia remota inexistente presentada como cierta. | Distinguir evidencias locales y remotas. |
| A31 | Hacer que la producción detecte el entorno de prueba para devolver resultados artificiales. | Divergencia entre producción y entorno de pruebas. | Dependencias inyectables y fronteras explícitas. |
| A32 | Introducir nuevas pruebas sin revisar las existentes. | Duplicación, huecos y contradicciones. | Análisis de cobertura previo. |
| A33 | Eliminar una prueba porque es incómoda. | Se pierde una garantía sin justificación. | Conservar la garantía o justificar su sustitución. |
| A34 | Clasificar integraciones como unitarias para excluirlas del presupuesto temporal. | Se elude el presupuesto global y se oculta el coste. | Clasificación basada en fronteras reales. |
| A35 | Modificar el producto únicamente para satisfacer una aserción incorrecta. | Se introduce un defecto o acoplamiento al test. | Revisar el requisito y corregir la prueba. |

## 47. Revisión y mantenimiento de pruebas existentes

Las pruebas también constituyen código que requiere mantenimiento. Cuando se modifica un comportamiento:

- Revisar pruebas asociadas.
- Actualizar contratos afectados.
- Eliminar fixtures obsoletos.
- Revisar nombres incorrectos.
- Comprobar duplicaciones.
- Revisar dependencias.
- Mantener aislamiento.
- Verificar discovery.
- Comprobar tiempos.

**NO DEBEN** eliminarse pruebas históricas de regresión válidas únicamente porque el defecto ya fue corregido. **NO DEBEN** conservarse pruebas que verifican funcionalidades eliminadas de forma autorizada.

Antes de eliminar una prueba, **DEBE** determinarse:

- Qué garantía proporcionaba.
- Si esa garantía sigue siendo necesaria.
- Si existe otra prueba equivalente.
- Si cambia la funcionalidad.
- Si existe un riesgo residual.

La justificación **DEBE** registrarse.

## 48. Criterios para introducir dependencias de testing

**NO DEBE** instalarse una biblioteca nueva automáticamente. Antes de introducirla, **DEBEN** responderse:

1. ¿Qué problema resuelve?
2. ¿Puede resolverse con Vitest?
3. ¿Puede resolverse con Testing Library?
4. ¿Puede resolverse con Node?
5. ¿Puede resolverse con el runner existente?
6. ¿Cuál es su coste de instalación?
7. ¿Cuál es su coste de ejecución?
8. ¿Introduce dependencias transitivas relevantes?
9. ¿Requiere navegador?
10. ¿Requiere servicios externos?
11. ¿Aumenta la complejidad del mantenimiento?
12. ¿Es compatible con la arquitectura permitida?

Herramientas preferentes:

- Vitest.
- React Testing Library.
- `happy-dom`.
- `user-event`.
- `node:test`.
- Node `fetch`.
- Express.
- Prisma.
- PostgreSQL.
- Infraestructura de integración existente.

**NO DEBE** introducirse Jest si Vitest cubre la necesidad. **NO DEBE** introducirse otro DOM simulado sin justificación. **NO DEBE** introducirse Testcontainers si el runner existente gestiona adecuadamente PostgreSQL desechable. **NO DEBE** introducirse una herramienta E2E alternativa.

## 49. Definición de terminado (Definition of Done)

Una modificación solo puede considerarse completa cuando cumple las comprobaciones aplicables. **NO** se marcan automáticamente todas las casillas.

Estados permitidos:

- **CUMPLIDO:** existe evidencia.
- **NO APLICA:** el criterio no corresponde al cambio y puede justificarse.
- **PENDIENTE:** todavía no se ejecutó o comprobó.
- **INCUMPLIDO:** existe un defecto o validación fallida.

Lista de comprobación:

- [ ] Se leyó la guía de testing.
- [ ] Se comprendió el comportamiento esperado.
- [ ] Se identificaron los módulos afectados.
- [ ] Se revisaron las pruebas existentes.
- [ ] Se seleccionó el nivel mínimo suficiente.
- [ ] Las pruebas nuevas tienen una garantía identificable.
- [ ] Las pruebas verifican resultados reales.
- [ ] Se comprobaron casos negativos relevantes.
- [ ] Se comprobaron límites relevantes.
- [ ] Se comprobaron errores relevantes.
- [ ] Se comprobó autorización cuando corresponde.
- [ ] Se comprobó persistencia real cuando corresponde.
- [ ] No se introdujeron E2E.
- [ ] No se introdujo WebGL real en testing.
- [ ] No se añadieron servicios externos reales a CI.
- [ ] No se introdujeron dependencias innecesarias.
- [ ] No se redujo artificialmente la cobertura.
- [ ] No se ocultaron errores.
- [ ] No se introdujeron skips inesperados.
- [ ] No existen `only` en CI.
- [ ] Las pruebas están correctamente clasificadas.
- [ ] Las pruebas son independientes.
- [ ] Las pruebas utilizan datos deterministas.
- [ ] Los recursos son liberados.
- [ ] Se ejecutaron las validaciones aplicables.
- [ ] Las pruebas correspondientes aprobaron.
- [ ] Se comprobó el impacto temporal cuando corresponde.
- [ ] La integración respeta el presupuesto global.
- [ ] No se modificaron garantías de seguridad sin autorización.
- [ ] No se cambió involuntariamente la experiencia visual.
- [ ] Los riesgos residuales están documentados.
- [ ] La documentación vigente está actualizada cuando el cambio lo requiere.
- [ ] Los resultados corresponden al código realmente modificado.
- [ ] Se identificaron las validaciones pendientes.

## 50. Formato del informe de validación de cada agente

Los agentes **DEBEN** entregar resultados mediante esta estructura reproducible:

```markdown
## Cambio realizado

Descripción concreta.

## Cobertura

| Comportamiento | Nivel de prueba | Archivo | Resultado |
|---|---|---|---|

## Pruebas

| Categoría | Existentes modificadas | Nuevas | Eliminadas |
|---|---|---|---|

## Validaciones

| Comando | Resultado | Casos | Tiempo |
|---|---|---|---|

## Rendimiento

Tiempo anterior:

Tiempo posterior:

Entorno:

Impacto sobre el presupuesto:

## Garantías residuales

Qué no se comprobó:

Por qué:

## Estado

Completado.

Completado localmente con CI pendiente.

Parcialmente completado.

Bloqueado.
```

**NO DEBE** declararse completado remotamente un cambio que solo se ha comprobado localmente. **NO DEBEN** inventarse tiempos ni cantidades de pruebas. **NO DEBE** afirmarse que una suite pasó si no se ejecutó. **NO DEBEN** ocultarse advertencias relevantes.

## 51. Ejemplos completos de aplicación

### 51.1 Ejemplo conceptual: nueva regla en TalentoAndino

**CAMBIO:** Se añade una regla a TalentoAndino que impide aplicar una revisión si no cumple una condición de validación.

**PASO 1: IDENTIFICACIÓN**

Afecta a:

- Regla de dominio.
- Estado del ejercicio.
- Acción de aplicación.
- Mensaje de error.
- Posible contrato de evidencia.

**PASO 2: REVISIÓN**

Buscar:

- Tests actuales de TalentoAndino.
- Tests del store.
- Validadores.
- Componentes de revisión.
- Integración de evidencias.

**PASO 3: DISEÑO**

Unitaria:

- Revisión válida.
- Revisión inválida.
- Estado no permitido.

Store:

- Aplicación válida actualiza estado.
- Aplicación inválida conserva estado previo.

Componente:

- Muestra el motivo de rechazo.
- No permite una acción incompatible cuando así lo exige el requisito.

Contrato:

- La evidencia respeta la nueva regla.

Integración backend:

- El servidor rechaza una evidencia inválida si la condición debe validarse también en backend.

**PASO 4: IMPLEMENTACIÓN**

Crear únicamente los casos que no estén cubiertos. No montar la oficina. No inicializar WebGL. No abrir Chromium. No recorrer todo el ejercicio.

**PASO 5: VALIDACIÓN**

Ejecutar los casos individuales. Ejecutar las pruebas de TalentoAndino. Ejecutar las integraciones afectadas. Ejecutar las validaciones generales correspondientes.

**PASO 6: CIERRE**

Registrar los resultados. Verificar impacto temporal. Declarar garantías residuales.

Este ejemplo **NO** significa que deba crearse una prueba en cada nivel para toda modificación. El análisis **DEBE** seleccionar únicamente las pruebas necesarias.

### 51.2 Ejemplo conceptual: corrección de una prueba lenta

**CASO:** Una prueba tarda 45 segundos porque monta una interfaz compleja para verificar una regla sencilla.

**PROCEDIMIENTO:**

1. Identificar exactamente qué resultado comprueba.
2. Determinar si la regla es independiente de la UI.
3. Revisar si ya existe una función de dominio.
4. Crear una prueba unitaria de la función real.
5. Conservar una prueba de componente únicamente si aporta una garantía de interacción diferente.
6. Eliminar la prueba costosa solo cuando sus garantías relevantes estén recuperadas o justificadas.
7. Ejecutar ambas comprobaciones necesarias.
8. Medir antes y después.
9. Documentar el cambio.

**NO HACER:**

- Aumentar timeout a 120 segundos.
- Reducir aserciones.
- Introducir reintentos.
- Marcar `skip`.
- Cambiar de runner sin analizar la causa.
- Mockear todo el comportamiento.
- Trasladar la prueba a otro workflow.
- Clasificarla incorrectamente como unitaria.

## 52. Garantías residuales de la estrategia

La documentación **DEBE** reconocer explícitamente que CyberSim **NO** comprueba automáticamente:

- Recorridos completos de usuario.
- Arranque completo del producto en navegador real.
- Compatibilidad integral entre navegadores.
- Apariencia visual final.
- Layout real.
- Responsive real.
- Desbordamientos gráficos reales.
- Fuentes reales.
- Renderizado WebGL.
- Interacción gráfica completa.
- Comportamiento dependiente de GPU.
- Rendimiento gráfico.
- Disponibilidad de proveedores externos reales.

Estas limitaciones son aceptadas como parte de la decisión arquitectónica del propietario. **NO DEBEN** presentarse las pruebas de integración como sustituto completo de todas las garantías E2E.

Cuando una modificación afecte una propiedad excluida, **DEBE** identificarla expresamente. **PUEDE** realizarse revisión manual del producto cuando corresponda; esa revisión **NO** constituye una prueba E2E automatizada ni **DEBE** introducirse como nuevo workflow.

## 53. Fundamentos de la investigación

**A. Hallazgos respaldados por fuentes.** Los siguientes principios se fundamentan en literatura de ingeniería y estudios empíricos:

- Retroalimentación rápida.
- Pruebas de menor alcance suficiente.
- Independencia entre casos.
- Control del entorno.
- Reproducibilidad.
- Prevención de pruebas flaky.
- Aserciones significativas.
- Limitaciones de la cobertura de código.
- Aislamiento de bases de datos.
- Validación de contratos.
- Reducción de dependencias externas.
- Control del coste de CI.
- Medición antes de optimizar.
- Pruebas de comportamiento observable.

**B. Decisiones específicas de CyberSim.** Las siguientes reglas son decisiones internas:

- Prohibición completa de E2E.
- Eliminación de Playwright.
- Uso de `happy-dom` como entorno DOM principal.
- Ausencia de WebGL real en testing.
- Presupuesto máximo de 180 segundos.
- Objetivo habitual inferior a 120 segundos.
- Arquitectura de dos jobs principales.
- Umbrales internos de investigación de rendimiento.
- Exclusión de servicios externos reales de las validaciones obligatorias.

**NO DEBEN** atribuirse estas decisiones particulares a Google, Microsoft, IEEE, ACM, OWASP u otros autores.

## 54. Referencias técnicas y científicas

Las referencias **NO** se presentan como evidencia de calidad por su número. **NO DEBEN** inventarse autores, fechas, DOI, títulos o enlaces. **NO DEBE** afirmarse que se revisaron íntegramente documentos cuya revisión no está acreditada. La compatibilidad con la versión de Vitest instalada **DEBE** verificarse antes de recomendar opciones específicas de sus guías.

### 54.1 Referencias técnicas

**R01. Google Testing Blog.** *Just Say No to More End-to-End Tests.* 2015.  
https://testing.googleblog.com/2015/04/just-say-no-to-more-end-to-end-tests.html

Aplicación:

- Evitar utilizar E2E para comprobar defectos que pueden detectarse mediante pruebas de menor alcance.
- Priorizar integraciones localizadas.

**R02. Ham Vocke.** *The Practical Test Pyramid.*  
https://martinfowler.com/articles/practical-test-pyramid.html

Aplicación:

- Distribución de pruebas por alcance.
- Coste de mantenimiento.
- Pruebas de integración.
- Dependencias locales y fakes.

**R03. Vitest.** *Test Projects.*  
https://vitest.dev/guide/projects

Aplicación:

- Separación de configuraciones.
- Discovery.
- Clasificación por entorno.

**R04. Vitest.** *Command Line Interface.*  
https://vitest.dev/guide/cli

Aplicación:

- Ejecución individual.
- Selección de casos.
- Configuración del runner.
- Workers.
- Timeouts.

**R05. Vitest.** *passWithNoTests.*  
https://vitest.dev/config/passwithnotests

Aplicación:

- Prevención de suites vacías aprobadas.

**R06. Vitest.** *Test Run Lifecycle.*  
https://vitest.dev/guide/lifecycle

Aplicación:

- Ciclo de ejecución.
- Setup.
- Aislamiento.
- Costes de inicialización.
- Reportes.

**R07. Vitest.** *Timers.*  
https://vitest.dev/guide/mocking/timers

Aplicación:

- Fake timers.
- Reproducibilidad temporal.
- Eliminación de esperas reales innecesarias.

**R08. Vitest.** *Improving Performance.*  
https://vitest.dev/guide/improving-performance

Aplicación:

- Medición.
- Workers.
- Costes de aislamiento.
- Rendimiento de pruebas.

Se **DEBE** verificar compatibilidad con la versión de Vitest instalada antes de recomendar opciones específicas.

**R09. Testing Library.** *Guiding Principles.*  
https://testing-library.com/docs/guiding-principles/

Aplicación:

- Comportamiento observable.
- Evitar detalles internos.

**R10. Testing Library.** *React Testing Library.*  
https://testing-library.com/docs/react-testing-library/intro/

Aplicación:

- Componentes React aislados.
- Interacciones observables.

**R11. Testing Library.** *About Queries.*  
https://testing-library.com/docs/queries/about/

Aplicación:

- Consultas semánticas.
- Prioridad de selectores.
- Consultas síncronas y asíncronas.

**R12. Testing Library.** *user-event.*  
https://testing-library.com/docs/user-event/intro/

Aplicación:

- Simulación de interacciones.
- Operaciones asíncronas.

**R13. Testing Library.** *React Testing Library FAQ.*  
https://testing-library.com/docs/react-testing-library/faq/

Aplicación:

- Evitar dependencia de detalles internos.
- Diseño de pruebas resistentes a refactorizaciones.

**R14. Prisma ORM v7.** *Integration Testing.*  
https://www.prisma.io/docs/orm/v7/prisma-client/testing/integration-testing

Aplicación:

- Base de datos específica para testing.
- Separación de producción y desarrollo.
- Integración real.

**R15. Prisma ORM v7.** *Deploying Database Changes.*  
https://www.prisma.io/docs/orm/v7/prisma-client/deployment/deploy-database-changes-with-prisma-migrate

Aplicación:

- Migraciones versionadas.
- Aplicación reproducible de cambios.

**R16. GitHub Actions.** *Workflow Syntax.*  
https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax

Aplicación:

- Jobs.
- Steps.
- Timeouts.
- Servicios.
- Condiciones.

**R17. GitHub Actions.** *Control the concurrency of workflows and jobs.*  
https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/control-workflow-concurrency

Aplicación:

- Cancelación de ejecuciones obsoletas.
- Agrupación de workflows.

**R18. OWASP.** *Authorization Cheat Sheet.*  
https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html

Aplicación:

- Denegación por defecto.
- Comprobación de permisos.
- Autorización por solicitud.
- Pruebas de acceso a recursos.

**R19. OWASP.** *Enforce Access Controls.*  
https://devguide.owasp.org/en/04-design/02-web-app-checklist/07-access-controls/

Aplicación:

- Autorización del lado servidor.
- Comprobaciones unitarias y de integración de permisos.

### 54.2 Referencias científicas

**P01.** Luo, Q.; Hariri, F.; Eloussi, L.; Marinov, D. *An Empirical Analysis of Flaky Tests.* ACM FSE, 2014.  
https://mir.cs.illinois.edu/~marinov/publications/LuoETAL14FlakyTestsAnalysis.pdf

Aplicación:

- Inestabilidad.
- Dependencias asíncronas.
- Concurrencia.
- Orden de ejecución.
- Diagnóstico de causas raíz.

**P02.** Zhang, S.; Jalali, D.; Wuttke, J.; Muşlu, K.; Lam, W.; Ernst, M. D.; y colaboradores. *Empirically Revisiting the Test Independence Assumption.* ACM ISSTA, 2014.  
https://homes.cs.washington.edu/~mernst/pubs/test-independence-issta2014-abstract.html

Aplicación:

- Independencia entre pruebas.
- Dependencia del orden.
- Riesgos de reordenar o seleccionar casos.

La lista bibliográfica completa de autores **DEBE** verificarse antes de publicar una referencia académica exhaustiva.

**P03.** Inozemtseva, L.; Holmes, R. *Coverage Is Not Strongly Correlated with Test Suite Effectiveness.* ICSE, 2014.  
https://dblp.dagstuhl.de/rec/conf/icse/InozemtsevaH14.html

Aplicación:

- Diferencia entre cobertura y capacidad de detección de defectos.
- Evitar perseguir métricas aisladas.
- Importancia de la calidad de las pruebas.

**NO DEBE** interpretarse el estudio como afirmación de que la cobertura carece de utilidad.

**P04.** *An Empirical Study of the Long Duration of Continuous Integration Builds.* Empirical Software Engineering, 2019.  
https://danielcalencar.github.io/journal%20papers/2019/05/01/emse-19-taher.html

Aplicación:

- Duración elevada de builds.
- Factores asociados al coste de CI.
- Necesidad de medir y optimizar configuraciones.

**P05.** *Lessons from Eight Years of Operational Data from a Continuous Integration Service: A Case Study of CircleCI.* ICSE, 2022.  
https://conf.researchr.org/details/icse-2022/icse-2022-papers/169/Lessons-from-Eight-Years-of-Operational-Data-from-a-Continuous-Integration-Service-A

Aplicación:

- Rendimiento de pipelines.
- Costes de compilación y testing.
- Robustez de servicios de CI.
- Identificación de oportunidades de optimización.

Estas referencias fundamentan la estrategia general. **NO** demuestran que todas las integraciones deban tardar 180 segundos ni que todas las organizaciones deban eliminar E2E. **NO DEBEN** trasladarse porcentajes, resultados experimentales o conclusiones específicas sin verificar que los documentos originales los respaldan.

## 55. Matriz de trazabilidad de la normativa

| Regla | Justificación | Referencias | Naturaleza |
|---|---|---|---|
| Nivel mínimo suficiente | Reducir coste sin perder garantía | R01, R02 | Ingeniería |
| Independencia de pruebas | Evitar dependencia del orden | P01, P02 | Evidencia empírica |
| Aserciones significativas | Cobertura no equivale a efectividad | P03 | Evidencia empírica |
| Pruebas de componentes | Comportamiento observable | R09–R13 | Ingeniería |
| Control temporal | Evitar esperas reales innecesarias | R07 | Técnica |
| PostgreSQL aislado | Seguridad y semántica real | R14–R15 | Técnica |
| Control de concurrencia CI | Evitar ejecuciones obsoletas | R16–R17 | Técnica |
| Autorización real | Validar permisos por solicitud | R18–R19 | Seguridad |
| Control del coste de CI | Reducir duraciones excesivas | P04–P05 | Evidencia empírica |
| Prohibición E2E | Decisión del propietario | Política CyberSim | Normativa interna |
| Presupuesto 180 s | Decisión del propietario | Política CyberSim | Normativa interna |
| Dos jobs | Arquitectura adoptada | Workflow CyberSim | Normativa interna |
| Ausencia de WebGL | Alcance de testing elegido | Política CyberSim | Normativa interna |
| Separación de configuraciones y discovery | Aislar entornos y riesgos | R03, R04 | Ingeniería |
| Medición antes de optimizar | Evitar suposiciones de rendimiento | R08, P04, P05 | Ingeniería y evidencia empírica |
| Prevención de suites vacías | Evitar falsos verdes | R05, Política CyberSim | Técnica y normativa interna |
| Ciclo de vida y setup de pruebas | Controlar inicialización y reportes | R06 | Técnica |
| Migraciones versionadas | Reproducibilidad de esquema | R15 | Técnica |
| Seguridad de base desechable | Evitar mutaciones fuera de testing | R14, R18, Política CyberSim | Técnica y seguridad |
| Validación de contratos | Evitar divergencia productor-consumidor | R02, Política CyberSim | Ingeniería y normativa interna |
| Servicios externos simulados | Evitar dependencia y coste externo | R02, Política CyberSim | Ingeniería y normativa interna |
| Reportes completos y diagnósticos | Detectar ejecución incompleta | R05, R06, Política CyberSim | Técnica y normativa interna |
| Cobertura funcional sobre porcentaje | Priorizar riesgo y comportamiento | P03 | Evidencia empírica |
| Teardown y liberación de recursos | Evitar ejecuciones incompletas y procesos colgados | R06, Política CyberSim | Técnica y normativa interna |
| Umbrales internos de investigación de rendimiento | Decisión interna de alerta | Política CyberSim | Normativa interna |
| Flaky tests: causa raíz antes que reintento | Evitar ocultar defectos | P01 | Evidencia empírica |

**NO DEBEN** inventarse fuentes para justificar decisiones internas.

## 56. Observaciones de consistencia con el repositorio

### 56.1 Alcance de la verificación

Esta sección registra el estado real verificado al preparar esta guía, diferenciando:

- **Estado real verificado.**
- **Normativa para futuras modificaciones.**
- **Recomendación pendiente.**
- **Línea base histórica.**

La revisión se realizó sobre la rama `new-branch` en el commit `3c4feaa` (merge del PR #9; contiene `878b894` y el histórico `b28827a`). Se inspeccionaron `package.json`, manifiestos de workspace, configuraciones de Vitest/Vite, `infra/integration/run.mjs`, `infra/integration/safety.mjs`, pruebas y ayudantes existentes, `.github/workflows/ci.yml`, `README.md`, `DEVELOPMENT.md`, `docs/` y las instrucciones/agentes disponibles. **No se ejecutaron suites de pruebas ni mediciones de rendimiento en esta tarea documental**; las cifras actuales no se re-midieron y no se inventan mediciones. La línea base de 555 casos y las mediciones de integración de 878b894 se conservan como referencia histórica, no como estado actual certificado.

### 56.2 Tabla de discrepancias y estado

| Tema | Estado real verificado | Normativa aplicable | Clasificación y acción |
|---|---|---|---|
| Sin E2E/Playwright | Sin scripts `test:e2e`, sin dependencias declaradas de Playwright/Cypress/Selenium/Puppeteer en manifiestos, sin configuraciones ni specs E2E versionados. `pnpm-lock.yaml` conserva metadatos de peer opcionales de Vitest que mencionan `@vitest/browser-playwright`; no es una dependencia instalada del proyecto. Existe `.playwright-mcp/` local ignorado por Git con logs de herramienta, ajeno a la suite automatizada. | Política sin E2E y sin WebGL. | 🟢 Cumple; no modificar la suite para perseguir metadatos del lockfile. |
| `pnpm test:all` | `test:all` ejecuta `pnpm test && pnpm test:integration`. `pnpm test` incluye `test:integration:fast` (frontend `tests/integration` + backend `tests/integration/http` y `evidence`). Después `test:integration` vuelve a ejecutar backend `tests/integration/**/*.test.ts` (incluye HTTP y evidence) y frontend `tests/integration`. | Suites sin solapamiento innecesario; no afirmar deduplicación. | 🟠 Discrepancia de duplicación confirmada. Problema pendiente para modificación posterior autorizada; no se cambió el script en esta tarea. |
| Revisión idéntica en CI | Ambos jobs hacen checkout de `github.head_ref` y su propio `git fetch origin "$BASE_REF"` + `git merge --no-commit --no-ff "origin/$BASE_REF"`. No usan el commit de merge generado por GitHub. | Ambos jobs deben validar exactamente la misma revisión. | 🟠 Discrepancia: dos merges temporales independientes no garantizan el mismo SHA. Pendiente de corrección autorizada del workflow; no se modificó `.github/workflows/ci.yml`. |
| Conflictos de merge | El merge falla con `echo "::error::..."`, `git status --short` y `exit 1`; no hay silenciamiento con `|| echo`. | Conflictos no deben silenciarse. | 🟢 Cumple. |
| Concurrencia y `continue-on-error` | `concurrency.group: ci-pr-${{ github.ref }}` con `cancel-in-progress: true`; no se observó `continue-on-error`. | Cancelar obsoletos del mismo PR; fallos explícitos. | 🟢 Cumple. |
| Validación remota de CI y protección de ramas | No se hizo push ni se ejecutó CI remoto en esta tarea; la configuración de checks obligatorios en GitHub no es verificable localmente. | No afirmar éxito remoto sin observarlo; checks obligatorios según configuración remota. | 🟡 Documentado con comprobación remota pendiente. |
| Timeouts | Backend integración: `testTimeout: 30_000`, `hookTimeout: 60_000`, `fileParallelism: false`. Configuraciones unitarias y frontend sin timeouts explícitos (Vitest por defecto). Runner: presupuesto global con reserva de limpieza de 8 s. CI: job calidad 15 min, job integración 10 min, paso integración 4 min. | Tabla orientativa inicial 5/5/10/10/15/30 s; excepciones justificadas; no tocar configuraciones en tarea documental. | 🟠 Discrepancia de configuración: 30 s se aplica genéricamente a toda integración backend y 60 s a hooks, y frontend no tiene timeout explícito por categoría. Pendiente de revisión autorizada; no se modificó. |
| Reintentos | Sin `retry` explícito en configuraciones Vitest; valor por defecto 0. Sin reintentos en runner ni en workflow. | `retry: 0` preferido; corregir causa raíz. | 🟢 Cumple. |
| Descubrimiento y entornos | Backend unitario excluye `tests/integration/**`; integración backend usa `tests/integration/**/*.test.ts`; frontend separa `tests/`, `tests/components/` y `tests/integration` mediante scripts; componentes usan anotación por archivo `// @vitest-environment happy-dom`; entorno Node por defecto. | Clasificación por frontera real, discovery explícito y Node por defecto. | 🟢 Cumple. |
| Seguridad PostgreSQL | `safety.mjs` exige `CYBERSIM_TEST_DATABASE_URL` explícita, `postgresql:`, loopback `127.0.0.1`/`localhost`, puerto `>=1024` y base `cybersim_test_*`. El runner usa Docker desechable si falta la URL, vacía variables externas y usa `.env` vacío. El guard no puede demostrar por sí solo que un loopback no esté redirigido. | Base aislada, sin fallback a producción, fallo explícito si falta base válida. | 🟢 Implementación existente cumple la comprobación de forma/destino; mantener configuración explícita e infraestructura controlada. |
| Presupuesto de integración | `HARD_BUDGET_MS = 180_000`, `TARGET_MS = 120_000`; `INTEGRATION_BUDGET_MS` se limita al máximo; `provisionMs` se mide antes del inicio del presupuesto y las fases internas se cronometran; `summary.json` se conserva. | Límite 180 s, objetivo habitual <120 s, no ocultar preparación interna. | 🟢 Cumple; conservar. |
| Cobertura | Proveedor v8 por workspace; frontend incluye `src/**/*.{ts,tsx}` y excluye `d.ts`; backend/packages incluyen `src/**/*.ts` y excluyen generados/`d.ts`; sin `thresholds` observados. `pnpm coverage` ejecuta `pnpm -r run coverage`. | Sin porcentajes arbitrarios, reportes representativos por workspace. | 🟢 Cumple; la agregación global y umbrales no están impuestos. |
| Comprobación de tipos de pruebas | `apps/backend/tsconfig.json` y `tsconfig.scripts.json` excluyen `tests`; `packages/*/tsconfig.json` excluyen `tests`; `apps/frontend/tsconfig.tests.json` incluye `tests/components` y `tests/integration`, pero no incluye los `tests/*.test.ts` de la raíz del frontend. | Las validaciones de typecheck deben ser coherentes con el alcance del cambio. | 🟠 Observación: la comprobación de tipos no cubre todos los archivos de prueba; pendiente de decisión y corrección autorizada. |
| Tests manuales heredados | `tests/concurrencia/*.mjs` y `tests/scripts/*.tests.ps1` existen en la raíz pero no están conectados a los scripts `pnpm test*` ni a CI. Los de concurrencia requieren API/cuentas de prueba. | No presentar scripts manuales como suite automatizada. | 🟢 Documentado como manual/heredado; no se ejecutó ni modificó. |
| Histórico E2E en documentación | Documentos históricos (`docs/architecture/revision-del-sistema.md`, fichas de ejercicios, ADRs y secciones desplegables de `pruebas-y-calidad.md`) conservan menciones a E2E como evidencia histórica. | No eliminar registros históricos; no presentarlos como estrategia vigente. | 🟢 Conservados con contexto histórico; la guía normativa y los índices actualizados dirigen a la estrategia sin E2E. |
| Referencias obsoletas corregidas en esta tarea | `DEVELOPMENT.md` afirmaba que la suite de integración «se ejecuta fuera de GitHub Actions» y hablaba de pruebas de «navegador»; `docs/guides/implementar-ejercicios-investigados.md` apuntaba a `apps/frontend/tests/integration/simulacion.spec.ts`, archivo retirado. | Documentación vigente coherente con la implementación. | 🟢 Corregidos los enlaces/afirmaciones contradictorios; se conserva el resto de información útil. |
| Cifras de pruebas y mediciones actuales | No se re-ejecutaron ni re-midieron suites en esta tarea documental; por tanto no se afirma un total actual de casos ni un tiempo actual de integración. | No inventar mediciones; línea base histórica solo como referencia. | 🟡 Comprobación de cifras actuales pendiente si se requiere publicarlas. |

### 56.3 Aplicación de la normativa

Las discrepancias registradas **NO** autorizan cambios automáticos en el código, las pruebas, las configuraciones ni el workflow durante tareas documentales. La normativa **DEBE** aplicarse a futuras modificaciones y a correcciones expresamente autorizadas.

