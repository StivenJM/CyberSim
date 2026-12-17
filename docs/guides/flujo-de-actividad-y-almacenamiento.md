# Flujo de actividad, anotaciones y almacenamiento del estudiante

**Estado:** guía operativa y técnica de la implementación vigente (revisión documental del 2026-12-14).  
**Alcance:** persistencia del intento de registro de actividad, anotaciones, borradores, diagnóstico, entrega, ledger de evidencia de casos investigados (`intento_evidencia`) y sincronización navegador–backend.  
**Objetivo de reutilización:** servir de contrato de referencia para los niveles y ejercicios futuros de CyberSim, de modo que todos reutilicen el mismo flujo y no creen almacenes o protocolos paralelos.

> Esta guía describe **cómo funciona realmente el repositorio** después de la corrección server-first. Las reglas de testing y validación están en el [estándar oficial de testing](estandar-de-testing.md). Los detalles de dominio de la evidencia y de la evaluación están en la [arquitectura del registro de actividad y anotaciones](../architecture/registro-actividad-y-anotaciones.md) y en el [ciclo de intento y evidencia](../architecture/intento-evidencia.md); esta guía los enlaza y concreta el flujo de almacenamiento extremo a extremo.

## Índice

1. [Propósito, alcance y principios](#1-propósito-alcance-y-principios)
2. [Mapa de componentes y conceptos](#2-mapa-de-componentes-y-conceptos)
3. [Contrato server-first de inicialización](#3-contrato-server-first-de-inicialización)
4. [Identidad, sesión y claves de almacenamiento local](#4-identidad-sesión-y-claves-de-almacenamiento-local)
5. [Modelo de datos en PostgreSQL](#5-modelo-de-datos-en-postgresql)
6. [Arranque y ciclo de vida de `ActivityRegistryProvider`](#6-arranque-y-ciclo-de-vida-de-activityregistryprovider)
7. [`ActivityStorage`, eventos y cola de operaciones](#7-activitystorage-eventos-y-cola-de-operaciones)
8. [Anotaciones, borradores y revisiones](#8-anotaciones-borradores-y-revisiones)
9. [Diagnóstico, entrega y exportación](#9-diagnóstico-entrega-y-exportación)
10. [Ledger de evidencia del caso](#10-ledger-de-evidencia-del-caso)
11. [Almacenes locales de casos (`caseProgress`)](#11-almacenes-locales-de-casos-caseprogress)
12. [Sincronización, idempotencia y resolución de conflictos](#12-sincronización-idempotencia-y-resolución-de-conflictos)
13. [Referencia HTTP de endpoints](#13-referencia-http-de-endpoints)
14. [Estados, bloqueos y mensajes de interfaz](#14-estados-bloqueos-y-mensajes-de-interfaz)
15. [Pruebas y verificación del flujo](#15-pruebas-y-verificación-del-flujo)
16. [Cómo reutilizar el flujo en nuevos niveles o ejercicios](#16-cómo-reutilizar-el-flujo-en-nuevos-niveles-o-ejercicios)
17. [Limitaciones, riesgos y mantenimiento](#17-limitaciones-riesgos-y-mantenimiento)
18. [Mapa de archivos y referencias](#18-mapa-de-archivos-y-referencias)

---

## 1. Propósito, alcance y principios

CyberSim registra la actividad del estudiante en **dos agregados relacionados pero distintos**:

- El **registro de actividad** (`registro_intento` y sus tablas `registro_*`): intento de práctica/evaluación, sesiones de uso, eventos observables, notas y revisiones, borradores, diagnósticos narrativos, entrega congelada, recibos idempotentes, artefactos y exportaciones.
- El **ledger de evidencia del caso investigado** (`intento_evidencia`): registro evaluativo de un caso (`cwe-321-andinapay`, `cwe-89-bibliotecaviva`, `cwe-434-talentoandino`, `cwe-306-andeanlogix`, `cwe-502-nubeandina`), con sus revisiones, operaciones, diagnósticos, pruebas, ayudas y `caseEvidence` (snapshots, recibos y checkpoints de productos).

Principios que **DEBEN** conservarse al extender o reutilizar el flujo:

1. **El servidor es la fuente de verdad.** El estado confirmado de un intento, sus notas, diagnósticos, entregas y evidencias solo existe como verdadero después de que el backend lo persiste y devuelve un recibo o snapshot revisado.
2. **La copia local es caché y cola de recuperación, nunca autoridad inicial.** Al arrancar, el navegador consulta primero al servidor; los datos locales antiguos se ignoran y se reemplazan por la respuesta del servidor o por un estado inicial limpio si el servidor no tiene intento/evidencia. La única excepción son los almacenes usados sin confirmación del servidor en pruebas unitarias locales (`requireServerConfirmation: false`), que no son el flujo de producción.
3. **Los productos se confirman con el servidor.** Diagnóstico, entrega técnica, informe final y cierres solo se muestran como confirmados tras un recibo del servidor. La UI puede mostrar estado optimista mientras la petición está en vuelo, pero no debe presentar como confirmado un producto que no tiene recibo.
4. **Idempotencia explícita.** Las operaciones que pueden reintentarse llevan `operationId`; los eventos llevan `eventId` estable; las escrituras concurrentes usan revisión esperada (`expectedRevision`, `expectedCaseRevision`) o secuencia CAS.
5. **Aislamiento por intento y por cuenta.** Los datos locales se filtran por `attemptId`; los eventos, operaciones y borradores de un intento no se mezclan con otro. El servidor autentica al estudiante desde el JWT y nunca confía en un `id_estudiante` enviado por el cliente.
6. **Trazabilidad sin secretos.** El registro conserva actuaciones observables y declaraciones; no guarda contraseñas, tokens reales, cookies, prompts internos ni soluciones ocultas.
7. **Contratos compartidos.** Los tipos de eventos, referencias de recursos, checkpoints y snapshots de evidencia se definen en `@cybersim/scenario-contract`; las reglas de dominio de cada caso viven en `@cybersim/exercises`; el agregado del ledger vive en `@cybersim/attempt-ledger`.

## 2. Mapa de componentes y conceptos

### 2.1 Componentes

```mermaid
flowchart LR
    subgraph Browser["Navegador (por estudiante y navegador)"]
        UI["Componentes React\n(Partida, escritorio, bitácora, anotaciones)"]
        ARP["ActivityRegistryProvider\nestado React + bootstrap + flush"]
        AS["ActivityStorage\nIndexedDB cybersim-activity"]
        CS["Case stores\ncaseProgress.ts\nlocalStorage cybersim:<caso>:<estudiante>..."]
        CSC["CaseSubmissionClient\ncliente HTTP del ledger de caso"]
        LS["localStorage\nuser, authToken, intento/curso/modalidad,\nsecuencias de sesión"]
        SS["sessionStorage\nsessionId por intento"]
    end
    subgraph Backend["Backend Express"]
        AC["ActivityController\n/registro"]
        ARS["ActivityRegistryService"]
        PRR["PrismaRegistryRepository"]
        ATC["AttemptController\n/attempts"]
        CEC["CaseEvidenceController\n/attempts/:id/case-evidence"]
        ASV["AttemptService\n@cybersim/attempt-ledger"]
        PAS["PrismaAttemptStore"]
    end
    subgraph DB["PostgreSQL"]
        REG["registro_intento\nregistro_sesion_uso\nregistro_evento\nregistro_nota / revision\nregistro_borrador\nregistro_diagnostico\nregistro_entrega\nregistro_artefacto\nregistro_operacion\nregistro_exportacion"]
        LED["intento_evidencia\n(AttemptRecord JSON + sequence CAS)"]
        SCN["escenario / revision_escenario"]
    end
    UI --> ARP
    UI --> CS
    ARP --> AS
    ARP --> LS
    ARP --> SS
    ARP --> AC
    CS --> LS
    CS --> CSC
    AC --> ARS --> PRR --> REG
    ARS -. comprueba revisión .-> SCN
    CSC --> CEC
    CSC --> ATC
    CEC --> ASV --> PAS --> LED
    ARS --> LED
```

### 2.2 Conceptos y autoridades

| Concepto | Dónde vive | Autoridad | Observación |
|---|---|---|---|
| Intento de registro | `registro_intento` | Servidor | Identidad del intento para actividad; `id_intento_ledger` lo vincula al ledger del caso. |
| Sesión de escritura | `registro_sesion_uso` | Servidor | Fencing por `generation`, lease de 90 s renovada por heartbeat. |
| Evento observable | `registro_evento` | Servidor | Catálogo cerrado en `@cybersim/scenario-contract`; append-only con secuencia por sesión. |
| Nota y revisión | `registro_nota`, `registro_nota_revision` | Servidor | Texto, tipo (`observation`/`action`), refs de recurso, autor `student`, revisión inmutable. |
| Borrador de anotación | `registro_borrador` + IndexedDB | Cliente + servidor | Recuperación last-write-wins; no es una nota presentada. |
| Diagnóstico de actividad | `registro_diagnostico` | Servidor | `initial`, `amendment`, `explanation`; no sustituye el diagnóstico sellado del ledger. |
| Entrega de actividad | `registro_entrega` | Servidor | Snapshot inmutable del intento, hash, corte de secuencia y límites. |
| Intento de evidencia del caso | `intento_evidencia` | Servidor | `AttemptRecord` completo en JSON + columnas desnormalizadas; `sequence` es CAS. |
| Snapshot de evidencia del caso | `intento_evidencia.record.caseEvidence` | Servidor | `revision`, `snapshot`, `contentHash`, `storedAt`, `receipts`, `checkpoints`. |
| Operación idempotente | `registro_operacion` (registro) / `record.operations` (ledger) | Servidor | Misma `operationId` + mismo payload devuelve `replayed`; distinto payload `409`. |
| Referencia de recurso | JSON en eventos/notas/diagnóstico | Contrato compartido | `resourceId` estable, `resourceKind`, `scenarioRevisionId`, opcional `parentResourceId`, `artifactVersion`, `label`, `locator`. |

## 3. Contrato server-first de inicialización

Esta sección es la regla principal para niveles futuros y para entender por qué ya no se muestra actividad vieja del navegador cuando la base del servidor está vacía.

### 3.1 Regla de arranque

Siempre que el frontend inicia un escenario con un estudiante autenticado:

1. **No se usa `localStorage` para decidir el intento activo.** El proveedor no lee un `savedAttempt` ni una `creationKey` local para continuar; consulta primero `GET /registro/`.
2. **Se elige el intento del servidor para el escenario.** La lista devuelta por el servidor viene ordenada por `created_at DESC`; se selecciona la primera coincidencia de `scenarioSlug`.
3. **Si el servidor devuelve un intento**, se pide `GET /registro/:attemptId` para obtener el registro completo (incluidas `creationKey`, `courseId`, `modality`, `status` y `caseId`) y se sobrescriben las referencias locales con esos valores.
4. **Si el servidor no devuelve intento**, se crea uno nuevo con `POST /registro/` usando la revisión de escenario del frontend. Antes de continuar se descarta la cola local del intento antiguo.
5. **Se limpia la cola local del intento anterior y del intento resuelto.** `ActivityStorage.clearAttempt(attemptId)` borra eventos, operaciones y borradores de IndexedDB para esos intentos. Una cola local antigua no se reproduce antes de consultar al servidor ni compite con la lista de intentos del servidor.
6. **Después se abre la sesión de escritura y se cargan los datos del servidor.** Notas (`GET /:attemptId/notes?includeArchived=1`), primeros eventos (`GET /:attemptId/events?limit=50`) y diagnósticos (`GET /:attemptId/diagnosis`) se piden al servidor y reemplazan el estado React.
7. **Los almacenes de caso arrancan vacíos si se usan con confirmación del servidor.** `createCaseStore`/equivalentes de los cinco casos devuelven un snapshot normalizado vacío mientras `persistence.status === 'initializing'`; no hidratan desde `localStorage`. Al conectar, `connect()` consulta `GET /registro/:activityId` y `GET /attempts/:ledgerId`; si el servidor tiene `caseEvidence`, se adopta y sobrescribe la copia local; si no tiene, se guarda un snapshot limpio con estado `synchronized`.

### 3.2 Diagrama de secuencia de arranque

```mermaid
sequenceDiagram
    autonumber
    participant UI as Usuario/UI
    participant ARP as ActivityRegistryProvider
    participant AS as ActivityStorage (IndexedDB)
    participant API as Backend /registro
    participant CS as Case store (localStorage)
    participant CSC as CaseSubmissionClient
    participant LED as Backend /attempts

    UI->>ARP: montar escenario autenticado
    ARP->>ARP: leer studentId de localStorage.user y scenarioMeta
    ARP->>AS: open(cybersim-activity)
    ARP->>API: GET /registro/ (lista de intentos del estudiante)
    alt existe intento para scenarioSlug
        API-->>ARP: attempts[] ordenados por created_at DESC
        ARP->>API: GET /registro/:attemptId
        API-->>ARP: ActivityAttempt completo
    else no existe intento
        ARP->>API: POST /registro/ {creationKey, scenarioSlug, scenarioRevisionId, scenarioContentHash, caseId, modality, courseId, versiones}
        API-->>ARP: 201/200 ActivityAttempt (replayed si creationKey existía)
    end
    ARP->>AS: clearAttempt(intentoLocalAnterior)
    ARP->>AS: clearAttempt(intentoDelServidor)
    ARP->>ARP: sobrescribir localStorage attempt/modality/creation/course
    ARP->>API: POST /registro/:attemptId/sessions {sessionId, clientKind:web}
    API-->>ARP: attempt, session{id,generation}, lastClientSequence
    ARP->>API: GET /registro/:attemptId/notes?includeArchived=1 + events + diagnosis
    API-->>ARP: datos confirmados del servidor
    ARP->>CS: montar caso (lectura local ignorada con requireServerConfirmation)
    CS->>CSC: connect(client, activityAttemptId)
    CSC->>API: GET /registro/:activityAttemptId
    API-->>CSC: intento con/sin ledgerAttemptId
    alt sin ledgerAttemptId
        CSC->>LED: POST /attempts {caseId, versions, practice, requestedAttemptId}
        LED-->>CSC: AttemptRecord inicial
        CSC->>API: POST /registro/:activityAttemptId/link-ledger {ledgerAttemptId}
        API-->>CSC: registro_intento enlazado
    end
    CSC->>LED: GET /attempts/:ledgerId
    LED-->>CSC: AttemptRecord con/sin caseEvidence
    alt servidor devuelve caseEvidence
        CS->>CS: adopt(evidence): snapshot del servidor sobrescribe localStorage
    else servidor no devuelve caseEvidence
        CS->>CS: guardar snapshot limpio normalizado, status synchronized
    end
```

### 3.3 Consecuencias observables

- Si el estudiante tenía datos en el navegador pero la base se reinició, la UI muestra el estado limpio del servidor, no las fases antiguas. La única copia local que puede seguir existiendo es la de llaves no usadas por la clave actual del caso, y las llaves de intento que se sobrescriben en el arranque; no se leen como estado inicial.
- Si el servidor responde `SCENARIO_REVISION_NOT_FOUND` (422) porque la revisión del escenario del frontend no está en `revision_escenario`, el arranque falla antes de crear el intento. La causa operativa es que el servicio de migración/sincronización (`db:sync-scenarios`) ejecutó con una imagen/código anterior al frontend actual o que el catálogo no se sincronizó; se corrige reconstruyendo la imagen de `migrate`/`tools` y ejecutando la sincronización con el código vigente. No se debe resolver limpiando solo el navegador.
- Si el servidor responde `SCENARIO_REVISION_MISMATCH` (409), el `scenarioContentHash` enviado no coincide con el `content_hash` de la revisión encontrada para el slug.

### 3.4 Flujo de producto en AndinaPay/Biblioteca Viva y otros casos

Después de la inicialización server-first:

- Las ediciones de formularios y borradores actualizan el snapshot en memoria y en la copia local de sesión; el efecto de persistencia (`*Persistence.tsx`) programa `store.synchronize()`.
- Los checkpoints `diagnosis`, `technical` y `report` usan `submit()` y solo se adoptan cuando el servidor devuelve el recibo y el snapshot revisado (`requireServerConfirmation: true`).
- En el siguiente arranque, cualquier borrador o solicitud local no confirmada se considera obsoleto: se ignora y se limpia la cola del intento antes de cargar la verdad del servidor.

## 4. Identidad, sesión y claves de almacenamiento local

### 4.1 Identidad y autenticación

- Al iniciar sesión, el frontend guarda `authToken` y el objeto `user` (JSON) en `localStorage`.
- Para el registro de actividad se usa `user.id_estudiante` como `studentId` (`readStudentId()` en `ActivityRegistryProvider.tsx`). Si no es un número, el registro queda `blocked`.
- Las peticiones a `/registro/...`, `/attempts/...` y `/attempts/:attemptId/case-evidence` llevan `Authorization: Bearer <authToken>`.
- El backend resuelve la identidad exclusivamente desde el JWT (`authMiddleware`), comprueba `request.user.role === 'estudiante'` con `requireEstudiante` en las rutas de estudiante y usa `id_usuario_auth` únicamente para derivar el seudónimo del ledger (`attemptPseudonym`). Los endpoints de docente exigen `role === 'profesor'` y propiedad del curso.
- Si una petición devuelve `401`, el proveedor marca `auth-required`, detiene el flush y llama a `requireSignIn`; no borra la cola local. `403` bloquea sin crear otro intento; un `404` confirmado de intento se maneja como intento inexistente y deja el aviso correspondiente.
- `CaseSubmissionClient` usa `localStorage.authToken` capturado al construir el cliente; si el token cambia, el cliente devuelve `null` y las operaciones posteriores lanzan `AUTH_REQUIRED` para no mezclar sesiones.

### 4.2 Claves de `localStorage`

Todas las claves de registro de actividad usan el prefijo `cybersim:registro:<id-estudiante>:`:

| Clave | Contenido | Quién la escribe |
|---|---|---|
| `cybersim:registro:<student>:attempt:<slug>` | ID del intento activo | `ActivityRegistryProvider` tras resolver el intento del servidor. |
| `cybersim:registro:<student>:creation:<slug>` | `creationKey` del intento (servidor o por defecto `v1:<student>:<slug>`) | Proveedor tras crear/adoptar intento. |
| `cybersim:registro:<student>:course:<slug>` | ID de curso seleccionado, o cadena vacía si el intento no tiene curso | Proveedor; se sobrescribe con `courseId` del servidor. |
| `cybersim:registro:<student>:modality:<slug>` | `evaluation` o `practice` | Proveedor; se sobrescribe con el servidor. |
| `cybersim:registro:seq:<sessionId>` | Siguiente `clientSequence` local de la sesión | `bumpClientSequence` en el proveedor. |
| `cybersim:registro:session:<attemptId>` (en `sessionStorage`) | `sessionId` de la sesión de escritura actual | Proveedor en `openSession`. |
| `user`, `authToken` | Identidad y JWT del login | Módulo de autenticación existente. |

### 4.3 Claves de los almacenes de caso

Los cinco almacenes de caso usan `localStorage` con una clave base y claves auxiliares:

| Caso | Factory de store | Clave base | `caseId` de ledger | Prefijo de ledger local |
|---|---|---|---|---|
| AndinaPay | `andinaPayStore()` / `createCaseStore` | `cybersim:andinapay:<student>:case` | `cwe-321-andinapay` | `cybersim:andinapay` |
| Biblioteca Viva | `bibliotecaVivaStore(scenarioRevision)` / `createBibliotecaVivaStore` | `cybersim:bibliotecaviva:<student>:<scenarioRevision>:case` | `cwe-89-bibliotecaviva` | `cybersim:bibliotecaviva` |
| Talento Andino | `talentoAndinoStore(scenarioRevision)` / `createTalentoAndinoStore` | `cybersim:talentoandino:<student>:<scenarioRevision>:case` | `cwe-434-talentoandino` | `cybersim:talentoandino` |
| AndeanLogix | `andeanLogixStore(scenarioRevision)` / `createAndeanLogixStore` | `cybersim:andeanlogix:<student>:<scenarioRevision>:case` | `cwe-306-andeanlogix` | `cybersim:andeanlogix` |
| Nube Andina | `nubeAndinaStore(scenarioRevision)` / `createNubeAndinaStore` | `cybersim:nubeandina:<student>:<scenarioRevision>:case` | `cwe-502-nubeandina` | `cybersim:nubeandina` |

`scenarioRevision` se obtiene con `scenarioRevisionId(escenario)` en `activity-registry/core/resources.ts`: usa `escenario.contentHash` si existe o `slug@revision` como fallback.

Claves auxiliares por caso:

- `<claveBase>:notice` (solo AndinaPay): `1`/`0` para lectura del aviso.
- `<claveBase>:pending:<ledgerAttemptId>`: solicitud pendiente serializada de evidencia (`operationId`, `checkpoint`, `expectedCaseRevision`, `snapshot`) o `'null'` cuando se libera.
- `<claveBase>:legacy-backup`: respaldo que puede crear la lógica heredada cuando encuentra un snapshot local antiguo con productos sellados y el servidor no tiene evidencia.
- `<claveBase>:archive:<activityAttemptId>`: archivo de snapshot si cambia el intento de actividad en el flujo heredado no-server-first.
- `<claveBase>:conflict-backup:<timestamp>`: respaldo antes de `restoreServerCopy`.
- `<prefijo>:activity:<activityAttemptId>:ledger`: ID del intento de ledger asociado a un intento de actividad, resuelto por `CaseSubmissionClient`.

### 4.4 `sessionStorage` e IndexedDB

- `sessionStorage` `cybersim:registro:session:<attemptId>` guarda el `sessionId` para reanudar en la misma pestaña.
- IndexedDB `cybersim-activity`, versión 1, contiene los object stores `events`, `operations`, `drafts`, `meta` y `dead`. Las claves primarias son `id` salvo `drafts` y `meta`, que usan `key`.
- Si IndexedDB no está disponible, `ActivityStorage.open()` devuelve una instancia en memoria (`durable = false`) y el proveedor avisa; en modalidad `evaluation` `canWrite` exige `storageDurable`, por lo que se bloquea el guardado de evaluación en lugar de fingir persistencia. En `practice` se permite continuar en memoria.

## 5. Modelo de datos en PostgreSQL

### 5.1 Relación entre escenario, intento de registro y ledger

```mermaid
erDiagram
    escenario ||--o{ revision_escenario : publica
    estudiante ||--o{ registro_intento : posee
    curso ||--o{ registro_intento : agrupa
    revision_escenario ||--o{ registro_intento : fija_revision
    registro_intento ||--o{ registro_sesion_uso : tiene
    registro_intento ||--o{ registro_evento : registra
    registro_intento ||--o{ registro_nota : guarda
    registro_nota ||--o{ registro_nota_revision : versiona
    registro_intento ||--o{ registro_borrador : conserva
    registro_intento ||--o{ registro_diagnostico : sella
    registro_intento ||--o| registro_entrega : congela
    registro_intento ||--o{ registro_artefacto : adjunta
    registro_intento ||--o{ registro_operacion : idempotencia
    registro_intento ||--o{ registro_exportacion : audita
    registro_intento ||--o| intento_evidencia : vincula_ledger
    profesor ||--o{ registro_exportacion : solicita
```

### 5.2 Tablas del registro de actividad

| Tabla | Campos relevantes | Reglas e índices |
|---|---|---|
| `registro_intento` | `id` UUID, `id_estudiante`, `id_curso`, `slug_escenario`, `id_revision_escenario`, `revision_escenario_numero`, `content_hash_escenario`, `case_id`, `id_intento_ledger` único, `id_progreso` único, `modalidad`, `estado`, `previous_attempt_id`, `creation_key`, `app_version`, `instrumentation_version`, `contract_version`, `storage_version`, `writer_generation`, `writer_session_id`, `lease_expires_at`, `created_at`, `updated_at`, `finalized_at`, `delivered_at`, `abandoned_at`. | Único `(id_estudiante, creation_key)` (`registro_intento_creacion_key`); índices por estudiante/curso/fecha, curso/estado y escenario/fecha. FKs a estudiante, curso, revisión y progreso. |
| `registro_sesion_uso` | `id`, `attempt_id`, `generation`, `status`, `opened_at`, `last_seen_at`, `lease_expires_at`, `closed_at`, `client_kind`, `user_agent_hash`. | Único `(attempt_id, generation)`; FK a `registro_intento` con `ON DELETE CASCADE`. |
| `registro_evento` | `event_id`, `attempt_id`, `session_id`, `client_sequence`, `server_sequence` autoincremental único, `type`, `schema_version`, `resource_refs` JSON, `correlation_id`, `occurred_at_client`, `elapsed_monotonic_ms`, `received_at_server`, `actor_role`, `origin`, `outcome`, `phase_id`, `payload` JSON, `late`. | Único `(session_id, client_sequence)`; índices por intento/secuencia, intento/tiempo y `event_id`. FK a intento y sesión (`ON DELETE RESTRICT` en sesión). |
| `registro_nota` | `id` UUID, `attempt_id`, `scope_key`, `title`, `state` (`active`/`archived`), `current_revision`, `created_at`, `updated_at`, `archived_at`. | Índice por intento/estado/actualización; FK al intento con cascada. |
| `registro_nota_revision` | `id`, `note_id`, `attempt_id`, `revision`, `text`, `note_type` (`observation`/`action`), `resource_refs` JSON, `author_role`, `operation_id`, `client_created_at`, `created_at_server`, `previous_revision`, `context` JSON. | Único `(note_id, revision)` y `(attempt_id, operation_id)`; FK a nota e intento. Revisiones inmutables. |
| `registro_borrador` | `id`, `attempt_id`, `scope_key`, `text`, `note_type`, `resource_refs`, `version`, `created_at`, `updated_at`. | Único `(attempt_id, scope_key)`; `upsert` por scope; se borran al confirmar entrega. |
| `registro_diagnostico` | `id`, `attempt_id`, `kind` (`initial`/`amendment`/`explanation`), `revision`, `text`, `cited_refs`, `context`, `operation_id`, `sealed_at_server`, `previous_diagnosis_id`. | Único `(attempt_id, kind, revision)` y `(attempt_id, operation_id)`. |
| `registro_entrega` | `id`, `attempt_id` único, `delivered_at_server`, `snapshot_version`, `snapshot` JSON, `content_hash`, `cutoff_server_sequence`, `receipt` JSON, `limites` JSON. | Una entrega por intento; snapshot inmutable; FK al intento. |
| `registro_operacion` | `id`, `attempt_id`, `operation_id`, `kind`, `request_hash`, `result` JSON, `created_at`. | Único `(attempt_id, operation_id)`; recibo idempotente de notas, diagnóstico, entrega y estados de nota. |
| `registro_artefacto` | `id`, `attempt_id`, `kind`, `content_hash`, `content` JSON, `created_at`. | Artefactos persistidos; índice intento/fecha. |
| `registro_exportacion` | `id`, `attempt_id`, `id_profesor`, `export_kind`, `generated_at`, `cutoff` JSON, `content_hash`. | Auditoría de exportaciones docentes; índices por intento/fecha y profesor/fecha. |

### 5.3 Ledger `intento_evidencia`

`intento_evidencia` guarda el `AttemptRecord` completo en `record` JSON y columnas desnormalizadas para consulta y CAS:

- `id_intento` (PK, `attemptId` del ledger).
- `actor_pseudonym` (seudónimo del usuario autenticado; nunca identidad directa).
- `case_id`, `schema_version`, `sequence` (token de compare-and-swap), `status` (`in-progress`, `paused`, `delivered`, `technical-incident`, `practice`), `content_hash`.
- `record` JSON validado con `validateAttemptRecord`.
- `created_at`, `updated_at`; índice por `actor_pseudonym`.

El vínculo entre ambos agregados es `registro_intento.id_intento_ledger` (único). No se asocia por nombre, fecha ni posición: al enlazar se valida que el seudónimo del actor coincida con el del ledger, que `caseId` coincida si el registro lo declara y que el intento de ledger no esté ya vinculado a otro registro.

### 5.4 Revisión de escenario y sincronización

- El frontend compila los manifiestos de escenario (`apps/frontend/src/data/escenarios/escenario*.ts`) mediante `defineScenario`/`createScenarioManifest`, que calcula `contentHash` estable (SHA-256 de JSON estable en `@cybersim/scenario-contract`).
- El arranque de Docker ejecuta `infra/db-init.mjs`, que sigue `startupScripts(SEED_DEMO_DATA)` de `infra/seed-policy.mjs`: siempre `migrate:deploy` y `db:sync-scenarios`; añade `db:seed` solo con `SEED_DEMO_DATA=true` (el compose de desarrollo lo activa con cuentas demo).
- `apps/backend/scripts/sync-scenarios.ts` importa los manifiestos publicados desde `apps/frontend/src/data/escenarios`, valida `validateScenarioEnvelope` y `verifyScenarioContentHash`, y para cada escenario hace upsert de `escenario` y de `revision_escenario`:
  - la clave es `(id_escenario, numero)` donde `numero = manifest.revision`;
  - si ya existe la misma revisión con otro `content_hash`, **falla** con el error de revisión inmutable: se debe incrementar la revisión del manifiesto;
  - archiva otras revisiones `published` anteriores y deja la actual `published` con `manifest`, `content_hash`, versiones, seed y `publicado_en`.
- `POST /registro/` valida que `scenarioRevisionId` exista en `revision_escenario` para el slug: si no existe devuelve `422 SCENARIO_REVISION_NOT_FOUND`; si `scenarioContentHash` no coincide con el `content_hash` devuelve `409 SCENARIO_REVISION_MISMATCH`.

## 6. Arranque y ciclo de vida de `ActivityRegistryProvider`

Archivo principal: `apps/frontend/src/visual/features/activity-registry/ActivityRegistryProvider.tsx`.

### 6.1 Estado React y contexto

El proveedor expone un contexto `ActivityRegistry` con:

- `status`, `ready`, `attemptId`, `scenarioSlug`, `modality`.
- `syncState`, `pendingCount`, `storageDurable`, `storageWarning`, `requiresWriterRecovery`, `error`.
- `courses`, `notes`, `activity`, `activityCursor`, `diagnosis`, `delivery`.
- `annotation`, `annotationMode`, `bitacoraOpen`.
- Operaciones: `record`, `openAnnotation`, `openGeneralAnnotation`, `openNote`, `updateAnnotationText`, `updateAnnotationType`, `saveAnnotation`, `closeAnnotation`, `refreshNotes`, `refreshActivity`, `loadMoreActivity`, `refreshDiagnosis`, `saveDiagnosis`, `prepareDelivery`, `confirmDelivery`, `linkLedgerAttempt`, `continueHere`, `requireSignIn`, `retry`, `selectCourse`, `startPractice`, `downloadOwn`.

Estado inicial: `registryStatus = 'initializing'`, `syncState = 'pending'`, `readOnly = false`. Si no hay `studentId` numérico o escenario, `bootstrap()` pone `blocked` y devuelve el contexto sin hijos operativos.

### 6.2 `bootstrap()` paso a paso

1. **Comprobaciones iniciales:** `studentId` y `scenarioMeta` (`slug`, `revisionId`, `contentHash`, `caseId`); si faltan, `status = blocked`.
2. **Abrir almacenamiento local:** `ActivityStorage.open(String(studentId))`; guarda `storageRef`; actualiza `storageDurable`; si no es durable muestra `storageWarning`.
3. **Leer solo preferencias de curso/modalidad:** lee `storedCourse` y `storedModality` de `localStorage` como pistas para el caso de crear un intento nuevo. No lee `attempt` ni `creationKey` locales; la `creationKey` por defecto es `v1:<studentId>:<slug>`.
4. **Consultar intentos del servidor:** `GET /registro/` a través de `registryRequest('/')`. El backend devuelve `{ status:'ok', attempts: TeacherAttemptSummary[] }` con `attemptId`, `studentId`, `courseId`, `scenarioSlug`, `status`, `modality`, `createdAt`, `deliveredAt`, `hasRegister`, ordenados por `created_at DESC`.
5. **Resolver intento:**
   - Si hay coincidencia de `scenarioSlug`: `GET /registro/:attemptId` para obtener el `ActivityAttempt` completo.
   - Si no: `writeStored(creation:slug, 'v1:...')` y `POST /registro/` con:
     ```json
     {
       "creationKey": "v1:<studentId>:<slug>",
       "scenarioSlug": "...",
       "scenarioRevisionId": "<contentHash del escenario>",
       "scenarioContentHash": "<contentHash del escenario>",
       "caseId": "...",
       "modality": "evaluation|practice",
       "courseId": 1,
       "appVersion": "5.0.0",
       "instrumentationVersion": "activity-instrumentation-1",
       "storageVersion": 1
     }
     ```
     `createWithRecovery` maneja:
     - `403 COURSE_FORBIDDEN` con curso guardado: limpia `course:<slug>` y reintenta sin `courseId`;
     - `409 CREATION_CONFLICT`: usa `details.existingAttemptId` si es string y hace `GET /registro/:existingId`;
     - `409 COURSE_SELECTION_REQUIRED` / `409 COURSE_REQUIRED_FOR_EVALUATION`: guarda `details.courses`, pone `status = 'course-selection'` y devuelve `null` para esperar selección;
     - cualquier otro error se lanza al bloque `catch`.
6. **Limpiar colas locales y sobrescribir referencias:** obtiene `previousAttemptId` de `localStorage` antes de sobrescribir; construye un conjunto con `previousAttemptId` y `created.id`; llama `storage.clearAttempt(id)` por cada uno; fija `attemptRef.current = created.id`; escribe en `localStorage` `attempt`, `modality`, `creation` (o `creationKey` por defecto) y `course` (cadena vacía si `courseId` es nulo). También llama `setAttempt({ id, modality, manual:false })`.
7. **Intento terminal:** si `created.status` es `delivered` o `abandoned`, marca `readOnly = true`, `status = 'ready'`, carga notas/eventos/diagnóstico y `refreshPending()`; no abre sesión de escritura.
8. **Abrir sesión de escritura:**
   - clave `cybersim:registro:session:<attemptId>` en `sessionStorage`;
   - reutiliza el `sessionId` guardado o genera `randomId()`;
   - `POST /registro/:attemptId/sessions` con `{sessionId, clientKind:'web'}`;
   - si devuelve `409 SESSION_CLOSED` o `409 STALE_WRITER_SESSION`, genera un `sessionId` nuevo y reintenta una vez;
   - guarda `sessionRef = { id, generation }`, `sequenceFloorRef = lastClientSequence ?? 0`;
   - calcula `sequenceRef = initialClientSequence(storage, attemptId, sessionId, floor)`: máximo entre `floor + 1`, `localStorage['cybersim:registro:seq:<sessionId>']` y `max(clientSequence de eventos en cola para esa sesión) + 1`.
   - `setStatus('ready')`, carga notas (`?includeArchived=1`), eventos (`?limit=50`), diagnóstico; `refreshPending()`; `scheduleFlush(300)`.
   - Si `openSession` devuelve `409 WRITER_CONFLICT`: `requiresWriterRecovery = true`, `status = 'other-session'`; la UI ofrece «Continuar aquí» que usa `continueHere()` con `force:true`.
9. **Errores del bootstrap:**
   - `401`: `requireSignIn()`;
   - `403`: `status = 'blocked'`, mensaje de no acceso, no crea otro intento;
   - `404`: limpia `attempt:<slug>` y muestra «El intento ya no existe. Reintenta para crear uno nuevo.»;
   - otro error: `status = 'error'` con el mensaje recibido.

### 6.3 Sesión, heartbeat y eventos de ciclo

- Cada 30 s (`SESSION_LEASE_HEARTBEAT_MS`) mientras `status === 'ready'` se envía `POST /registro/:attemptId/sessions/:sessionId/heartbeat` con `{ generation }`. El servidor renueva `lease_expires_at` (90 s, `SESSION_LEASE_MS`). Un `401` pide reautenticación; un `409` pasa a `other-session`.
- `online` marca `syncState = 'pending'` y llama `flush()`; `offline` marca `offline`.
- `visibilitychange`: registra `tab.visibility.changed` con `{ state }` y, si queda `hidden`, llama `flush()`. `focus`/`blur` registran `window.focus.changed` con `{ state: 'focused'|'blurred' }`.
- `selectCourse(courseId)` guarda `course:<slug>` numérico, limpia cursos y reintenta bootstrap con `retryToken`.
- `startPractice()` guarda `modality:<slug> = 'practice'` y reintenta bootstrap.
- `downloadOwn()` llama a `downloadRegistryExport(attemptId)`, que hace `GET /registro/docente/:attemptId/export` con el token actual. El backend expone esa ruta con `requireProfesor` (`ActivityController.ts`) y `exportForTeacher`; no existe en el backend actual una ruta de exportación separada para estudiante. Se registra como discrepancia en [Limitaciones, riesgos y mantenimiento](#17-limitaciones-riesgos-y-mantenimiento).

### 6.4 Estados del proveedor

| Estado `RegistryStatus` | Significado |
|---|---|
| `initializing` | Resolviendo intento, sesión y datos del servidor. |
| `ready` | Sesión abierta y datos cargados; escritura permitida si `canWrite`. |
| `course-selection` | El servidor requiere elegir curso antes de crear intento. |
| `other-session` | `WRITER_CONFLICT`; otra pestaña/sesión posee el lease. |
| `auth-required` | Token ausente/expirado; cola local conservada pero sin envíos. |
| `blocked` | Sin permiso o almacenamiento local no durable en evaluación. |
| `error` | Error de bootstrap; se muestra mensaje y botón reintentar. |

`canWrite` es verdadero solo si `status === 'ready'`, hay intento, no es `readOnly`, no requiere recuperación de escritor y (`attempt.modality === 'practice'` o `storageDurable`).

## 7. `ActivityStorage`, eventos y cola de operaciones

Archivo: `apps/frontend/src/visual/features/activity-registry/core/storage.ts`.

### 7.1 Estructura de IndexedDB

- Base: `cybersim-activity`, versión `1`.
- Object stores:
  - `events` (keyPath `id`): `StoredEvent` `{ id, attemptId, event, createdAt }`.
  - `operations` (keyPath `id`): `StoredOperation` `{ id, attemptId, kind, body, createdAt }`.
  - `drafts` (keyPath `key`): `StoredDraft` `{ key, attemptId, scopeKey, text, noteType?, resourceRefs, updatedAt }`.
  - `meta` (keyPath `key`): `StoredMeta` `{ key, value }`; las claves se prefijan con `${accountId}:${key}`.
  - `dead` (keyPath `id`): elementos en cuarentena por error (`StoredEvent`/`StoredOperation` con `error`).
- Operaciones expuestas: `putEvent`, `listEvents(attemptId)`, `deleteEvents(ids)`, `clearAttempt(attemptId)`, `putDead`, `putOperation`, `putOperationDead`, `listOperations(attemptId)`, `deleteOperation`, `putDraft`, `getDraft`, `listDrafts(attemptId)`, `deleteDraft`, `setMeta`, `getMeta`, `deleteMeta`.
- `listEvents`/`listOperations` filtran por `attemptId` y ordenan por `createdAt`; `clearAttempt` elimina en paralelo eventos, operaciones y borradores de un intento.
- Si `indexedDB` no existe o falla al abrir, se usa un `Map` en memoria por instancia y `durable=false`; no se presenta como persistencia durable.

### 7.2 Eventos: `record()`

El proveedor construye un `ActivityEventInput`:

```ts
{
  eventId: randomId(),
  sessionId: sessionRef.current.id,
  clientSequence: bumpClientSequence(sequenceRef, sessionId),
  type,
  schemaVersion: ACTIVITY_SCHEMA_VERSION, // 1
  resourceRefs: refs,
  correlationId?,
  occurredAtClient: new Date().toISOString(),
  elapsedMonotonicMs: Math.max(0, Math.round(performance.now())),
  origin: 'client-observation',
  outcome?,
  phaseId?,
  payload
}
```

`bumpClientSequence` incrementa `sequenceRef` y persiste el siguiente valor en `cybersim:registro:seq:<sessionId>`. El evento se guarda en IndexedDB (`events`), se recalcula `pendingCount` y se programa `flush()` con debounce de **1200 ms**.

### 7.3 Catálogo y validación de eventos

El catálogo cerrado `ACTIVITY_EVENT_CATALOG` de `packages/scenario-contract/src/activity.ts` agrupa:

- **Ciclo:** `attempt.started`, `session.started`, `session.resumed`, `session.paused`, `session.ended`, `attempt.abandoned`, `delivery.confirmed`, `technical.incident`.
- **Contexto técnico:** `tab.visibility.changed`, `window.focus.changed`.
- **Escena:** `entity.selected`, `resource.selected`, `entity.context-menu.opened`, `entity.action.chosen`, `resource.denied`.
- **Herramientas:** `tool.opened`, `tool.closed`, `tool.activated`, `tool.load.failed`.
- **Materiales:** `material.open.requested`, `material.shown`, `material.show.failed`, `material.changed`.
- **Actuación:** `action.requested`, `action.result`, `change.applied`, `test.executed`, `aid.shown`, `feedback.shown`.
- **Interfaz/registro:** `interface.screen.entered`, `interface.zone.entered`, `interface.desktop.entered`, `interface.desktop.left`, `interface.control.activated`.
- **Notas/diagnóstico (derivados por servidor):** `note.saved`, `note.revised`, `note.archived`, `note.restored`, `diagnosis.sealed`, `diagnosis.amended`, `explanation.recorded`.

Cada tipo define `required` y `allowed` de `payload`; un campo no permitido invalida el evento. Límites de `ACTIVITY_LIMITS`:

| Límite | Valor |
|---|---|
| Eventos por lote | 50 |
| Bytes por lote (JSON codificado) | 512 KiB |
| Bytes por evento | 64 KiB |
| Caracteres por nota | 10 000 |
| Referencias por nota/evento | 30 |
| Página máxima de actividad | 100 |
| Caracteres por string de payload | 4 000 |
| Eventos por página de exportación | 2 000 |

El servidor rechaza además eventos de tipos derivados por servidor (`SERVER_DERIVED_EVENTS`) enviados por cliente y eventos cuyo `origin` no sea `client-observation`.

### 7.4 `flush()`: operaciones primero, eventos después

`flush()` es serializado por `flushingRef`; si `navigator.onLine === false` marca `offline` y sale. Pasos:

1. **Operaciones pendientes (FIFO):** `storage.listOperations(attemptId)`; para cada una llama `sendOperation(operation)`:
   - `save-note` → `POST /registro/:attemptId/notes`
   - `archive-note` → `POST /registro/:attemptId/notes/:noteId/archive`
   - `restore-note` → `POST /registro/:attemptId/notes/:noteId/restore`
   - `diagnosis` → `POST /registro/:attemptId/diagnosis`
   - `delivery` → `POST /registro/:attemptId/delivery/confirm`
   - cada cuerpo se completa con `sessionId` y `generation` actuales.
   - Éxito: aplica la respuesta (`note`, `diagnosis`, `delivery`), borra borrador local si era `save-note`, borra la operación.
   - `409`: `rebaseOperation` intenta reconciliar:
     - nota/archivo/restauración: relee notas, toma la última `currentRevision`, crea nueva operación con nuevo `operationId` y `expectedRevision`; borra la anterior;
     - diagnóstico: consulta diagnósticos; si ya existe la operación la borra; en caso contrario genera nuevo `operationId` y espera al servidor;
     - entrega: consulta entrega; si existe la adopta y borra la operación;
     - si no se puede reconciliar, mueve la operación a `dead` (cuarentena) y continúa con la siguiente; muestra aviso.
2. **Eventos en lote:**
   - Toma eventos del intento; descarta a `dead` los que superen 64 KiB (nunca trunca).
   - Agrupa hasta 50 eventos o 512 KiB de JSON codificado.
   - Si la sesión actual no coincide con la del evento o su `clientSequence` no supera `sequenceFloorRef`, re-sella `sessionId`/`clientSequence` con la sesión actual.
   - `POST /registro/:attemptId/events` con `{sessionId, generation, events}`.
   - Respuesta `{ accepted, rejected }`: elimina aceptados; cada rechazado se guarda en `dead` con el error y se avisa.
   - `409` de secuencia: re-sella los eventos con nuevas secuencias y reintenta una vez; si falla, considera reintentable.
   - `401` → `requireSignIn`; `403`/`404` → `StopFlushError('blocked', ...)`; `413`/`422`/`429`/`5xx`/red → `RetryableError` con `delayMs` y backoff exponencial con jitter (`delayMs * 2^intento + random(0..1000)`, intentos acotados a 6) y `syncState = 'offline'`.
3. **Cierre:** recalcula pendientes; `syncState = remaining > 0 ? 'pending' : 'synchronized'`; si hubo avance resetea backoff.

### 7.5 Secuencia y consistencia temporal

- La secuencia `clientSequence` es por sesión y se persiste localmente; los eventos de una sesión vieja se re-sellan a la sesión escritora vigente al enviarse.
- `serverSequence` lo asigna PostgreSQL (`autoincrement`); representa orden de recepción, no orden exacto de la acción.
- Eventos enviados después de una entrega o con una generación de sesión sustituida se marcan `late = true` en el servidor; no reescriben notas, diagnóstico ni entrega.
- La deduplicación usa `eventId` + huella del evento; mismo `eventId` con contenido distinto se rechaza (`eventId: reused with different content`).

### 7.6 Cobertura declarada de instrumentación

`INSTRUMENTATION_COVERAGE` (en `ActivityRegistryService.ts`, versión `activity-instrumentation-1`) declara las superficies instrumentadas actualmente:

- Cubiertas: `scene:entity-selection`, `scene:context-menu`, `scene:annotate-action`, `desktop:window-open-close-focus`, `andinapay:mail-list-and-message`, `andinapay:vscode-tree-and-file`, `andinapay:repository-revision-and-diff`, `andinapay:crypto-bench-and-test-result`, `bitacora:notes-activity-diagnosis`.
- No cubiertas deliberadamente: `camera-movement`, `scroll-and-pointer-coordinates`, `keyboard-typing-and-clipboard`, `free-text-search-before-submit`, `pages-outside-cybersim`.
- Nota contractual: la ausencia de eventos de una superficie no demuestra que el estudiante no la visitó; solo indica que esa superficie no está instrumentada. Al añadir un recurso o nivel nuevo debe actualizarse esta cobertura o justificar su exclusión.

## 8. Anotaciones, borradores y revisiones

### 8.1 Referencias de recursos

Las anotaciones y los eventos usan `ActivityResourceRef` (`packages/scenario-contract/src/activity.ts`):

```ts
interface ActivityResourceRef {
  resourceId: string          // identidad estable del manifiesto/dominio, no índice de array
  resourceKind: ActivityResourceKind
  scenarioRevisionId: string  // contentHash del escenario o slug@revision
  parentResourceId?: string
  artifactVersion?: string    // p. ej. revisión AP-H3, R1
  label: string
  locator?: { filePath?: string; startLine?: number; endLine?: number; section?: string; url?: string }
}
```

`activity-registry/core/resources.ts` centraliza:

- `scenarioRevisionId(escenario)`: `escenario.contentHash || `${slug}@${revision}``.
- `makeRef`, `deviceRef`, `sceneEntityRef`, `generalRef`, `mailRef`, `mailAttachmentRef`, `fileRef`, `repositoryRef`, `testRunRef`, `toolRef`.
- `scopeKeyOf(refs)`: si no hay refs devuelve `'general'`; si hay, concatena `resourceKind:resourceId:artifactVersion` separados por `|` y prefija `resource:`; si supera 300 caracteres usa `hashed:<sha256 recortado>`.
- La nota general usa `generalRef(escenario)` con `resourceId = scenario:<slug>`.

Las refs deben provenir de manifiestos/dominio, no de índices de array ni ids generados en cada render. El servidor valida las referencias de notas/eventos mediante `validateActivityResourceRef`.

### 8.2 Abrir una anotación

`ActivityRegistryProvider.openAnnotation(refs, title)`:

1. Comprueba `canWrite` (si no, sale).
2. Calcula `scopeKey = scopeKeyOf(refs)`.
3. Si hay `ActivityStorage` y `attemptId`:
   - lee borrador local `storage.getDraft(`${attemptId}:${scopeKey}`)`; si existe usa `text`, `noteType`;
   - consulta `GET /registro/:attemptId/drafts` (best-effort) y busca el borrador con `scopeKey`;
   - si el remoto existe y (`!local` o `remote.updatedAt > local.updatedAt`), usa el remoto (last-write-wins, sin diálogo de conflicto).
4. Inicializa `annotation` con `refs`, `scopeKey`, `noteId: null`, `expectedRevision: null`, `title`, `text`, `noteType`, `editorState: text ? 'draft' : 'clean'`, `message: null`.
5. Registra el evento `resource.selected` con `{ resourceId: refs[0]?.resourceId ?? 'general' }`.

El `annotationMode` global añade `data-annotation-mode="true"` al `<body>`, escucha clics en `[data-annotation-target]`, evita interceptar controles internos (`button`, `a[href]`, `input`, `select`, `textarea`, `[role=...]`) y se desactiva con `Escape` o al abrir una nota. Los controles de la propia bitácora se excluyen con `data-activity-ignore`.

### 8.3 Autoguardado de borradores

Mientras se escribe o cambia `noteType`:

- `updateAnnotationText(text)` y `updateAnnotationType(noteType)` actualizan el estado React (`editorState = 'draft'`).
- Se construye un `StoredDraft` con `key = `${attemptId}:${scopeKey}``, `attemptId`, `scopeKey`, `text`, `noteType`, `resourceRefs`, `updatedAt`.
- **450 ms** (`DRAFT_DEBOUNCE_MS`): guarda el borrador en IndexedDB `drafts` (`putDraft`).
- **2500 ms** (`REMOTE_DRAFT_DEBOUNCE_MS`): intenta `PUT /registro/:attemptId/drafts/:scopeKey` con `{ text, noteType, resourceRefs }`. Ese guardado remoto es best-effort (`catch(() => undefined)`); en servidor hace `upsert` en `registro_borrador` por `(attempt_id, scope_key)` e incrementa `version`.

### 8.4 Guardar una nota

`saveAnnotation()`:

1. Comprueba que exista anotación, intento, storage y que no haya otro guardado en curso (`savingNoteRef`).
2. Valida en cliente `text.length <= 10 000` y `refs.length <= 30`; si falla, deja `editorState = 'error'` con mensaje y no envía.
3. Genera `operationId = randomId()` y `expectedRevision = current.expectedRevision` (null si es nueva).
4. Construye cuerpo:
   ```json
   {
     "operationId": "uuid",
     "noteId": "uuid-opcional",
     "scopeKey": "resource:...",
     "title": "Anotación — ...",
     "text": "...",
     "noteType": "observation|action",
     "resourceRefs": [...],
     "expectedRevision": 1
   }
   ```
5. Guarda primero un borrador local con `putDraft`, pone `editorState='saving'` y actualiza `pendingCount`.
6. Bucle de hasta 2 intentos:
   - guarda `StoredOperation { id: operationId, attemptId, kind:'save-note', body, createdAt }` en IndexedDB;
   - envía `POST /registro/:attemptId/notes` con el cuerpo + `sessionId` y `generation` actuales;
   - si recibe `409` y es la primera tentativa y la nota ya existía, llama `loadNotes()` (GET `/notes?includeArchived=1`), toma `latest.currentRevision`, genera nuevo `operationId`, actualiza `expectedRevision`, borra la operación fallida y reintenta una vez (append de revisión sobre la última del servidor).
7. Éxito:
   - borra la operación de IndexedDB;
   - borra el borrador local y hace `DELETE /registro/:attemptId/drafts/:scopeKey` best-effort;
   - actualiza `notes` con `applyNote(response.note)`;
   - si era nota existente, mantiene `noteId` y `expectedRevision = currentRevision` con mensaje «Guardado.»; si era nueva, limpia texto, `noteId=null`, `expectedRevision=null`, mensaje «Anotación guardada en el servidor.»;
   - recalcula pendientes y `syncState = 'synchronized'`.
8. Fallo:
   - deja la operación en IndexedDB para que `flush()` la reintente;
   - `editorState='error'`, mensaje `storage.durable ? 'Guardado en este navegador. Se sincronizará automáticamente.' : 'No se pudo guardar...'`;
   - `syncState = durable ? 'pending' : 'blocked'`; programa `scheduleFlush(4000)`.

```mermaid
sequenceDiagram
    autonumber
    participant U as Usuario
    participant UI as Panel de anotación
    participant IDB as IndexedDB cybersim-activity
    participant API as Backend /registro
    U->>UI: escribe texto / cambia etiqueta
    UI->>IDB: putDraft tras 450 ms
    UI->>API: PUT /:attemptId/drafts/:scopeKey tras 2500 ms (best effort)
    U->>UI: Guardar nota
    UI->>IDB: putDraft + putOperation(save-note)
    UI->>API: POST /:attemptId/notes (operationId, expectedRevision, sessionId, generation)
    alt 200/201 con recibo
        API-->>UI: note + replayed/revisionCreated
        UI->>IDB: deleteOperation + deleteDraft
        UI->>API: DELETE /:attemptId/drafts/:scopeKey
        UI->>UI: applyNote y estado saved
    else 409 de revisión
        API-->>UI: VERSION_CONFLICT/currentRevision
        UI->>API: GET /:attemptId/notes?includeArchived=1
        API-->>UI: última revisión
        UI->>IDB: nueva operationId y expectedRevision actualizado
        UI->>API: reintento POST /:attemptId/notes
    else red/5xx
        UI->>IDB: conserva operación en operations para flush
        UI->>UI: estado pending/offline y reintento con backoff
    end
```

### 8.5 Reglas de servidor para notas

`ActivityRegistryService.saveNote` + `PrismaRegistryRepository.saveNote`:

- Valida `attempt` propiedad del estudiante y escribible (no `delivered`/`abandoned`).
- Si el intento tiene escritor activo, exige `sessionId`/`generation` válidos (`assertWriter`) o `WRITER_CONFLICT`.
- Valida `operationId` no vacío (máx. 64 por controller), `text` (`validateNoteText`: máximo 10 000 caracteres UTF-8), `noteType` (`observation`/`action`), `resourceRefs` (máx. 30).
- Calcula `requestHash` de la operación; si la operación ya existe en `registro_operacion`:
  - mismo `requestHash` devuelve `replayed: true` con la nota actual;
  - distinto `requestHash` devuelve `409 IDEMPOTENCY_CONFLICT`.
- Para nota existente: exige `expectedRevision`; si no coincide con `currentRevision` devuelve `409 VERSION_CONFLICT` con `details.currentRevision`; si está archivada `409 NOTE_ARCHIVED`.
- Si el contenido (`text`, `noteType`, hash de `resourceRefs`) es idéntico al de la última revisión, no crea revisión vacía; registra recibo (`revisionCreated: false`) y devuelve `replayed: false`.
- Si hay cambio: crea `registro_nota` si es nueva o actualiza `current_revision` si coincide la revisión esperada; inserta `registro_nota_revision` con `revision = base ? currentRevision + 1 : 1`, `text`, `noteType`, `resourceRefs`, `authorRole:'student'`, `operationId`, `clientCreatedAt`, `createdAtServer`, `previousRevision`, `context:{ phaseId:null, source:'student-editor' }`.
- En la misma transacción registra:
  - evento de servidor `note.saved` (nueva) o `note.revised` (edición) con payload `{ noteId, revision, noteType }`, `origin:'server-confirmed'`, `actorRole:'student'`;
  - `registro_operacion` con `kind:'save-note'`, `requestHash` y `result:{noteId, revision, revisionCreated:true}`.
- La respuesta HTTP `201` (o `200` en replay) devuelve `{ status:'ok', note, replayed, revisionCreated }`.

### 8.6 Archivar/restaurar y listar notas

- `POST /registro/:attemptId/notes/:noteId/archive` y `/restore` con `operationId`, `expectedRevision`, sesión/generación: validan `expectedRevision === currentRevision`, comprueban idempotencia, crean evento `note.archived`/`note.restored` y actualizan `state`/`archived_at`; devuelven `{ status:'ok', note }`.
- `GET /registro/:attemptId/notes?includeArchived=1` devuelve notas con revisiones ordenadas por `revision ASC`, ordenadas por `updated_at DESC`.
- `GET /registro/:attemptId/notes/:noteId` devuelve una nota o `404`.
- `getNote`/`requireNote` comprueban que la nota pertenece al intento.

### 8.7 Notas seleccionadas en entregables

Los productos de caso pueden incluir copias de notas congeladas en `work.deliverables` (`diagnosis`, `decision`, `interpretation`, `report`). Cada `CaseNoteRevisionCopy` contiene `noteId`, `revision`, `noteType`, `text`, `resourceRefs` (y contexto adicional de la selección). El servidor `validateDeliverableNoteSelections` (en `apps/backend/src/attempt/infrastructure/noteSelections.ts`) comprueba:

- tipo permitido por entregable: `diagnosis` solo `observation`, `decision` solo `action`, `interpretation` y `report` admiten `observation`/`action`; si no, `422 DELIVERABLE_NOTE_TYPE_MISMATCH`;
- que exista un `registro_intento` vinculado a ese `id_intento_ledger`; si no, `409 DELIVERABLE_NOTES_NOT_LINKED`;
- que cada `(noteId, revision)` exista en `registro_nota_revision` de ese intento; si no, `409 DELIVERABLE_NOTE_REVISION_NOT_FOUND`;
- que texto, `noteType` y hash de `resourceRefs` coincidan exactamente con la revisión persistida; si no, `409 DELIVERABLE_NOTE_REVISION_MISMATCH`.

El texto presentado en entregables tiene un límite de 5 000 caracteres en el frontend de AndinaPay; no debe recortarse en silencio. La copia de la selección queda congelada en el snapshot del checkpoint; editar la nota original después no cambia el producto presentado. La interfaz debe evitar usar el término «adjuntar» como paso separado cuando la selección se realiza en el editor del entregable: la asociación nota-recurso ya se conserva en `resourceRefs` de cada revisión.

## 9. Diagnóstico, entrega y exportación

### 9.1 Diagnóstico en el registro de actividad

`ActivityRegistryProvider.saveDiagnosis(kind, text, refs, context)`:

1. Crea `operationId` y `StoredOperation { kind:'diagnosis', body:{ operationId, kind, text, citedRefs: refs, context } }` en IndexedDB.
2. Intenta enviar `POST /registro/:attemptId/diagnosis` con el cuerpo + `sessionId`/`generation`.
3. Si éxito: borra la operación y añade el diagnóstico a `diagnosis`; devuelve el objeto.
4. Si falla: mantiene la operación en cola y programa `scheduleFlush(4000)`; devuelve `null`.

Servidor (`ActivityRegistryService.saveDiagnosis`):

- Valida intento escribible y writer; `kind` debe ser `initial|amendment|explanation` (controller valida).
- `text` vacío solo se acepta para `initial` cuando `context.omitNotes === true` y el ledger vinculado tiene diagnóstico sellado con `claim === ''` y `withoutNotes === true`; en caso contrario `422 DIAGNOSIS_REQUIRED`.
- Idempotencia por `operationId` + `requestHash` (`kind`, `text`, `citedRefs`, `context`); conflicto de hash → `409 IDEMPOTENCY_CONFLICT`.
- Un segundo `initial` → `409 DIAGNOSIS_ALREADY_SEALED`.
- Si `kind === 'initial'` y el intento tiene ledger vinculado, exige que el ledger tenga diagnóstico sellado (`hasSealedDiagnosis`); si no, `409 LEDGER_DIAGNOSIS_REQUIRED`.
- Crea `registro_diagnostico` con `kind`, `revision` por kind, `text`, `citedRefs`, `context`, `operationId`, `sealedAtServer`, `previousDiagnosisId`; inserta evento de servidor `diagnosis.sealed`/`diagnosis.amended`/`explanation.recorded` y recibo en `registro_operacion`.
- `GET /registro/:attemptId/diagnosis` devuelve la lista ordenada por `sealed_at_server ASC`.

### 9.2 Entrega de actividad: `prepare`, `cancel` y `confirm`

**`prepareDelivery()`** (`POST /registro/:attemptId/delivery/prepare`):

- El frontend llama primero `flush()` y comprueba `pendingCount`; si hay pendientes no continúa y muestra error de sincronización.
- El servidor obtiene intento, ledger vinculado si existe, notas (incluidas archivadas), borradores, diagnósticos y `maxEventSequence`.
- Si el intento está `active` o `paused`, lo pasa a `finalizing`; calcula `cutoff = { serverSequence, noteRevision }`, `pendingDrafts = drafts.length` y `syncNote` (aviso si hay borradores).
- Devuelve `{ attempt, ledger, notes, drafts, diagnosis, cutoff, pendingDrafts, syncNote }`.
- El frontend convierte esa respuesta a `DeliveryPreparationView` y la usa para revisar la entrega; no confirma todavía.

**`cancelFinalize`** (`POST /registro/:attemptId/delivery/cancel`):

- Si el intento está `finalizing`, lo devuelve a `active`; si no, lo devuelve sin cambios.

**`confirmDelivery()`** en el frontend:

- Llama `flush()`, comprueba `pendingCount` y si hay pendientes no confirma.
- Genera `operationId` y envía `POST /registro/:attemptId/delivery/confirm` con `{ operationId, sessionId, generation }` y opcionalmente `declaredLimits`.
- Al recibir `delivery`, actualiza estado y marca el intento como `manual:true`.

**`confirmDelivery`** en servidor:

1. Valida propiedad del estudiante y que no esté `abandoned`.
2. Si ya existe `registro_entrega` para el intento, devuelve `{ delivery, replayed:true }` sin crear otra.
3. Comprueba idempotencia por `operationId`/`requestHash`.
4. Si hay ledger vinculado, exige que el ledger esté `delivered` (`ledger.delivered`); si no, `409 LEDGER_NOT_DELIVERED`.
5. Si el ledger tiene `caseEvidence.checkpoints`, exige que exista checkpoint `report`; si no, `409 CASE_REPORT_NOT_SUBMITTED`.
6. Toma notas activas incluidas (`notes.filter(state === 'active')`), sus revisiones actuales, corte de secuencia máximo y construye el documento de snapshot llamando al constructor de exportación (`buildExportDocument`) con `exportKind:'delivered'`, `deliveryReceipt` provisional, `cutoffOverride` y estado `delivered`.
7. Calcula `contentHash = computeActivityHash` del documento con `export.hash = ''` (SHA-256 JSON estable), arma `finalReceipt` con:
   - `deliveryId`, `attemptId`, `deliveredAtServer`, `snapshotVersion:1`, `contentHash`, `cutoff:{serverSequence, noteRevision}`, `revisionsIncluded`, `knownLimits` (incluye límites declarados).
8. Persiste en una transacción `PrismaRegistryRepository.saveDelivery`:
   - inserta `registro_entrega` con snapshot JSON completo, hash, corte, recibo y límites;
   - actualiza `registro_intento` a `estado='delivered'`, `delivered_at`, `finalized_at`, limpia writer/lease;
   - cierra sesiones activas (`status='closed'`);
   - borra borradores del intento;
   - inserta evento de servidor `delivery.confirmed` y recibo `kind:'delivery'`.
9. Devuelve `{ delivery, replayed:false }` (replay `200`/`201` según corresponda). Un timeout puede reintentarse con el mismo `operationId` sin duplicar la entrega.

### 9.3 Documento de exportación

El documento de exportación contiene:

- `export`: `schemaVersion`, `exportId`, `generatedAtServer`, `exportKind` (`in-progress`/`delivered`), `consistencyCutoff` (`serverSequence`, `noteRevision`, `deliveredSnapshotVersion`), `hash`, `hashMethod:'sha256-stable-json'`.
- `context`: estudiante/curso/escenario/revisión del intento (sin credenciales).
- `coverage`: cobertura de instrumentación (`INSTRUMENTATION_COVERAGE`).
- `resources`: referencias deduplicadas de eventos, notas y diagnósticos.
- `sessions`, `events`, `notes`, `diagnosis`, `technicalActions`, `delivery`, `lateSupplement`, `interpretation`.

Reglas:

- Un intento activo se etiqueta como `in-progress` y declara su corte; las lecturas usan una transacción de lectura repetible (`PrismaRegistryRepository`/consulta consistente).
- Un intento entregado usa el snapshot inmutable de `registro_entrega`; los eventos con `serverSequence > cutoffServerSequence` se separan en `lateSupplement` y no reescriben el pasado.
- La exportación valida `validateActivityExportDocument`; si falla, responde `500 EXPORT_CONTRACT_VIOLATION`.
- Nombre de archivo: `cybersim-registro-<slug-saneado>-<attemptId>-<timestampUTC con : y . reemplazados por ->.json`.
- Auditoría: `recordExport` inserta en `registro_exportacion` (`attempt_id`, `id_profesor`, `export_kind`, `generated_at`, `cutoff`, `content_hash`).
- Acceso docente: `GET /registro/docente/estudiante/:studentId` y `GET /registro/docente/:attemptId/export` exigen `role === 'profesor'` y que el docente sea propietario del curso asociado al intento; prácticas personales (`courseId === null`) devuelven `403 FORBIDDEN_PERSONAL_PRACTICE`. No se exportan borradores no guardados, contraseñas, tokens reales, cookies, datos de otros estudiantes, prompts internos ni soluciones ocultas.

## 10. Ledger de evidencia del caso

### 10.1 Agregado y estados

`@cybersim/attempt-ledger` implementa `AttemptService` sobre `AttemptStore` (en backend `PrismaAttemptStore`). El `AttemptRecord` (`packages/scenario-contract/src/attempt.ts`) contiene:

- `attemptId`, `caseId`, `actor.pseudonym`, `versions`, `versionHash`, `status` (`in-progress|paused|delivered|technical-incident|practice`), `sequence`, `operations`, `revisions`, `tests`, `aids`, `diagnosis`, `caseEvidence`, `delivery`, `explanations`, `adjudications`, `incidents`, timestamps y `contentHash`.

Comandos (`LedgerCommand`): `save-diagnosis`, `save-case-evidence`, `save-revision`, `run-test`, `reveal-aid`, `deliver`, `record-explanation`, `adjudicate`, `record-incident`, `pause`, `resume`, `reset`.

- Cada comando lleva `operationId`; repetirlo devuelve `replayed` con la operación almacenada, sin duplicar efectos.
- Comandos de evidencia usan `expectedRevision` contra `record.revisions` vigente; los operativos (`pause`, `resume`, `record-incident`) son tolerantes a revisión anterior.
- `AttemptService.execute` valida propiedad por `actorPseudonym` antes de mutar; `PrismaAttemptStore.save(record, expectedSequence)` hace CAS sobre `sequence` con `updateMany` y `where sequence = expectedSequence`; dos escritores concurrentes producen un `applied` y un `revision-conflict`/`persistence-failure`.
- En el backend HTTP `/attempts` está montado con `authMiddleware`; `AttemptController` solo usa el actor derivado del JWT, nunca del body.

### 10.2 `CaseSubmissionClient` paso a paso

Archivo `apps/frontend/src/visual/features/andinapay/state/CaseSubmissionClient.ts` (reutilizado por los cinco casos con distintas opciones de `caseId`, `versions`, `ledgerStoragePrefix`). Opciones relevantes: `activityAttemptId`, `modality`, `storage: localStorage`, `token: () => authToken`, `onAuthenticationRequired: requireSignIn`, y para otros casos `caseId`, `versions`, `ledgerStoragePrefix`.

1. **`load()`**:
   - `GET /registro/:activityAttemptId` (requiere token). Verifica `activity.caseId === options.caseId`; si no `409 CASE_MISMATCH`.
   - Resuelve el intento de ledger:
     - `id = activity.ledgerAttemptId ?? storage.getItem('<prefix>:activity:<activityAttemptId>:ledger')`;
     - si no existe, genera UUID y lo guarda en esa clave.
   - Si `activity.ledgerAttemptId` existe: `GET /attempts/:id`.
   - Si no existe: `POST /attempts` con `{ caseId, versions, practice: modality==='practice', requestedAttemptId: id }` y luego `POST /registro/:activityAttemptId/link-ledger` con `{ ledgerAttemptId: id }`. El endpoint `/attempts` con `requestedAttemptId` es idempotente: si ya existe devuelve `200 replayed`.
   - Valida que `record.attemptId === id` y `record.caseId === caseId`; si no `502 INVALID_RECEIPT`.
   - Guarda `this.ledgerId = id`.
   - Si `activity.status === 'delivered'`, consulta `GET /registro/:activityAttemptId/delivery`; si devuelve `{ id, contentHash }`, fija `finalReceipt`.
   - Devuelve `record.caseEvidence ?? null`.
2. **`submit(pending)`**:
   - Si no tiene `ledgerId`, llama `load()`.
   - Envía `POST /attempts/:ledgerId/case-evidence` con el `PendingCaseSubmission` (`operationId`, `checkpoint`, `expectedCaseRevision`, `snapshot`).
   - Valida que `record.attemptId === ledgerId`, que `record.caseEvidence.receipts` contenga el `operationId` devuelto y que el `record` corresponda al intento; si no `502 INVALID_RECEIPT` para conservar la solicitud y reintentar.
   - Devuelve `evidence`.
3. **HTTP y errores**:
   - `api()` usa `fetch(API_BASE_URL + path, { method, headers:{authorization, 'content-type':'application/json'}, body, signal: AbortSignal.timeout(15_000) })`.
   - Error de red/timeout → `CaseSubmissionError(0, 'OFFLINE', 'No se confirmó la recepción...')`.
   - `!response.ok`: extrae `code` de `payload.code ?? payload.error.code ?? HTTP_status`, mensaje de `errors[]` o `error.message`; si `401`, llama `onAuthenticationRequired` y lanza `AUTH_REQUIRED` con mensaje de re-login.
   - Nota: el cliente no tiene lógica de rebase propia; la gestión de `409` está en el `caseProgress` store (`sendPending`).

### 10.3 Endpoint `/attempts/:attemptId/case-evidence` (`submitCaseEvidence`)

Ruta montada en `apps/backend/src/server.ts` con `express.json({ limit:'2mb' })`, `authMiddleware` y `createCaseEvidenceRouter(attemptService)`. Solo permite `role === 'estudiante'`; el actor es `attemptPseudonym(user.id_usuario_auth)`.

Cuerpo aceptado exclusivamente con estas claves (cualquier otra → `400 INVALID_CASE_SUBMISSION`):

```json
{
  "operationId": "string 1..100",
  "expectedCaseRevision": 0,
  "checkpoint": "draft|diagnosis|technical|report",
  "snapshot": { "state": {}, "work": {} }
}
```

Flujo backend:

1. **Validación de forma:** objeto, claves exactas, `operationId` string no vacío <=100, `expectedCaseRevision` safe integer >=0, `checkpoint` en `CASE_CHECKPOINTS`.
2. **Lectura del ledger:** `service.read(attemptId, actor)`. Si devuelve rechazo (`forbidden`, `not-found`, `version-mismatch`), se propaga.
3. **Case handler:** busca `record.caseId` en `CASES`; si no existe `422 UNSUPPORTED_CASE`; comprueba `record.versions.fixtures` y `record.versions.verifier` contra el handler (`CASE_VERSION_MISMATCH` 409).
4. **Idempotencia:**
   - calcula `requestHash = computeAttemptContentHash({ checkpoint, expectedCaseRevision, snapshot })`;
   - si `caseEvidence.receipts` tiene `operationId`: mismo `requestHash` devuelve `{status:'replayed', record}`; distinto → `409 OPERATION_PAYLOAD_CONFLICT`;
   - si `record.operations` ya tiene `operationId` fuera de `caseEvidence` → `409 OPERATION_PAYLOAD_CONFLICT`.
5. **Revisión del caso:** si `expectedCaseRevision !== (previous?.revision ?? 0)`, devuelve `{status:'rejected', code:'revision-conflict', errors:[...]}` (HTTP 409).
6. **Preparación del caso:** ejecuta `handler.prepare({ snapshot, previous, checkpoint, serverRevision: previous.revision+1, storedAt, legacyDiagnosis: record.diagnosis?.claim })`:
   - `prepareAndinaPaySnapshot`, `prepareBibliotecaVivaSnapshot` (con `createBibliotecaVivaPort` SQLite real), `prepareTalentoAndinoSnapshot`, `prepareAndeanLogixSnapshot`, `prepareNubeAndinaSnapshot` según el caso;
   - si lanza error → `422 INVALID_CASE_EVIDENCE` con el mensaje.
7. **Selecciones de notas:** `validateDeliverableNoteSelections(attemptId, deliverables)` verifica tipos, pertenencia al intento vinculado y contenido exacto (ver §8.7).
8. **Ejecución en ledger:** `service.execute(attemptId, actor, { kind:'save-case-evidence', operationId, expectedRevision: record.revisions.at(-1)?.revision ?? 0, expectedCaseRevision, checkpoint, requestHash, snapshot: prepared.snapshot, ...(report ? {teacherBattery:{batteryId,tests}, studentTests} : {}) })`.
   - La batería `teacherBattery` la produce el handler del servidor (`source:'teacher'`, `batteryId`, `fixtureId` del contrato), nunca el cliente.
   - `studentTests` se derivan del snapshot preparado por el handler (p. ej. checks seleccionados, ejecuciones de entrega).
9. **Respuesta HTTP:**
   - éxito: `200 { status: 'applied'|'replayed', record, operation }`;
   - rechazo de ledger: status según `forbidden→403`, `not-found→404`, `revision-conflict→409`, `persistence-failure→503`, otro→`422`, cuerpo `{ status:'rejected', code, errors }`.
   - Errores `ServiceError` del controlador Express (validación/prepare/notas) se manejan por el error handler general con forma `{ success:false, error:{code,message,details} }` o el handler del router; documentar al consumidor que ambos formatos pueden aparecer según el punto de fallo.

### 10.4 Reglas de checkpoints (`planCaseEvidence`)

Archivo `packages/attempt-ledger/src/caseEvidence.ts`:

- Sea `previous = record.caseEvidence`; `revision = previous?.revision ?? 0`.
- `expectedCaseRevision` debe ser igual a `revision`; si no, `revision-conflict`.
- Si ya existe checkpoint `report`, el expediente está cerrado (`invalid-state`).
- El orden permitido de checkpoints no-draft es `diagnosis`, `technical`, `report`; cada checkpoint debe respetar ese orden (`invalid-state`). En AndinaPay con `andinapay-fixtures-2` o `andinapay-fixtures-3`, `technical` es una preparación reversible sin entrega y la presentación final puede hacerse con `report` directamente después de `diagnosis` o tras `technical`.
- Si existe `record.delivery` y no existe checkpoint `technical`, no se puede reemplazar la entrega anterior (los intentos nuevos de AndinaPay crean la entrega solo al cerrar con `report`).
- El snapshot debe ser objeto con `state` y `work` objetos; se calcula `contentHash = computeAttemptContentHash(snapshot)`.
- Se crea un `receipt`:
  ```ts
  {
    operationId,
    checkpoint,
    revision: revision + 1,
    contentHash,
    requestHash,
    storedAt: now
  }
  ```
  y se actualiza `caseEvidence`:
  - `schemaVersion: 1`, `revision: revision + 1`, `snapshot` (preparado por el servidor), `contentHash`, `storedAt`;
  - `receipts`: lista anterior + nuevo recibo;
  - `checkpoints`: si `draft`, conserva la lista; si no, añade `{ ...receipt, snapshot }` (copia inmutable).
- **`checkpoint === 'diagnosis'`**:
  - exige `state.sealedDiagnosis` string no vacío o elección explícita `deliverables.diagnosis.omitNotes === true` con `notes` vacío;
  - si `record.diagnosis` ya existe y su `claim` difiere de `state.sealedDiagnosis`, falla «El diagnóstico inicial ya está sellado»;
  - si no había diagnóstico en el ledger, crea `record.diagnosis` con `frontierId` (`AP-F1` para AndinaPay o `<caseId>-F1`), `claim`, `citedArtifactIds: work.diagnosisEvidence`, `sealedAt`, `sealedBeforeMenu:true` y `withoutNotes:true` si aplica;
  - no incrementa `revision` de evidencia (mantiene la última revisión de `record.revisions`).
- **`checkpoint === 'technical'`**:
  - en los demás casos exige diagnóstico previo y `teacherBattery.tests` no vacía y todos con `source:'teacher'`; incrementa `revisionAfter` en 1 y crea `record.revisions`, `record.tests` y `record.delivery` como entrega técnica.
  - en AndinaPay con versiones de datos 2 o 3 solo conserva la preparación en el checkpoint sin congelar la configuración, las observaciones ni la explicación.
- **`checkpoint === 'report'`**:
  - para AndinaPay nuevo exige diagnóstico previo, explicación final no vacía y `teacherBattery`; crea `revisionAfter`, `record.delivery`, añade `studentTests` derivados de `state.observations` y `teacherBattery.tests`, y registra la explicación final en `record.explanations`;
  - para el flujo histórico o de otros casos exige `record.delivery` existente y `work.reportDraft` no vacío y solo añade la explicación sin modificar `revisionAfter`.
- `checkpoint === 'draft'`: actualiza snapshot y recibo sin checkpoint inmutable ni requisitos de producto; es el usado por el autoguardado de trabajo.

### 10.5 Respuesta y validación del snapshot de caso

`CaseEvidence` (`packages/scenario-contract/src/caseEvidence.ts`) tiene `schemaVersion:1`, `revision` (>=1), `snapshot`, `contentHash`, `storedAt`, `receipts` y `checkpoints`; `validateCaseEvidence` exige:

- `contentHash === computeScenarioContentHash(snapshot)` en `caseEvidence` y en cada checkpoint;
- recibos con `revision` consecutiva desde 1, `checkpoint` válido, hashes `sha256:` de 64 hex, `storedAt` ISO válido, `operationId` único y `receipts.length === revision`;
- checkpoints con orden creciente `diagnosis → technical → report`, permitiendo que `report` cierre directamente tras `diagnosis` en el flujo nuevo de AndinaPay, con `operationId` presente en recibos, `contentHash` correcto y todos los campos del recibo coincidentes.

## 11. Almacenes locales de casos (`caseProgress`)

Los cinco archivos `apps/frontend/src/visual/features/<caso>/state/caseProgress.ts` implementan el mismo patrón (no existe todavía un módulo compartido único; cada caso tiene su copia adaptada):

- AndinaPay: `createCaseStore` (factory recibe `key`, `storage`, `options`).
- Biblioteca Viva: `createBibliotecaVivaStore`.
- Talento Andino: `createTalentoAndinoStore`.
- AndeanLogix: `createAndeanLogixStore`.
- Nube Andina: `createNubeAndinaStore`.

### 11.1 Snapshot y persistencia

Cada snapshot contiene:

- `state`: estado de dominio del caso (progreso, diagnóstico sellado, evidencia, flags, resultados, etc.). En AndinaPay nuevo incluye `observations`, el registro propio de ejecuciones del alumno con instrumento, versión, entrada, resultado, momento y configuración efectiva; `checks` queda solo para intentos heredados.
- `work`: trabajo recuperable/diligenciable (borradores de entregables, decisiones, expectativas históricas, interpretaciones, reportes, historial de pruebas, `currentConclusion`, `testPlan`, `aids`, `deliverables`, `delivery`, `deliveryHash`, etc.). La versión actual de AndinaPay mantiene `schemaVersion: 2` con datos/verificador `andinapay-fixtures-3`/`andinapay-verifier-3`. La revisión anterior usaba datos/verificador 2. Los snapshots antiguos se conservan sin fabricar plan, ayudas ni conclusión actual; las observaciones de instrumentos 1 se reproducen con su dataset original y no se presentan como comprobaciones actuales.
- `revision`: revisión local del borrador (incrementa en `save` cuando no es `metadataOnly`).
- `storageError`: error de cuota/escritura local.
- Opcionalmente `artifacts` en el snapshot de AndinaPay (payload de evidencia no incluido en `payload` del servidor).
- `persistence` (cuando `requireServerConfirmation`):
  - `activityAttemptId`, `attemptId` (ledgerId), `serverRevision`, `contentHash`, `status`, `message`, `receipts`, `pendingCheckpoint`, `finalReceipt`.
  - Estados: `initializing`, `synchronized`, `pending`, `sending`, `offline`, `conflict`, `error`.

### 11.2 Funciones internas del store

| Función | Comportamiento |
|---|---|
| `read()` | Con `requireServerConfirmation` devuelve snapshot inicial normalizado y `persistence=initialPersistence()` sin leer `localStorage`. Sin la opción (uso local/tests) normaliza el snapshot guardado. |
| `payload(source)` | Devuelve `state`, `work` con `delivery:null, deliveryHash:null` (en AndinaPay), `noticeRead` si aplica, `revision`, `storageError:null`; excluye la metadata de persistencia. |
| `fingerprint(source)` | `computeAttemptContentHash` del payload para comparar cambios locales frente a lo confirmado. |
| `save(next, metadataOnly=false)` | Actualiza snapshot en memoria; si no es `metadataOnly`, incrementa `revision` y marca `persistence.status = 'pending'` con mensaje de guardado local; escribe `localStorage` si `!requireServerConfirmation || writable`; captura error de escritura en `storageError`. |
| `sync(patch)` | `save({...snapshot, persistence:{...snapshot.persistence,...patch}}, true)`: cambia metadatos de persistencia sin incrementar `revision` de borrador. |
| `adopt(evidence, preserveNewDraft=false)` | Toma `evidence.snapshot` normalizado; si `preserveNewDraft` conserva snapshot actual; guarda `attemptId`, `serverRevision`, `contentHash`, `receipts`, limpia `pendingCheckpoint`; estado `synchronized` o `pending`; en AndinaPay actualiza `noticeKey` según `body.noticeRead`; escribe localStorage. |
| `pendingKey()` | `${key}:pending:${client?.attemptId ?? 'unbound'}`. |
| `releasePending()` | Escribe `'null'` en `pendingKey` y limpia variable `pending`. |
| `fail(cause)` | Clasifica `CaseSubmissionError`: status 0 → `offline`; 409/5xx/null → `pending`; resto → `error`; guarda mensaje. |
| `sendPending()` | Si no hay cliente/pending lanza error; si `!writable` lanza `READ_ONLY` 409; marca `sending`; `client.submit(sent)`; si éxito verifica `newer`/`isLatest`, limpia pending y `adopt(evidence, newer && isLatest)`; ante 409 reintenta hasta 3 veces: `client.load()` remoto, si receipt ya contiene operationId adopta y libera; si checkpoint ya sellado igual; si no, genera nuevo `operationId` y `expectedCaseRevision = remote.revision`, guarda pending y reintenta; ante 400/422/409 con código `DELIVERABLE_*` libera pending, intenta `client.load()` y adopta remoto o falla/lanza; otros errores `fail` y lanza. |
| `submit(checkpoint, candidate)` | Si no hay `client.attemptId` error; si hay pending lo envía antes; crea pending `{operationId: randomUUID(), checkpoint, expectedCaseRevision: serverRevision ?? 0, snapshot: payload(candidate)}`; guarda en `pendingKey`; llama `sendPending()`. |
| `enqueueDraft(baseRevision, body)` | Actualiza snapshot local con estado/work; crea pending `checkpoint:'draft'`, `expectedCaseRevision: baseRevision`, `snapshot: body`; guarda pending y `sendPending()`. |
| `connect(nextClient, activityAttemptId)` | Ver §11.3. |
| `synchronize()` | Serializado; exige cliente; si no hay `attemptId` o estado `initializing` reconecta; si hay pending envía; si no, y no está `reportSubmitted` y estado no es `synchronized`, hace `submit('draft', snapshot)`. |
| `restoreServerCopy()` | Carga `client.load()`; si existe, guarda `conflict-backup:<timestamp>` local, limpia pending y adopta remoto. |
| `confirmFinalReceipt(receipt)` | Solo si `reportSubmitted` y hay recibo `report`; evita duplicado por `id`; guarda `finalReceipt` con `sync`. |
| `run(...)` | Ejecuta comando de dominio; si genera checkpoint y `requireServerConfirmation`, `await submit(checkpoint, candidate)` y devuelve `snapshot.state`; si no, `save(candidate)` y devuelve estado. En AndinaPay además maneja `retriedCheckpoint` para no duplicar una presentación ya aplicada. |
| `setWritable(value)` | Controla si el store local puede escribir (`registry.canWrite`). |

### 11.3 `connect()` server-first

Camino de producción (`requireServerConfirmation: true`):

1. Fija `client`, `activityIdForClient` y `sync({ status:'initializing', message:'Consultando el expediente del servidor.' })`.
2. `const remote = await client.load()` (hace `GET /registro/:activityId`, crea/vincula ledger si falta y `GET /attempts/:ledgerId`).
3. Limpia `pending = null`, escribe `'null'` en `pendingKey()` e ignora la cola local.
4. `sync({ activityAttemptId, attemptId: client.attemptId, finalReceipt: client.finalReceipt })`.
5. Si `remote` existe:
   - `adopt(remote)`: sobrescribe snapshot con el snapshot del servidor, guarda revisión/hash/recibos y escribe localStorage; en AndinaPay ajusta `noticeKey` al `noticeRead` del servidor.
   - No se envían borradores locales ni se comparan fingerprints: servidor gana.
6. Si `remote` es `null`:
   - en AndinaPay: `storage.setItem(noticeKey, '0')`;
   - `save({ ...normalizeSnapshot(null), persistence: { ...initialPersistence(), activityAttemptId, attemptId: client.attemptId, finalReceipt: client.finalReceipt, status: 'synchronized', message: 'Expediente inicializado desde el servidor.' } }, true)`;
   - no se llama `submit('draft', ...)`: un expediente vacío recién inicializado no crea actividad hasta que el usuario interactúe.
7. Si `client.load()`/red falla, `fail(cause)` deja el store en estado de error/offline; no recupera una copia local antigua como verdad.

Camino no-server-first (`requireServerConfirmation` falso; usado por pruebas unitarias o usos locales sin backend): conserva las ramas históricas de archivo por cambio de `activityAttemptId`, lectura de `pending` local, `sendPending`, `adopt` con detección de `localOnlyEdit` y `submit('draft')` si no hay remoto. **No debe usarse para nuevos flujos de producción**.

### 11.4 Componentes de conexión de cada caso

Cada caso tiene un componente `*Persistence.tsx` montado cuando `escenario.exercise.caseId` coincide:

| Caso | Componente | `CaseSubmissionClient` opciones específicas |
|---|---|---|
| AndinaPay | `AndinaPayPersistence.tsx` | Por defecto: `caseId 'cwe-321-andinapay'`, `versions` internas de AndinaPay, `ledgerStoragePrefix 'cybersim:andinapay'`. |
| Biblioteca Viva | `BibliotecaVivaPersistence.tsx` | `caseId 'cwe-89-bibliotecaviva'`, `versions: BV_CASE_VERSIONS`, prefijo `cybersim:bibliotecaviva`; store key incluye `scenarioRevisionId`. |
| Talento Andino | `TalentoAndinoPersistence.tsx` | `caseId 'cwe-434-talentoandino'`, `versions: TA_VERSIONS`, prefijo `cybersim:talentoandino`. |
| AndeanLogix | `AndeanLogixPersistence.tsx` | `caseId 'cwe-306-andeanlogix'`, `versions: AL_CASE_VERSIONS`, prefijo `cybersim:andeanlogix`. |
| Nube Andina | `NubeAndinaPersistence.tsx` | `caseId 'cwe-502-nubeandina'`, `versions: NUBEANDINA_CASE_VERSIONS`, prefijo `cybersim:nubeandina`. |

Cada `CaseConnection`:

- Crea el cliente con `useMemo` cuando hay `registry.attemptId` y `registry.modality`; `initialToken` capturado al crear el cliente evita que un cambio de `authToken` pase desapercibido; `onAuthenticationRequired: registry.requireSignIn`.
- Sincroniza `store.setWritable(registry.canWrite)` en efecto.
- Llama `store.connect(client, activityId)` una sola vez por `activityId` (`bound.current`).
- Si `client && registry.canWrite`: `setInterval(() => store.synchronize().catch(...), 15_000)` y listener `online`.
- Si `snapshot.persistence.status === 'pending'`: programa `store.synchronize()` a los **1800 ms** (reinicia el temporizador al cambiar `snapshot.revision` o estado).
- Si `registry.delivery` existe y el snapshot tiene recibo de checkpoint `report`: llama `store.confirmFinalReceipt(registry.delivery)`.
- El store mantiene `readOnly`/`canWrite`; en `evaluation` el backend/registro puede marcar el intento terminal.

### 11.5 Diferencia de almacenamiento entre AndinaPay y los demás casos

- AndinaPay usa clave `cybersim:andinapay:<student>:case` sin `scenarioRevision` y clave auxiliar `:notice`.
- Biblioteca Viva, Talento Andino, AndeanLogix y Nube Andina incluyen `scenarioRevisionId(escenario)` en la clave base; esto crea una copia distinta por revisión de escenario, aunque el arranque server-first ignora cualquier copia local previa para el intento activo.
- En todos los casos el `noticeRead`/`noticeShown` forma parte del snapshot y/o estado; el servidor conserva el snapshot confirmado (caseEvidence) y la validación de dominio decide qué fases requieren qué productos.

## 12. Sincronización, idempotencia y resolución de conflictos

### 12.1 Claves de idempotencia

| Flujo | Clave | Dónde se guarda | Comportamiento en replay |
|---|---|---|---|
| Creación de `registro_intento` | `creationKey` por `(id_estudiante, creation_key)` | `registro_intento` | Devuelve intento existente (`replayed:true`) si coincide slug y modalidad; si cambia modalidad `CREATION_CONFLICT`. |
| Creación de intento de ledger | `requestedAttemptId` | `intento_evidencia.id_intento` | `POST /attempts` existente devuelve `200 replayed` con el `AttemptRecord`. |
| Notas | `operationId` + `requestHash` | `registro_operacion` y `registro_nota_revision.operation_id` | Mismo hash devuelve `replayed:true`; distinto `409 IDEMPOTENCY_CONFLICT`. |
| Diagnóstico de actividad | `operationId` + `requestHash` | `registro_operacion` | Mismo hash devuelve diagnóstico; distinto `409 IDEMPOTENCY_CONFLICT`. |
| Entrega de actividad | `operationId` + `requestHash` | `registro_operacion` y `registro_entrega.attempt_id` único | Devuelve entrega existente `replayed:true`; no duplica. |
| Eventos | `eventId` + fingerprint | `registro_evento.event_id` | Mismo contenido aceptado sin duplicar; distinto rechazado `eventId: reused with different content`. |
| Evidencia de caso (`caseEvidence`) | `operationId` + `requestHash` dentro de `caseEvidence.receipts` | `intento_evidencia.record.caseEvidence` + `record.operations` | Mismo hash `replayed`; distinto `409 OPERATION_PAYLOAD_CONFLICT`; si `expectedCaseRevision` no coincide `409 revision-conflict`. |
| Comandos generales del ledger | `operationId` | `record.operations` | `AttemptService.execute` devuelve `replayed` si ya existe; `expectedRevision`/`sequence` protegen la revisión. |

### 12.2 Revisiones y concurrencia

- **Registro de actividad:** `writer_session_id` + `writer_generation` + `lease_expires_at` (90 s) impiden dos escritores activos. `openSession` sin `force` con lease vigente de otra sesión devuelve `409 WRITER_CONFLICT`; `force:true` (botón «Continuar aquí») incrementa generación y desplaza al otro escritor. Heartbeat cada 30 s. `assertWriter` en notas/diagnóstico/entrega exige sesión/generación si el intento tiene lease vigente.
- **Notas:** `expectedRevision` CAS sobre `registro_nota.current_revision`; conflicto devuelve `VERSION_CONFLICT` con `currentRevision`. El cliente reintenta agregando una nueva revisión sobre la última del servidor.
- **Eventos:** `client_sequence` único por sesión y `server_sequence` global asignado por PostgreSQL. Conflictos de secuencia (`409`) se re-sellan en cliente con secuencias nuevas; eventos tardíos se guardan con `late=true`.
- **Ledger de caso:** `expectedCaseRevision` controla `caseEvidence.revision`; `expectedRevision` (en `service.execute`) controla `record.revisions`; `sequence` en `intento_evidencia` es CAS atómico. Dos escrituras concurrentes con la misma secuencia producen un `applied` y un rechazo `revision-conflict`/`persistence-failure`.
- **Borradores de anotación:** last-write-wins por `updatedAt` al abrir; el servidor `upsert` por `(attempt_id, scope_key)` incrementa `version`; no producen conflicto visible.

### 12.3 Tratamiento de errores HTTP y estados de sincronización

**ActivityRegistryProvider (`registryRequest`):**

| Situación | Acción del proveedor |
|---|---|
| `401` | `requireSignIn()`, `syncState='blocked'`, detiene flush; no borra cola. |
| `403` en bootstrap | `status='blocked'`; no crea otro intento. |
| `403/404` en flush de eventos | `StopFlushError('blocked')`, no recrea intento. |
| `404` en bootstrap de intento | Limpia `attempt:<slug>`, error «El intento ya no existe...». |
| `409` en operación | `rebaseOperation`; si no reconcilia, cuarentena `dead` y continúa. |
| `409` en lote de eventos | Re-sella sesión/secuencia y reintenta una vez. |
| `413` en lote | `RetryableError` (dividir/ajustar en reintento). |
| `422` en lote | `RetryableError` con aviso de elemento inválido. |
| `429` | `RetryableError` con espera. |
| `5xx` / red | `RetryableError`, backoff con jitter; `syncState='offline'`. |
| `navigator.onLine === false` | `syncState='offline'` sin petición. |

**Case store (`CaseSubmissionClient`):**

| Error | Acción |
|---|---|
| Red/timeout (`status 0`) | `fail()` marca `offline`; `pending` queda en memoria/localStorage; reintento por temporizador/online/15s. |
| `401` | `onAuthenticationRequired` + `AUTH_REQUIRED`; no borra trabajo local. |
| `403` lectura/servidor | bootstrap `blocked`/error según proveedor; no recrea intento. |
| `404` intento | Proveedor limpia referencia y muestra error; caso no recibe conexión nueva hasta reintento. |
| `409` revisión de caso | `sendPending` carga remoto; si la operación ya está en recibos adopta; si checkpoint ya sellado adopta; si no, reenvía con nuevo `operationId` y `expectedCaseRevision=remote.revision` hasta 3 intentos. |
| `409` versión de ledger / `CASE_VERSION_MISMATCH` | `fail()`/`error`; no se corrige automáticamente; requiere revisar versión del cliente/servidor. |
| `409` `DELIVERABLE_*` / `400` / `422` | No reintenta igual; `releasePending`, intenta `client.load()` y adopta remoto o muestra error; permite corregir el campo. |
| `5xx` | `pending`/`offline` con reintento. |
| Respuesta sin recibo del `operationId` | `502 INVALID_RECEIPT`; conserva solicitud para reintentar. |

### 12.4 Regla de reconciliación post-cambio server-first

- En el arranque, la cola y el snapshot local no se leen como fuente; `connect` descarta pending y adopta servidor/estado limpio.
- En la misma sesión, `pending` en memoria/localStorage permite reintentar una petición ya iniciada; si la respuesta se pierde, el `operationId` evita duplicar y el servidor devuelve el recibo correspondiente.
- Si se cierra el navegador con una solicitud pendiente no confirmada, en el próximo arranque se limpia (no se reenvía); el estado vuelve a lo que el servidor tenga confirmado. Esto es deliberado por el contrato server-first.

## 13. Referencia HTTP de endpoints

### 13.1 Prefijos, autenticación y límites de cuerpo

- `/registro` se monta en `apps/backend/src/server.ts` con `express.json({ limit: '700kb' })`; el router aplica `authMiddleware` y cada ruta exige rol estudiante o profesor según corresponda.
- `/attempts/:attemptId/case-evidence` se monta antes del JSON general con `express.json({ limit: '2mb' })`, `authMiddleware` y `createCaseEvidenceRouter(attemptService)`.
- `/attempts` se monta con `express.json({ limit: '32kb' })` global y `authMiddleware`.
- Formato de error de `ActivityController`: `{ success:false, error:{ code, message, details } }`; en `/attempts` y `/attempts/:id/case-evidence` los rechazos del ledger usan `{ status:'rejected', code, errors }` (con códigos HTTP mapeados). `CaseSubmissionClient` acepta `payload.code` o `payload.error.code`.
- Todos los cuerpos JSON usan `content-type: application/json`; `CaseSubmissionClient` añade `Authorization: Bearer <authToken>` y timeout de 15 s por petición.

### 13.2 `/registro` (ActivityRegistry)

| Método y ruta | Rol | Cuerpo / query | Respuesta / errores relevantes |
|---|---|---|---|
| `POST /registro/` | estudiante | `creationKey`, `scenarioSlug`, `scenarioRevisionId?`, `scenarioContentHash?`, `caseId?`, `caseLedgerAttemptId?`, `progressId?`, `courseId?`, `modality` (`evaluation|practice`), `appVersion`, `instrumentationVersion`, `storageVersion`, `previousAttemptId?` | `201` nuevo o `200` `replayed` con `{status:'ok', attempt, course, replayed}`. `400` validaciones (`INVALID_CREATION_KEY`, `INVALID_SCENARIO`, `INVALID_MODALITY`, `INVALID_STORAGE_VERSION`, `INVALID_VERSIONS`, etc.); `403 COURSE_FORBIDDEN`; `409 CREATION_CONFLICT`, `COURSE_SELECTION_REQUIRED`, `COURSE_REQUIRED_FOR_EVALUATION`, `SCENARIO_REVISION_MISMATCH`; `422 PRACTICE_CANNOT_JOIN_COURSE`, `SCENARIO_REVISION_NOT_FOUND`, `PROGRESS_NOT_VERIFIABLE`, `PREVIOUS_ATTEMPT_NOT_FOUND`; `404 LEDGER_NOT_FOUND`. |
| `GET /registro/` | estudiante | — | `{status:'ok', attempts: TeacherAttemptSummary[]}` ordenados `created_at DESC`; campos `attemptId`, `studentId`, `courseId`, `scenarioSlug`, `status`, `modality`, `createdAt`, `deliveredAt`, `hasRegister`. |
| `GET /registro/:attemptId` | estudiante propietario | — | `{status:'ok', attempt}`; `404 NOT_FOUND`; `403 FORBIDDEN`. |
| `POST /registro/:attemptId/sessions` | estudiante propietario | `sessionId` (<=64), `clientKind?` (<=32), `force?` | `201 {status:'ok', attempt, session:{id,generation,...}, lastClientSequence}`; `409 WRITER_CONFLICT` (otra sesión activa con lease vigente sin `force`), `SESSION_CLOSED`, `ATTEMPT_CLOSED`, `ATTEMPT_ABANDONED`, `SESSION_OWNED_BY_OTHER_ATTEMPT`. |
| `POST /registro/:attemptId/sessions/:sessionId/heartbeat` | estudiante | `generation` | Renueva lease 90 s; `{status:'ok', attempt}`; `409 STALE_WRITER_SESSION`. |
| `POST /registro/:attemptId/sessions/:sessionId/close` | estudiante | `generation`, `reason?` (<=120) | Cierra sesión y `session.ended`; devuelve `{status:'ok', attempt}`; si el intento ya está `delivered` devuelve el intento. |
| `POST /registro/:attemptId/abandon` | estudiante | `sessionId`/`generation` (por body o headers `x-writer-session`/`x-writer-generation`), `reason?` | Marca intento `abandoned`; `409 ATTEMPT_CLOSED` si ya entregado. |
| `POST /registro/:attemptId/link-ledger` | estudiante | `ledgerAttemptId` <=64 | Enlaza ledger; `409 LEDGER_ALREADY_LINKED`, `ATTEMPT_CLOSED`; `404 LEDGER_NOT_FOUND`; `403 FORBIDDEN`; `409 LEDGER_CASE_MISMATCH`. |
| `POST /registro/:attemptId/events` | estudiante | `sessionId`, `generation`, `events[]` (máx. 50 por lote; 512 KiB por lote; 64 KiB por evento) | `200 {status:'ok', accepted:[eventId], rejected:[{index,eventId,errors}], late:boolean}`; `400 INVALID_BATCH`; `413 BATCH_TOO_LARGE`; `409 STALE_WRITER_SESSION`/`EVENT_CONFLICT`; `409 ATTEMPT_ABANDONED`. |
| `GET /registro/:attemptId/events` | estudiante | `cursor` (default 0), `limit` (default 50, máximo 100) | `{status:'ok', events, nextCursor}` paginado por `serverSequence`. |
| `GET /registro/:attemptId/notes` | estudiante | `includeArchived=1` opcional | `{status:'ok', notes}` con revisiones ordenadas. |
| `GET /registro/:attemptId/notes/:noteId` | estudiante | — | `{status:'ok', note}`; `404 NOT_FOUND`. |
| `POST /registro/:attemptId/notes` | estudiante | `operationId` (<=64), `noteId?`, `scopeKey` (<=300), `title?` (<=300), `text`, `noteType?`, `resourceRefs?`, `expectedRevision?`, `clientCreatedAt?`, `sessionId?`/`generation?` | `201` nueva o `200` replay `{status:'ok', note, replayed, revisionCreated}`; `422 INVALID_NOTE`/`INVALID_NOTE_TYPE`/`TOO_MANY_REFERENCES`; `409 VERSION_CONFLICT`, `NOTE_ARCHIVED`, `IDEMPOTENCY_CONFLICT`, `WRITER_CONFLICT`, `EXPECTED_REVISION_REQUIRED`. |
| `POST /registro/:attemptId/notes/:noteId/archive` | estudiante | `operationId`, `expectedRevision`, sesión/generación opcional | `{status:'ok', note}`; `409 VERSION_CONFLICT`/`IDEMPOTENCY_CONFLICT`. |
| `POST /registro/:attemptId/notes/:noteId/restore` | estudiante | Igual que archive | `{status:'ok', note}`. |
| `GET /registro/:attemptId/drafts` | estudiante | — | `{status:'ok', drafts}`. |
| `PUT /registro/:attemptId/drafts/:scopeKey` | estudiante | `text`, `noteType?`, `resourceRefs?` | `{status:'ok', draft}` (upsert por scope, incrementa `version`); `422 INVALID_DRAFT`. |
| `DELETE /registro/:attemptId/drafts/:scopeKey` | estudiante | — | `204` sin cuerpo; borra borrador por intento+scope. |
| `GET /registro/:attemptId/diagnosis` | estudiante | — | `{status:'ok', diagnosis}` ordenado por `sealed_at_server ASC`. |
| `POST /registro/:attemptId/diagnosis` | estudiante | `operationId` (<=64), `kind` (`initial|amendment|explanation`), `text`, `citedRefs?`, `context?`, sesión/generación opcional | `201 {status:'ok', diagnosis}`; `422 DIAGNOSIS_REQUIRED`; `409 DIAGNOSIS_ALREADY_SEALED`, `LEDGER_DIAGNOSIS_REQUIRED`, `IDEMPOTENCY_CONFLICT`, `WRITER_CONFLICT`. |
| `GET /registro/:attemptId/delivery` | estudiante propietario | — | `{status:'ok', delivery: ActivityDelivery|null}`. |
| `POST /registro/:attemptId/delivery/prepare` | estudiante | `{}` | Devolución `{status:'ok', preparation:{attempt, ledger, notes, drafts, diagnosis, cutoff, pendingDrafts, syncNote}}`; pasa intento a `finalizing` si estaba activo/pausado. |
| `POST /registro/:attemptId/delivery/cancel` | estudiante | `{}` | Si estaba `finalizing`, vuelve a `active`; devuelve `{status:'ok', attempt}`. |
| `POST /registro/:attemptId/delivery/confirm` | estudiante | `operationId` (<=64), `declaredLimits?`, sesión/generación opcional | `201` nueva o `200` replay `{status:'ok', delivery, replayed}`; `409 ATTEMPT_ABANDONED`, `LEDGER_NOT_DELIVERED`, `CASE_REPORT_NOT_SUBMITTED`, `IDEMPOTENCY_CONFLICT`, `WRITER_CONFLICT`; `404` si falta delivery en replay. |
| `GET /registro/docente/estudiante/:studentId` | profesor propietario de curso | — | `{status:'ok', attempts}` de intentos de estudiantes en sus cursos; `403 FORBIDDEN` si no es profesor; `400 INVALID_STUDENT`. |
| `GET /registro/docente/:attemptId/export` | profesor propietario del curso del intento | — | `200` JSON con cabeceras `Content-Type: application/json; charset=utf-8`, `Content-Disposition: attachment; filename="cybersim-registro-...json"`, `Cache-Control: no-store`; `403 FORBIDDEN_PERSONAL_PRACTICE`/`FORBIDDEN`; `404 NOT_FOUND`; `500 EXPORT_CONTRACT_VIOLATION`. |

### 13.3 `/attempts` y ledger de evidencia

| Método y ruta | Rol | Cuerpo / cabeceras | Respuesta / errores |
|---|---|---|---|
| `POST /attempts` | estudiante autenticado | `caseId`, `versions` (`task, form, fixtures, engine, verifier, rubric, aids`), `practice?`, `requestedAttemptId?` | `201 {status:'applied', record, operation, exposure}` o `200 {status:'replayed', record, operation:null, exposure:null}` si `requestedAttemptId` ya existe; rechazo `403/404/409/422/503` según código del ledger. |
| `GET /attempts/:attemptId` | estudiante propietario (se valida por seudónimo de actor) | — | `200 {status:'ok', record}`; `403 forbidden`, `404 not-found`, `409/422 version-mismatch/...`. |
| `POST /attempts/:attemptId/commands` | estudiante propietario | Comando `LedgerCommand` (`operationId`, `expectedRevision`, `kind` y campos específicos) | `200 {status:'applied'|'replayed', record, operation, exposure}` o rechazo `{status:'rejected', code, errors}`; `409 revision-conflict`, `503 persistence-failure`, etc. |
| `POST /attempts/:attemptId/case-evidence` | estudiante propietario | `operationId`, `expectedCaseRevision`, `checkpoint`, `snapshot` (claves exactas; límite 2 MB) | `200 {status:'applied'|'replayed', record, operation}`; rechazo `{status:'rejected', code, errors}` con HTTP `403/404/409/503/422`; errores de validación/prepare/notas `400/409/422` con `{success:false,error:{...}}` si los lanza el controlador. |

### 13.4 Cabeceras de escritor

`ActivityController.writerOf` acepta:
- `sessionId` en body o cabecera `x-writer-session`;
- `generation` en body o cabecera `x-writer-generation`;
- si falta uno, `INVALID_WRITER_SESSION` 400. Los endpoints que permiten escritura sin writer (`putDraft`, `deleteDraft`, lectura) no lo exigen; `saveNote`, `setNoteState`, `saveDiagnosis`, `confirmDelivery` sí lo usan si el intento tiene lease activo.

## 14. Estados, bloqueos y mensajes de interfaz

### 14.1 Estado del registro

- `RegistryStatus`: `initializing` (mostrando «Preparando registro» si aplica), `ready`, `course-selection` (modal «Selecciona el curso»), `other-session` (modal «Este intento está abierto en otra sesión» con «Continuar aquí»), `auth-required` (modal «Vuelve a iniciar sesión»), `blocked` (modal de registro no disponible/reintentar), `error` (banner de error con reintentar).
- `ActivityRegistryHost` muestra:
  - banner de error con botón «Reintentar» ejecutando `registry.retry`;
  - modal de curso con `selectCourse(courseId)`;
  - modal de otra sesión con `continueHere()`;
  - modal de autenticación con `requireSignIn`;
  - modal de bloqueo cuando `status='blocked'` y no hay error;
  - aviso de lectura (`readOnly`) y avisos de sincronización.
- `ActivityRegistryProvider` muestra estado `storageWarning` si IndexedDB no es durable.

### 14.2 Estado de sincronización

| `SyncState` | Significado |
|---|---|
| `synchronized` | No hay eventos/operaciones pendientes; último flush correcto. |
| `pending` | Hay pendientes o se está a la espera de enviar; temporizador de debounce/15 s/online activo. |
| `offline` | Fallo de red/5xx o `navigator.onLine=false`; backoff activo. |
| `blocked` | No se puede sincronizar (sesión no abierta, 403/404, storage no durable). |
| `conflict` | Estado reservado para conflicto no resuelto; los conflictos de nota/caso se reconcilian automáticamente en la mayoría de flujos. |

### 14.3 Estado de edición de anotación (`EditorState`)

`clean` (sin cambios), `draft` (editando con texto), `saving` (guardando), `saved` (confirmada por servidor), `error` (error de guardado/validación), `conflict` (reservado).

### 14.4 Persistencia de caso (`CasePersistence.status`)

| Estado | Significado |
|---|---|
| `initializing` | Consultando expediente del servidor; UI bloquea escritura. |
| `synchronized` | Snapshot local refleja último estado confirmado del servidor. |
| `pending` | Hay cambios locales esperando sincronización; debounce 1,8 s / intervalo 15 s / online. |
| `sending` | Solicitud de evidencia en curso (`sendPending`). |
| `offline` | Fallo de red/5xx/0; se reintentará. |
| `conflict` | Estado reservado para conflictos de persistencia. |
| `error` | Rechazo no reintentable/validación; se muestra el mensaje. |

Los mensajes de estado visibles incluyen «Sin conexión; tu trabajo se sincronizará automáticamente», «No se pudo sincronizar; se reintentará automáticamente», «Expediente inicializado desde el servidor.», «Expediente confirmado en el servidor.» y los avisos de producto/cierre de fases.

## 15. Pruebas y verificación del flujo

La lógica de este flujo se verifica con pruebas de distintos niveles (ver [estándar oficial de testing](estandar-de-testing.md)):

- **Frontend unitarias/componentes:**
  - `apps/frontend/tests/andinaPayProgress.test.ts`: reglas de fases, diagnóstico, intervención, entrega, bloqueos, persistencia local y server-first (incluye casos de arranque limpio, descarte de copia local y adopción de evidencia del servidor).
  - `apps/frontend/tests/serverFirstCaseStores.test.ts`: parámetros comunes de los cinco almacenes (`read()` limpio con confirmación y `connect()` que descarta estado local cuando el servidor no tiene evidencia).
  - `apps/frontend/tests/activityStorage.test.ts`: `clearAttempt` sólo borra el intento indicado.
  - `apps/frontend/tests/components/activity-registry-server-first.component.test.tsx`: bootstrap consulta primero `GET /registro/`, ignora un intento local viejo y sobrescribe referencias locales con el intento del servidor.
  - `apps/frontend/tests/integration/case-persistence.integration.test.ts`: sincronización real del store con `CaseSubmissionClient`/`submitCaseEvidence`, reintentos, conflicto de revisión, entrega completa, recibo final y comportamiento offline.
- **Backend unitarias/integración:**
  - `apps/backend/tests/ActivityRegistry.test.ts`: creación/resumen, sesiones, writers, eventos, notas, borradores, diagnóstico, entrega, exportación y reglas de negocio.
  - `apps/backend/tests/NoteSelections.test.ts`: validación de selecciones de notas.
  - `apps/backend/tests/integration/http/attempt.integration.test.ts`: Express + HTTP real para intentos/evidencia.
  - `apps/backend/tests/integration/postgres/persistence.pg.test.ts` y `auth-http.pg.test.ts`: persistencia real PostgreSQL, compare-and-swap, JWT, roles y propiedad.
  - `apps/frontend/tests/integration/case-persistence.integration.test.ts`: integración frontend–backend con PostgreSQL real/ledger.

Al añadir un nuevo caso o cambiar el contrato, **DEBEN** añadirse pruebas que cubran: arranque server-first, creación idempotente, nota/revisión, checkpoint de diagnóstico/técnico/informe, conflicto de revisión y recibo de operación; y ejecutarse las validaciones indicadas por el estándar de testing.

## 16. Cómo reutilizar el flujo en nuevos niveles o ejercicios

Checklist obligatorio para un nivel/ejercicio nuevo:

1. **Definir el dominio en `@cybersim/exercises`.** Crear el modelo/estado/trabajo del caso, sus comandos, validadores, fixtures y funciones de preparación (`prepare<Caso>Snapshot`) que el backend usará para normalizar/validar cada checkpoint. Documentar sus versiones (`versions`) y los productos que corresponden a `diagnosis`, `technical`, `report`.
2. **Definir el contrato de eventos y referencias.** Añadir los tipos/recursos propios reutilizando `ActivityResourceRef` y el catálogo cerrado de eventos cuando corresponda; los `resourceId` deben ser estables de manifiesto/dominio y las notas deben llevar el `scenarioRevisionId` correcto.
3. **Registrar el caso en el ledger del backend.** Añadir entrada en `CASES` de `CaseEvidenceController` con `fixtures`, `verifier`, `batteryId`, `prepare` y `studentTests`. Si requiere almacenamiento/SQL, implementar su puerto en backend; no usar mocks de Prisma ni SQLite si la garantía es PostgreSQL real.
4. **Definir el `caseId` y versiones del cliente.** Crear el `*Persistence.tsx` que monte `CaseSubmissionClient` con `caseId`, `versions` del paquete y `ledgerStoragePrefix` propio; usar `scenarioRevisionId(escenario)` en la clave local si el caso lo requiere. Registrar el componente en el host/escenario correspondiente.
5. **Crear el store local siguiendo `caseProgress`.** Reutilizar el patrón de snapshot `state/work/revision/storageError/persistence`, `payload`, `fingerprint`, `save`, `sync`, `adopt`, `sendPending`, `submit`, `enqueueDraft`, `connect` server-first, `synchronize`, `restoreServerCopy`, `confirmFinalReceipt` y comandos. No crear una arquitectura de persistencia alternativa en otro archivo.
6. **Definir los checkpoints y su orden.** Todo caso con evaluación debe usar los checkpoints `diagnosis → technical → report` (o justificar una adaptación) y validar en `prepare`/`planCaseEvidence` las reglas de dominio de cada uno. La entrega técnica debe requerir diagnóstico sellado y batería independiente del servidor; el informe debe requerir entrega técnica y texto de informe.
7. **Integrar con la actividad y las notas.** Reutilizar `ActivityRegistryProvider` para notas, recursos y diagnóstico narrativo; los entregables que seleccionen notas deben enviar copias exactas de revisión y ser validadas por `validateDeliverableNoteSelections`. No duplicar un editor de notas ni un almacén de borradores.
8. **Definir el almacenamiento local y su limpieza.** Usar las claves documentadas en §4; no incluir el intento local como autoridad de arranque; al iniciar, consultar servidor y limpiar colas del intento antiguo/actual. Dejar explícito qué se guarda en `localStorage` y qué en IndexedDB.
9. **Definir autorización y propiedad.** Toda ruta nueva debe usar `authMiddleware` + rol correspondiente y derivar el actor del JWT; las lecturas de estudiante solo sobre sus intentos, las de docente solo sobre cursos propios y nunca prácticas personales.
10. **Definir límites y errores.** Aplicar los límites de `ACTIVITY_LIMITS` y los límites de tamaño de Express (`700kb` registro, `2mb` case-evidence, `32kb` resto si no se amplía justificadamente); documentar los códigos de error nuevos y su tratamiento en cliente.
11. **Añadir pruebas de flujo completas.** Como mínimo: creación idempotente del intento; bootstrap server-first con copia local vieja; nota con revisión y conflicto; diagnóstico/checkpoint con recibo; conflicto de revisión del caso; entrega de registro y exportación; pruebas PostgreSQL reales si hay SQL/transacciones; pruebas de componentes si hay UI.
12. **Actualizar documentación y sincronizar escenarios.** Actualizar esta guía, el contrato de escenarios y la documentación de arquitectura; recordar que `db:sync-scenarios` exige incrementar `revision` del manifiesto cuando cambia su contenido y que `migrate`/`tools` debe construirse con el código vigente.

### 16.1 Invariantes que nunca deben romperse

- El arranque consulta primero al servidor y no muestra datos locales como autoridad.
- Los productos confirmados requieren recibo del servidor; la UI no los marca sellados antes de la respuesta.
- Toda operación reintentable tiene `operationId` y el servidor valida `requestHash` antes de aceptar replay.
- Los eventos llevan `eventId` estable y `clientSequence` único por sesión; los rechazados no se descartan en silencio.
- La autorización se comprueba en backend por actor autenticado y propiedad del recurso; nunca por un id del body.
- Las notas son inmutables por revisión; una edición nunca sobrescribe una revisión anterior.
- Los checkpoints de caso son inmutables y se ordenan `diagnosis → technical → report`.
- Un intento entregado es de solo lectura; los eventos tardíos no reescriben la entrega.
- La copia local sólo es caché/outbox de sesión; al reiniciar se limpia y se reconstruye desde el servidor.
- Las pruebas nuevas no deben introducir E2E/WebGL ni servicios externos reales; seguir el estándar de testing.

## 17. Limitaciones, riesgos y mantenimiento

- **Escritura local durante la sesión:** aunque el arranque es server-first, durante la sesión los borradores y eventos se conservan primero en `localStorage`/IndexedDB como caché/outbox y luego se sincronizan. Si se requiere que ninguna escritura local preceda al servidor, debe cambiarse explícitamente el contrato de `save`/`record` en una tarea separada; actualmente el arranque sí descarta lo local no confirmado.
- **Dependencia de IndexedDB:** en evaluación, `canWrite` exige `storageDurable`; sin IndexedDB se bloquea el guardado para no perder evidencia. En práctica se permite memoria, pero se avisa.
- **Sin fallback local en bootstrap:** si el servidor no responde en el arranque, el registro queda en `error`; no se hidrata una copia local antigua como verdad. Es la consecuencia buscada del contrato server-first.
- **Revisión de escenario:** cambiar el contenido de un manifiesto sin incrementar `revision` provoca que `db:sync-scenarios` falle (`Revision ... is immutable; increment the revision`). Si la base se creó con una imagen antigua, el frontend actual puede recibir `SCENARIO_REVISION_NOT_FOUND`; reconstruir `migrate`/`tools` y sincronizar con el código vigente.
- **`downloadOwn` y exportación:** el frontend invoca `GET /registro/docente/:attemptId/export` para `downloadOwn()`, pero `ActivityController` protege esa ruta con `requireProfesor` y solo existe `exportForTeacher`. Para estudiantes actualmente no hay ruta de exportación propia; si se necesita, debe añadirse una ruta autorizada específica con validación de propiedad y prueba de integración.
- **Múltiples intentos del mismo escenario:** el bootstrap elige la primera coincidencia de `scenarioSlug` en la lista ordenada por `created_at DESC`. Si en el futuro se permiten varios intentos activos simultáneos del mismo escenario/modalidad, debe definirse explícitamente una regla de selección (por modalidad, estado, `previousAttemptId` o identificador de intento) y reflejarse aquí.
- **Hook heredado:** `apps/frontend/src/visual/features/andinapay/hooks/useAndinaPayAttempt.ts` existe pero no está referenciado por el flujo actual del proveedor/store; no debe usarse para nuevas integraciones sin revisar su contrato.
- **Copia de código por caso:** los cinco `caseProgress.ts` repiten estructura; cualquier cambio transversal de sincronización debe aplicarse en los cinco (o extraerse a un módulo compartido en una tarea de refactorización con pruebas), sin dejar casos con comportamientos divergentes.
- **Límites de Express y payload:** `/registro` limita el cuerpo a 700kb; un snapshot de caso excesivamente grande puede fallar con 413. `/attempts/:attemptId/case-evidence` admite hasta 2mb. Los snapshots deben mantenerse compactos y basados en referencias/estado, no en copias masivas de materiales.
- **Tests/estado:** la validación del flujo con PostgreSQL real se cubre en los tests de integración; los cambios futuros en tablas, constraints o endpoints deben actualizar las pruebas y ejecutar `pnpm test:integration` según el estándar.

## 18. Mapa de archivos y referencias

| Archivo / módulo | Responsabilidad |
|---|---|
| `apps/frontend/src/visual/features/activity-registry/ActivityRegistryProvider.tsx` | Bootstrap server-first, sesión, heartbeat, eventos, flush FIFO de operaciones y eventos, notas, diagnóstico, entrega, contexto React. |
| `apps/frontend/src/visual/features/activity-registry/core/storage.ts` | IndexedDB `cybersim-activity` y fallback en memoria; outbox y cuarentena. |
| `apps/frontend/src/visual/features/activity-registry/core/api.ts` | `registryRequest`, `downloadRegistryExport`, manejo de `RegistryApiError` y descarga blob. |
| `apps/frontend/src/visual/features/activity-registry/core/resources.ts` | `scenarioRevisionId`, `makeRef`, refs de dispositivos/escena/archivos/repositorio/herramientas y `scopeKeyOf`. |
| `apps/frontend/src/visual/features/activity-registry/components/` | `ActivityRegistryHost`, `Bitacora`, `AnnotationPanel`, `AnnotationModeControl` y UI de gates/avisos. |
| `apps/frontend/src/visual/features/andinapay/state/CaseSubmissionClient.ts` | Cliente HTTP del ledger de caso: `load`, `submit`, ledger/link, validación de recibos. |
| `apps/frontend/src/visual/features/*/state/caseProgress.ts` | Snapshot, `persistence`, comandos de dominio, server-first `connect`, `submit`, `sendPending`, reintentos y conflictos. |
| `apps/frontend/src/visual/features/*/components/*Persistence.tsx` | Conexión del store del caso con `ActivityRegistryProvider`/`CaseSubmissionClient`; temporizadores y recibo final. |
| `apps/frontend/src/visual/features/*/hooks/use*Case.ts` | Suscripción `useSyncExternalStore` al store del caso. |
| `apps/frontend/src/data/escenarios/escenario*.ts` | Manifiestos publicados, `contentHash` y revisión que se sincronizan a `revision_escenario`. |
| `apps/backend/src/activity-registry/infrastructure/ActivityController.ts` | Rutas HTTP `/registro` y validación de entrada. |
| `apps/backend/src/activity-registry/application/ActivityRegistryService.ts` | Reglas de creación, sesión, eventos, notas, borradores, diagnóstico, entrega y exportación. |
| `apps/backend/src/activity-registry/infrastructure/PrismaRegistryRepository.ts` | Persistencia PostgreSQL, transacciones, compare-and-swap de sesiones/notas/entrega, mapping filas↔tipos. |
| `apps/backend/src/attempt/infrastructure/AttemptController.ts` | HTTP `/attempts` y `/attempts/:id/commands`. |
| `apps/backend/src/attempt/infrastructure/CaseEvidenceController.ts` | HTTP `/attempts/:attemptId/case-evidence`, handlers por caso, preparación y batería independiente. |
| `apps/backend/src/attempt/infrastructure/noteSelections.ts` | Validación de copias de notas congeladas en entregables. |
| `apps/backend/src/attempt/infrastructure/PrismaAttemptStore.ts` | Persistencia `intento_evidencia` con `sequence` CAS y validación de `AttemptRecord`. |
| `packages/attempt-ledger/src/` | `AttemptService`, comandos, `planCaseEvidence`, reglas de ledger y CAS de secuencia. |
| `packages/scenario-contract/src/activity.ts`, `attempt.ts`, `caseEvidence.ts` | Contratos compartidos de eventos, intentos, checkpoints y validaciones. |
| `packages/exercises/src/` | Dominio de casos, versiones, `prepare*Snapshot` y validadores de entregables. |
| `apps/backend/prisma/schema.prisma` y `apps/backend/prisma/migrations/` | Esquema PostgreSQL y migraciones versionadas (`20261127120000_activity_registry`, `20261020000000_modular_scenario_revisions`, `20261028120000_attempt_evidence`, etc.). |
| `apps/backend/scripts/sync-scenarios.ts` e `infra/db-init.mjs` | Sincronización de revisiones de escenario y arranque de migraciones/seed/sync. |
| `docs/architecture/registro-actividad-y-anotaciones.md`, `docs/architecture/intento-evidencia.md` | Documentos de arquitectura relacionados; conservar y actualizar si cambia el contrato. |

### 18.1 Convenciones de mantenimiento

- Cualquier modificación al flujo **DEBE** actualizar esta guía y las pruebas indicadas en §15.
- Los nuevos campos de eventos, notas, snapshots o checkpoints **DEBEN** declararse primero en `@cybersim/scenario-contract` o `@cybersim/exercises` y luego consumirse en backend y frontend; nunca duplicar literales de contrato entre capas.
- Las migraciones de esquema **DEBEN** ser aditivas cuando sea posible y versionadas; no editar migraciones existentes ya aplicadas.
- Las pruebas de integración **DEBEN** ejecutarse con el runner de `docs/guides/tests-de-integracion.md`/estándar de testing; no introducir dependencias externas reales ni E2E.
