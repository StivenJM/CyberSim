# Implementación de los ejercicios

Estado técnico de los cinco casos del conjunto 2.0. Cada caso tiene modelo de dominio cerrado y
verificador propio en `packages/exercises`; el banco de pruebas ejecuta la batería real.

## Integración con los escenarios

Los cinco escenarios siguen en el selector e integran su flujo de investigación, intervención,
verificación, entrega e informe en la oficina 3D y en el escritorio simulado. BibliotecaViva usa
un perfil simplificado de un solo filtro y SQLite en un worker; la ficha completa se conserva como
especificación separada. La estrategia vigente no usa E2E/Playwright: la cobertura se reparte entre
dominio, componentes React aislados, integración HTTP y PostgreSQL real.

## Casos

| Caso | Módulo | Estado inicial | Ruta de referencia | Comprobaciones |
|---|---|---|---|---|
| AndinaPay (CWE-321) | `src/andinapay` | token filtrado en `.env`, copia R01/R02 con K1 | rotar `SETTLEMENT_ARCHIVE_TOKEN` → reiniciar `app-payments` (recuperación y prevención aplicadas por el reinicio) | B1, B2, Q1–Q3, C1–C5 |
| BibliotecaViva (CWE-89) | `src/bibliotecaviva` | concat, un título, sesión S101, SQLite en worker | separar consulta y valores, identidad de sesión, prueba del reporte | BV-S-B, BV-S-Q, BV-S-C, BV-S-report |
| TalentoAndino (CWE-434) | `src/talentoandino` | recepción pendiente de revisión; almacenamiento privado y descarga autorizada fijos | comprobar contenido antes de admitir en `servicio/documentos.py`, aislar o eliminar LG02/LG03, guardar y cargar en Despliegue | TA-B1, TA-B2, TA-Q1–Q6, TA-C1 |
| AndeanLogix (CWE-306) | `src/andeanlogix` | ui_only, bypass activo, ingreso público | server_roles, sin bypass, ops_only | B306, Q306, C306 |
| NubeAndina (CWE-502) | `src/nubeandina` | N0, commit eager | N6 (o N3/N4) + staged | NA-B1, NA-B2, NA-Q1–Q6, NA-C1 |

## Qué demuestra cada verificador

- **AndinaPay** descifra los siete envelopes AES-256-GCM publicados con WebCrypto y exige
  `ciphertext || tag`; una clave, tag o AAD incorrectos devuelven `AUTHENTICATION_FAILED` sin texto
  parcial. La recuperación completa exige recifrado con plaintext conservado y lectura posterior.
- **BibliotecaViva** ejecuta SQLite real con `node:sqlite` en el servidor y pruebas, y `sql.js` en
  un worker aislado dentro del navegador. El perfil de la oficina comprueba las búsquedas
  habituales, la sesión S102, el porcentaje literal, el apóstrofo, la búsqueda del reporte y la
  ausencia de mutación. El modelo completo conserva su batería B89/Q89/C89 sin debilitarse.
- **TalentoAndino** clasifica el catálogo inerte T01–T13 y el inventario LG01–LG03. En el flujo de
  recepción, los envíos válidos quedan pendientes al iniciar; al comprobar contenido se admite
  según el análisis, se rechaza el contenido inválido y se conserva pendiente el resultado no
  concluyente. El almacenamiento privado con clave generada y la descarga autorizada son fijos, y
  el fallo del analizador se distingue de un rechazo. La rama histórica de políticas conserva los
  límites, el contraste P0 y la cuarentena/migración para intentos anteriores.
- **AndeanLogix** despacha 144 peticiones (seis identidades × tres acciones × dos métodos × dos redes
  × dos modos de mantenimiento) contra un oráculo escrito desde la ficha, más seis encabezados
  falsificados, cuatro payloads inválidos y dos seguimientos anónimos.
- **NubeAndina** reproduce los bytes, SHA-256 y HMAC-SHA256 publicados de S01–S07, conserva S08 con el
  primer byte alterado y exige que la autoridad venga del servidor. La publicación atómica se prueba
  con una falla anunciada tras el primer campo.

## Fronteras comprobadas

- BibliotecaViva rechaza antes de la base cualquier filtro que no sea texto, claves de entrada
  desconocidas y páginas fuera de 1–4, con independencia de la política de validación. La política
  `raw` de errores falla Q aunque los valores estén enlazados.
- TalentoAndino verifica en recepción el almacenamiento privado fijo, la clave generada, la
  autorización por propuesta y el bloqueo de pendientes, rechazados, aislados o eliminados. La
  rama histórica de políticas conserva la exigencia de S1 o S2 y el fallo de S0 por origen directo.
- AndeanLogix devuelve `not_supported` para una operación fuera del catálogo y bloquea una red
  desconocida antes del handler.
- NubeAndina rechaza campos adicionales en el documento y exige vigencia en formato ISO antes de
  publicar.

## Pruebas

```powershell
pnpm --filter @cybersim/exercises test
pnpm --filter @cybersim/attempt-ledger test
pnpm --filter @cybersim/frontend exec vitest --run tests/exerciseReference.test.ts tests/exerciseCatalog.test.ts
pnpm test:integration
```

- `@cybersim/exercises`: pruebas del dominio y de los verificadores B/Q/C de los cinco casos investigados.
- `@cybersim/attempt-ledger`: 30 del ciclo de intento y del informe.
- `exerciseReference.test.ts` y `exerciseCatalog.test.ts`: modelos de referencia y publicación de los escenarios.
- `pnpm test:integration`: persistencia, propiedad y evidencia mediante HTTP/PostgreSQL real desechable, con presupuesto global de 180 s; requiere Docker local o un servicio PostgreSQL aislado y no usa servicios externos.

## Límites declarados

- El registro de evidencias dentro de los escenarios 3D está implementado en los cinco casos; las pruebas de integración cubren persistencia/evidencia sin navegador real.
- Persistencia: adaptador Prisma, `/attempts` y evidencia de casos implementados; las pruebas PostgreSQL reales se ejecutan con base desechable en `pnpm test:integration`.
- Informe, rúbrica y validación con personas corresponden a I10 e I12.
