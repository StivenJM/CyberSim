# Instrucciones para agentes de IA en CyberSim

Antes de modificar código, pruebas, ejercicios, contratos, infraestructura o workflows, el agente DEBE consultar [`docs/guides/estandar-de-testing.md`](docs/guides/estandar-de-testing.md) y aplicar el procedimiento de testing allí establecido. Ninguna modificación se considera terminada sin ejecutar y documentar las validaciones correspondientes.

## Fuente normativa y accesos

- **Fuente normativa principal:** [`docs/guides/estandar-de-testing.md`](docs/guides/estandar-de-testing.md). Si existe contradicción con otra guía, prevalece este estándar.
- [`docs/guides/pruebas-y-calidad.md`](docs/guides/pruebas-y-calidad.md): acceso operativo a preparación, lint, formato, tipos, pruebas y build.
- [`docs/guides/tests-de-integracion.md`](docs/guides/tests-de-integracion.md): acceso operativo al runner de integración y PostgreSQL desechable.
- [`docs/guides/mantenimiento.md`](docs/guides/mantenimiento.md): puntos de entrada por tipo de cambio.

## Límites que deben consultarse en el estándar

- El nivel máximo automatizado permitido es **integración**. No se permiten E2E, Playwright, Cypress, Selenium, Puppeteer, automatización de navegador completo, E2E ocultas como integración ni WebGL real en testing.
- El presupuesto global de integración es de **180 segundos** (objetivo habitual **<120 segundos**); NO DEBE aumentarse sin autorización expresa del propietario.
- Las pruebas PostgreSQL y de integración DEBEN usar la infraestructura existente (`infra/integration/run.mjs` y `infra/integration/safety.mjs`), nunca datos ni credenciales de producción.
- Las pruebas obligatorias no DEBEN depender de servicios externos reales.
- Toda modificación DEBE cerrarse con el informe de validación y la Definition of Done del estándar, distinguiendo evidencias locales de validaciones remotas pendientes. Sin autorización expresa, el agente NO DEBE hacer push ni merge.

No dupliques el estándar en este archivo; consulta siempre la guía completa antes de actuar.

## Diseño y rediseño de ejercicios

Antes de crear o rediseñar fases, orientación, ayudas, comprobaciones visibles o productos del estudiante, consultar y aplicar ambas referencias de autoría:

- [Estándar de fases, revisión y entrega](docs/guides/estandar-de-fases-de-ejercicios.md).
- [Guía de orientación, ayudas y evidencias](docs/guides/diseno-de-orientacion-ayudas-y-evidencias.md).

Su adopción documental no implica que los ejercicios actuales ya las cumplan ni autoriza modificar el tutorial o intentos históricos. Registrar las brechas al adaptar un ejercicio. El estándar de testing conserva su autoridad sobre validación de software.
