import {
	ANDINAPAY_CARD_EXPORT_PATH,
	ANDINAPAY_CARD_TABLE_NAME,
	ANDINAPAY_EXPORTED_CARD_ROWS,
	ANDINAPAY_LEGACY_SAMPLE_PATH,
} from './card-export.js'
import { envelopeFor } from './fixtures.js'

/**
 * Inert repository fixtures for the AndinaPay case.
 *
 * Verbatim copy of the authored FastAPI example (`Documents/andinapay`):
 * written source, configuration, and docs only — no virtualenv, caches, or
 * installed dependencies. AP-H1 is the empty base, AP-H2 adds the example with
 * the literal archive token, and AP-H3 removes the literal in `app/config.py`.
 */

export type AndinaPayRevisionId = 'AP-H1' | 'AP-H2' | 'AP-H3'

export interface RepositoryFile {
	readonly path: string
	readonly lines: readonly string[]
}

export interface RepositoryRevision {
	readonly id: AndinaPayRevisionId
	readonly hash: string
	readonly date: string
	readonly message: string
	readonly parent?: AndinaPayRevisionId
	readonly files: readonly RepositoryFile[]
}

const README_FILE: RepositoryFile = {
	path: 'README.md',
	lines: [
		'# API de liquidaciones de AndinaPay',
		'',
		'Servicio FastAPI para consultar registros de liquidaciones de comercios. Esta versión local usa datos de ejemplo y no procesa pagos ni se conecta a servicios externos.',
		'',
		'## Ejecutar en local',
		'',
		'Requiere Python 3.10 o posterior. Desde la carpeta del proyecto, ejecuta en PowerShell:',
		'',
		'```powershell',
		'python -m venv .venv',
		'.\\.venv\\Scripts\\python.exe -m pip install -r requirements.txt',
		'.\\.venv\\Scripts\\python.exe -B -m app',
		'```',
		'',
		'Abre la [documentación interactiva de la API](http://127.0.0.1:8000/docs) o consulta una de estas rutas:',
		'',
		'| Solicitud | Respuesta |',
		'| --- | --- |',
		'| `GET /health` | Estado del servicio |',
		'| `GET /payments` | Registros del archivo de liquidaciones |',
		'| `GET /payments/R01` | Un registro de liquidación |',
		'| `GET /openapi.json` | Especificación de la API en formato OpenAPI |',
		'',
		'Si no tienes un archivo `.env`, copia `.env.example` a `.env` para preparar la configuración local. Consulta las [notas del servicio](docs/service-notes.md) para conocer la estructura y cómo se consulta el archivo de liquidaciones.',
	],
}

const GITIGNORE: RepositoryFile = {
	path: '.gitignore',
	lines: ['.env', '.venv/', '__pycache__/', '*.py[cod]'],
}

/** Credencial archivada que el aviso del incidente muestra filtrada. */
export const ANDINAPAY_LEAKED_TOKEN = 'andinapay-demo-only-k1-7d13b59f'

const ENV_LOCAL: RepositoryFile = {
	path: '.env',
	lines: [
		'APP_NAME=andinapay',
		'APP_ENV=training',
		'APP_PORT=8000',
		'LOG_LEVEL=DEBUG',
		`SETTLEMENT_ARCHIVE_TOKEN=${ANDINAPAY_LEAKED_TOKEN}`,
	],
}

const ENV_EXAMPLE: RepositoryFile = {
	path: '.env.example',
	lines: [
		'# Local development defaults',
		'APP_NAME=andinapay',
		'APP_ENV=development',
		'APP_PORT=8000',
		'LOG_LEVEL=INFO',
		'SETTLEMENT_ARCHIVE_TOKEN=',
	],
}

const REQUIREMENTS_FILE: RepositoryFile = {
	path: 'requirements.txt',
	lines: [
		'fastapi>=0.115,<1',
		'pydantic>=2.7,<3',
		'pydantic-settings>=2.4,<3',
		'python-dotenv>=1.0,<2',
		'uvicorn>=0.30,<1',
	],
}

const APP_INIT: RepositoryFile = {
	path: 'app/__init__.py',
	lines: ['"""AndinaPay settlement API."""'],
}

const APP_DUNDER_MAIN: RepositoryFile = {
	path: 'app/__main__.py',
	lines: [
		'import uvicorn',
		'',
		'from app.config import get_settings',
		'',
		'',
		'if __name__ == "__main__":',
		'    settings = get_settings()',
		'    uvicorn.run(',
		'        "app.main:app",',
		'        host="127.0.0.1",',
		'        port=settings.app_port,',
		'        log_level=settings.log_level.lower(),',
		'    )',
	],
}

const APP_API_INIT: RepositoryFile = {
	path: 'app/api/__init__.py',
	lines: [],
}

const APP_API_DEPENDENCIES: RepositoryFile = {
	path: 'app/api/dependencies.py',
	lines: [
		'from functools import lru_cache',
		'',
		'from app.repositories.payment_repository import PaymentRepository',
		'from app.services.payment_service import PaymentService',
		'',
		'',
		'@lru_cache',
		'def get_payment_service() -> PaymentService:',
		'    return PaymentService(PaymentRepository.from_archive())',
	],
}

const APP_API_ROUTER: RepositoryFile = {
	path: 'app/api/router.py',
	lines: [
		'from fastapi import APIRouter',
		'',
		'from app.api.routes import health, payments',
		'',
		'',
		'api_router = APIRouter()',
		'api_router.include_router(health.router)',
		'api_router.include_router(payments.router)',
	],
}

const APP_API_ROUTES_INIT: RepositoryFile = {
	path: 'app/api/routes/__init__.py',
	lines: [],
}

const APP_API_ROUTES_HEALTH: RepositoryFile = {
	path: 'app/api/routes/health.py',
	lines: [
		'from fastapi import APIRouter, Request',
		'',
		'from app.schemas.health import HealthResponse',
		'',
		'',
		'router = APIRouter(tags=["Health"])',
		'',
		'',
		'@router.get("/health", summary="Check service availability")',
		'def health_check(request: Request) -> HealthResponse:',
		'    return HealthResponse(status="ok", service=request.app.state.settings.app_name)',
	],
}

const APP_API_ROUTES_PAYMENTS: RepositoryFile = {
	path: 'app/api/routes/payments.py',
	lines: [
		'from typing import Annotated',
		'',
		'from fastapi import APIRouter, Depends',
		'',
		'from app.api.dependencies import get_payment_service',
		'from app.schemas.errors import ErrorResponse',
		'from app.schemas.payments import PaymentList, PaymentResponse',
		'from app.services.payment_service import PaymentService',
		'',
		'',
		'router = APIRouter(prefix="/payments", tags=["Payments"])',
		'PaymentServiceDep = Annotated[PaymentService, Depends(get_payment_service)]',
		'',
		'',
		'@router.get("", summary="List settlement records")',
		'def list_payments(service: PaymentServiceDep) -> PaymentList:',
		'    return PaymentList(payments=[PaymentResponse.model_validate(record) for record in service.list_payments()])',
		'',
		'',
		'@router.get(',
		'    "/{record_id}",',
		'    summary="Read one settlement record",',
		'    responses={404: {"model": ErrorResponse, "description": "Settlement record not found"}},',
		')',
		'def get_payment(record_id: str, service: PaymentServiceDep) -> PaymentResponse:',
		'    return PaymentResponse.model_validate(service.get_payment(record_id))',
	],
}

const APP_CONFIG: RepositoryFile = {
	path: 'app/config.py',
	lines: [
		'import os',
		'from functools import lru_cache',
		'from pathlib import Path',
		'',
		'from dotenv import load_dotenv',
		'',
		'from app.core.settings import Settings',
		'',
		'',
		'load_dotenv(dotenv_path=Path(__file__).resolve().parents[1] / ".env", override=False)',
		'',
		'# Settings retained for the v1 settlement archive importer.',
		'LEGACY_KEY_ID = "legacy-demo"',
		'SETTLEMENT_ARCHIVE_TOKEN = os.getenv("SETTLEMENT_ARCHIVE_TOKEN") or (',
		`    "${ANDINAPAY_LEAKED_TOKEN}"`,
		')',
		'LEGACY_KEY_MATERIAL = SETTLEMENT_ARCHIVE_TOKEN',
		'',
		'',
		'@lru_cache',
		'def get_settings() -> Settings:',
		'    values = {',
		'        "app_name": os.getenv("APP_NAME"),',
		'        "app_env": os.getenv("APP_ENV"),',
		'        "app_port": os.getenv("APP_PORT"),',
		'        "log_level": os.getenv("LOG_LEVEL"),',
		'    }',
		'    return Settings(**{name: value for name, value in values.items() if value is not None})',
	],
}

const APP_CONFIG_FIXED: RepositoryFile = {
	path: 'app/config.py',
	lines: [
		'import os',
		'from functools import lru_cache',
		'from pathlib import Path',
		'',
		'from dotenv import load_dotenv',
		'',
		'from app.core.settings import Settings',
		'',
		'',
		'load_dotenv(dotenv_path=Path(__file__).resolve().parents[1] / ".env", override=False)',
		'',
		'# Non-secret identifier retained for legacy settlement records.',
		'LEGACY_KEY_ID = "legacy-demo"',
		'',
		'',
		'def get_settlement_archive_token() -> str:',
		'    token = os.getenv("SETTLEMENT_ARCHIVE_TOKEN")',
		'    if token is None or not token.strip():',
		'        raise RuntimeError("SETTLEMENT_ARCHIVE_TOKEN is not configured.")',
		'    return token',
		'',
		'',
		'def __getattr__(name: str) -> str:',
		'    # Resolve legacy exports only when a consumer requests the credential.',
		'    if name in ("SETTLEMENT_ARCHIVE_TOKEN", "LEGACY_KEY_MATERIAL"):',
		'        return get_settlement_archive_token()',
		'    raise AttributeError(f"module {__name__!r} has no attribute {name!r}")',
		'',
		'',
		'@lru_cache',
		'def get_settings() -> Settings:',
		'    values = {',
		'        "app_name": os.getenv("APP_NAME"),',
		'        "app_env": os.getenv("APP_ENV"),',
		'        "app_port": os.getenv("APP_PORT"),',
		'        "log_level": os.getenv("LOG_LEVEL"),',
		'    }',
		'    return Settings(**{name: value for name, value in values.items() if value is not None})',
	],
}

const APP_CORE_INIT: RepositoryFile = {
	path: 'app/core/__init__.py',
	lines: [],
}

const APP_CORE_ERRORS: RepositoryFile = {
	path: 'app/core/errors.py',
	lines: [
		'class PaymentNotFound(Exception):',
		'    """Raised when a requested record is absent from the settlement archive."""',
	],
}

const APP_CORE_SETTINGS: RepositoryFile = {
	path: 'app/core/settings.py',
	lines: [
		'from typing import Literal',
		'',
		'from pydantic import Field',
		'from pydantic_settings import BaseSettings',
		'',
		'',
		'class Settings(BaseSettings):',
		'    app_name: str = "andinapay"',
		'    app_env: str = "development"',
		'    app_port: int = Field(8000, ge=1, le=65535)',
		'    log_level: Literal["DEBUG", "INFO", "WARNING", "ERROR", "CRITICAL"] = "INFO"',
	],
}

const APP_DATA_SETTLEMENT_ARCHIVE_FILE: RepositoryFile = {
	path: 'app/data/settlement_archive.json',
	lines: [
		'[',
		'  {',
		'    "record_id": "R01",',
		'    "currency": "USD",',
		'    "merchant": "Sierra Market",',
		'    "amount_cents": 4250,',
		'    "status": "settled"',
		'  },',
		'  {',
		'    "record_id": "R02",',
		'    "currency": "USD",',
		'    "merchant": "Valley Books",',
		'    "amount_cents": 1899,',
		'    "status": "settled"',
		'  },',
		'  {',
		'    "record_id": "R03",',
		'    "currency": "USD",',
		'    "merchant": "Summit Supplies",',
		'    "amount_cents": 7600,',
		'    "status": "pending",',
		'    "key_id": "archive-independent"',
		'  }',
		']',
	],
}

const APP_MAIN: RepositoryFile = {
	path: 'app/main.py',
	lines: [
		'from fastapi import FastAPI, Request',
		'from fastapi.responses import JSONResponse',
		'',
		'from app.api.router import api_router',
		'from app.core.errors import PaymentNotFound',
		'from app.config import get_settings',
		'from app.schemas.errors import ErrorResponse',
		'',
		'',
		'def create_app() -> FastAPI:',
		'    settings = get_settings()',
		'    application = FastAPI(',
		'        title="AndinaPay Settlement API",',
		'        description="Read-only access to merchant settlement records.",',
		'        version="1.0.0",',
		'    )',
		'    application.state.settings = settings',
		'    application.include_router(api_router)',
		'',
		'    @application.exception_handler(PaymentNotFound)',
		'    async def payment_not_found(request: Request, exc: PaymentNotFound) -> JSONResponse:',
		'        return JSONResponse(',
		'            status_code=404,',
		'            content=ErrorResponse(error="payment_not_found").model_dump(),',
		'        )',
		'',
		'    @application.exception_handler(404)',
		'    async def route_not_found(request: Request, exc: Exception) -> JSONResponse:',
		'        return JSONResponse(',
		'            status_code=404,',
		'            content=ErrorResponse(error="route_not_found").model_dump(),',
		'        )',
		'',
		'    return application',
		'',
		'',
		'app = create_app()',
	],
}

const APP_MODELS_INIT: RepositoryFile = {
	path: 'app/models/__init__.py',
	lines: [],
}

const APP_MODELS_PAYMENT: RepositoryFile = {
	path: 'app/models/payment.py',
	lines: [
		'from dataclasses import dataclass',
		'from typing import Literal',
		'',
		'',
		'PaymentStatus = Literal["pending", "settled"]',
		'',
		'',
		'@dataclass(frozen=True)',
		'class PaymentRecord:',
		'    record_id: str',
		'    currency: str',
		'    merchant: str',
		'    amount_cents: int',
		'    status: PaymentStatus',
		'    key_id: str',
	],
}

const APP_REPOSITORIES_INIT: RepositoryFile = {
	path: 'app/repositories/__init__.py',
	lines: [],
}

const APP_REPOSITORIES_PAYMENT_REPOSITORY: RepositoryFile = {
	path: 'app/repositories/payment_repository.py',
	lines: [
		'import json',
		'from pathlib import Path',
		'',
		'from app.config import LEGACY_KEY_ID',
		'from app.models.payment import PaymentRecord',
		'',
		'',
		'ARCHIVE_PATH = Path(__file__).resolve().parents[1] / "data" / "settlement_archive.json"',
		'',
		'',
		'class PaymentRepository:',
		'    def __init__(self, records: list[PaymentRecord]):',
		'        self._records = {record.record_id: record for record in records}',
		'',
		'    @classmethod',
		'    def from_archive(cls) -> "PaymentRepository":',
		'        rows = json.loads(ARCHIVE_PATH.read_text(encoding="utf-8"))',
		'        return cls([',
		'            PaymentRecord(',
		'                record_id=row["record_id"],',
		'                currency=row["currency"],',
		'                merchant=row["merchant"],',
		'                amount_cents=row["amount_cents"],',
		'                status=row["status"],',
		'                key_id=row.get("key_id", LEGACY_KEY_ID),',
		'            )',
		'            for row in rows',
		'        ])',
		'',
		'    def list_all(self) -> list[PaymentRecord]:',
		'        return list(self._records.values())',
		'',
		'    def find_by_id(self, record_id: str) -> PaymentRecord | None:',
		'        return self._records.get(record_id)',
	],
}

const APP_SCHEMAS_INIT: RepositoryFile = {
	path: 'app/schemas/__init__.py',
	lines: [],
}

const APP_SCHEMAS_ERRORS: RepositoryFile = {
	path: 'app/schemas/errors.py',
	lines: [
		'from pydantic import BaseModel',
		'',
		'',
		'class ErrorResponse(BaseModel):',
		'    error: str',
	],
}

const APP_SCHEMAS_HEALTH: RepositoryFile = {
	path: 'app/schemas/health.py',
	lines: [
		'from typing import Literal',
		'',
		'from pydantic import BaseModel',
		'',
		'',
		'class HealthResponse(BaseModel):',
		'    status: Literal["ok"]',
		'    service: str',
	],
}

const APP_SCHEMAS_PAYMENTS: RepositoryFile = {
	path: 'app/schemas/payments.py',
	lines: [
		'from pydantic import BaseModel, ConfigDict, Field',
		'',
		'from app.models.payment import PaymentStatus',
		'',
		'',
		'class PaymentResponse(BaseModel):',
		'    model_config = ConfigDict(from_attributes=True)',
		'',
		'    record_id: str',
		'    currency: str',
		'    merchant: str',
		'    amount_cents: int = Field(ge=0)',
		'    status: PaymentStatus',
		'    key_id: str',
		'',
		'',
		'class PaymentList(BaseModel):',
		'    payments: list[PaymentResponse]',
	],
}

const APP_SERVICES_INIT: RepositoryFile = {
	path: 'app/services/__init__.py',
	lines: [],
}

const APP_SERVICES_PAYMENT_SERVICE: RepositoryFile = {
	path: 'app/services/payment_service.py',
	lines: [
		'from app.core.errors import PaymentNotFound',
		'from app.models.payment import PaymentRecord',
		'from app.repositories.payment_repository import PaymentRepository',
		'',
		'',
		'class PaymentService:',
		'    def __init__(self, repository: PaymentRepository):',
		'        self.repository = repository',
		'',
		'    def list_payments(self) -> list[PaymentRecord]:',
		'        return self.repository.list_all()',
		'',
		'    def get_payment(self, record_id: str) -> PaymentRecord:',
		'        record = self.repository.find_by_id(record_id)',
		'        if record is None:',
		'            raise PaymentNotFound(record_id)',
		'        return record',
	],
}

const DOCS_SERVICE_NOTES_FILE: RepositoryFile = {
	path: 'docs/service-notes.md',
	lines: [
		'# Notas del servicio de liquidaciones',
		'',
		'Las solicitudes llegan a las rutas de `app/api/routes`. FastAPI valida y documenta las respuestas con los esquemas definidos en `app/schemas`. El servicio de pagos delega las consultas al repositorio, que carga los registros desde `app/data/settlement_archive.json`.',
		'',
		'| Ruta | Responsabilidad |',
		'| --- | --- |',
		'| `app/config.py` | Carga de la configuración desde el entorno .env |',
		'| `app/api/` | Registro de rutas HTTP e inyección de dependencias |',
		'| `app/core/` | Validación de la configuración y errores compartidos |',
		'| `app/models/` | Modelos internos de los registros de liquidación |',
		'| `app/schemas/` | Esquemas de las respuestas JSON |',
		'| `app/services/` | Consultas de pagos y manejo de registros inexistentes |',
		'| `app/repositories/` | Acceso de lectura al archivo local |',
		'| `app/data/` | Registros de liquidación de ejemplo |',
		'',
		'Los montos se expresan como números enteros en centavos de dólar estadounidense. Los identificadores de clave del archivo son metadatos, no las claves en sí. Si el identificador de un registro no existe, la API responde con HTTP 404.',
	],
}

const BASE_FILES: readonly RepositoryFile[] = [
	README_FILE,
	GITIGNORE,
	ENV_EXAMPLE,
	REQUIREMENTS_FILE,
	APP_INIT,
	APP_DUNDER_MAIN,
	APP_API_INIT,
	APP_API_DEPENDENCIES,
	APP_API_ROUTER,
	APP_API_ROUTES_INIT,
	APP_API_ROUTES_HEALTH,
	APP_API_ROUTES_PAYMENTS,
	APP_CONFIG,
	APP_CORE_INIT,
	APP_CORE_ERRORS,
	APP_CORE_SETTINGS,
	APP_DATA_SETTLEMENT_ARCHIVE_FILE,
	APP_MAIN,
	APP_MODELS_INIT,
	APP_MODELS_PAYMENT,
	APP_REPOSITORIES_INIT,
	APP_REPOSITORIES_PAYMENT_REPOSITORY,
	APP_SCHEMAS_INIT,
	APP_SCHEMAS_ERRORS,
	APP_SCHEMAS_HEALTH,
	APP_SCHEMAS_PAYMENTS,
	APP_SERVICES_INIT,
	APP_SERVICES_PAYMENT_SERVICE,
	DOCS_SERVICE_NOTES_FILE,
]

/**
 * Files that exist only in the local checkout. `.env` is gitignored, so it is
 * never part of a revision or of the simulated GitHub repository.
 */
export const ANDINAPAY_CHECKOUT_FILES: readonly RepositoryFile[] = [ENV_LOCAL]

/** Variables visibles en la aplicación de escritorio del caso. */
export const ANDINAPAY_ENV_VARIABLES: readonly {
	readonly name: string
	readonly value: string
}[] = ENV_LOCAL.lines
	.filter((line) => line.includes('=') && !line.trimStart().startsWith('#'))
	.map((line) => {
		const separator = line.indexOf('=')
		return {
			name: line.slice(0, separator).trim(),
			value: line.slice(separator + 1).trim(),
		}
	})

const FIXED_FILES: readonly RepositoryFile[] = BASE_FILES.map((file) =>
	file.path === 'app/config.py' ? APP_CONFIG_FIXED : file,
)

export const ANDINAPAY_REVISIONS: readonly RepositoryRevision[] = [
	{
		id: 'AP-H1',
		hash: '3f9a1c2',
		date: '2026-08-03 10:00',
		message: 'chore: initialize repository',
		files: [],
	},
	{
		id: 'AP-H2',
		hash: 'b71e04d',
		date: '2026-09-01 11:00',
		message: 'feat: bootstrap settlement API',
		parent: 'AP-H1',
		files: [...BASE_FILES],
	},
	{
		id: 'AP-H3',
		hash: 'd6fe10f',
		date: '2026-10-24 16:00',
		message: 'fix: remove hardcoded settlement archive credential',
		parent: 'AP-H2',
		files: FIXED_FILES,
	},
]

/** Candidate change shown to the scanner; it is not part of any revision. */
export const ANDINAPAY_PROPOSED_CHANGE: RepositoryFile = {
	path: 'app/config.example.py',
	lines: [
		'# Copia propuesta en revisión; repite el token literal.',
		'SETTLEMENT_ARCHIVE_TOKEN = (',
		`    "${ANDINAPAY_LEAKED_TOKEN}"`,
		')',
	],
}

export function revisionById(
	id: AndinaPayRevisionId,
): RepositoryRevision | undefined {
	return ANDINAPAY_REVISIONS.find((revision) => revision.id === id)
}

function partialCopy(): string {
	return JSON.stringify(
		{
			note: 'copias sintéticas recibidas; no son credenciales utilizables',
			records: [
				envelopeFor('R01', 'legacy-demo', 1, true),
				envelopeFor('R02', 'legacy-demo', 1, true),
			],
		},
		null,
		2,
	)
}

export interface RepositoryArtifact {
	readonly path: string
	readonly lines: readonly string[]
}

export function andinaPayArtifactByPath(
	path: string,
): RepositoryArtifact | undefined {
	if (path === ANDINAPAY_LEGACY_SAMPLE_PATH) {
		return { path, lines: partialCopy().split('\n') }
	}
	return ANDINAPAY_ARTIFACTS.find((artifact) => artifact.path === path)
}

/** Files that are not tied to a revision and stay available as A0 material. */
export const ANDINAPAY_ARTIFACTS: readonly RepositoryArtifact[] = [
	{
		path: ANDINAPAY_CARD_EXPORT_PATH,
		lines: JSON.stringify(
			{
				tabla_declarada: ANDINAPAY_CARD_TABLE_NAME,
				registros: ANDINAPAY_EXPORTED_CARD_ROWS,
			},
			null,
			2,
		).split('\n'),
	},
	{
		path: 'data/current-index.csv',
		lines: [
			'R01,legacy-demo,v1',
			'R02,legacy-demo,v1',
			'R03,archive-independent,v1',
		],
	},
	{
		path: 'keys/inventory.csv',
		lines: [
			'legacy-demo,active,app-payments:encrypt+decrypt,runtime-reference',
			'archive-independent,active,app-payments:decrypt,restricted-reference',
			'recovery-v2,not-activated,migration-worker:temporary-use,restricted-reference',
		],
	},
	{
		path: 'logs/application.log',
		lines: [
			'08:00 READ R01 key=legacy-demo result=ok',
			'08:01 READ R02 key=legacy-demo result=ok',
			'08:02 READ R03 key=archive-independent result=ok',
		],
	},
	{
		path: 'logs/monitoring.txt',
		lines: [
			'Ventana observada: 08:00–08:30',
			'Alertas registradas: 0',
			'Nota: no incluye auditoría completa del repositorio, exportaciones ni foro.',
		],
	},
	{
		path: 'recovery/policy.txt',
		lines: [
			'Conservar la evidencia inmutable.',
			'Leer los registros operativos y registrar un nuevo cliente ficticio.',
			'Retirar el uso de la clave comprometida después de migrar.',
			'Inventariar copias sin afirmar que se recuperan copias ajenas.',
		],
	},
]

export interface SearchMatch {
	readonly path: string
	readonly line: number
	readonly text: string
}

/**
 * Literal search over one revision. The search is intentionally case
 * insensitive but never interprets regular expressions: the student is
 * looking for a literal identifier, not writing a query.
 */
export function searchRevision(
	revision: AndinaPayRevisionId,
	query: string,
): readonly SearchMatch[] {
	const trimmed = query.trim()
	if (!trimmed) return []
	const needle = trimmed.toLowerCase()
	const files = revisionById(revision)?.files ?? []
	return files.flatMap((file) =>
		file.lines.flatMap((text, index) =>
			text.toLowerCase().includes(needle)
				? [{ path: file.path, line: index + 1, text }]
				: [],
		),
	)
}

export interface FileDiff {
	readonly path: string
	readonly removed: readonly string[]
	readonly added: readonly string[]
}

/** Line-oriented diff between two revisions, enough for the authored files. */
export function diffRevisions(
	from: AndinaPayRevisionId,
	to: AndinaPayRevisionId,
): readonly FileDiff[] {
	const before = revisionById(from)
	const after = revisionById(to)
	if (!before || !after) return []

	const paths = new Set([
		...before.files.map((file) => file.path),
		...after.files.map((file) => file.path),
	])

	return [...paths].flatMap((path) => {
		const oldFile = before.files.find((file) => file.path === path)
		const newFile = after.files.find((file) => file.path === path)
		const oldLines = oldFile?.lines ?? []
		const newLines = newFile?.lines ?? []
		const removed = oldLines.filter((line) => !newLines.includes(line))
		const added = newLines.filter((line) => !oldLines.includes(line))
		return removed.length || added.length ? [{ path, removed, added }] : []
	})
}

export type DiffKind = 'context' | 'added' | 'removed'

export interface DiffRow {
	readonly kind: DiffKind
	readonly oldLine: number | null
	readonly newLine: number | null
	readonly text: string
}

export interface FileChange {
	readonly path: string
	readonly rows: readonly DiffRow[]
	readonly additions: number
	readonly deletions: number
	readonly oldCount: number
	readonly newCount: number
}

function diffFileLines(
	before: readonly string[],
	after: readonly string[],
): readonly DiffRow[] {
	const rows: DiffRow[] = []
	const oldLength = before.length
	const newLength = after.length
	const table = Array.from({ length: oldLength + 1 }, () =>
		new Array<number>(newLength + 1).fill(0),
	)
	for (let i = oldLength - 1; i >= 0; i -= 1) {
		for (let j = newLength - 1; j >= 0; j -= 1) {
			table[i][j] =
				before[i] === after[j]
					? table[i + 1][j + 1] + 1
					: Math.max(table[i + 1][j], table[i][j + 1])
		}
	}

	let i = 0
	let j = 0
	while (i < oldLength && j < newLength) {
		if (before[i] === after[j]) {
			rows.push({
				kind: 'context',
				oldLine: i + 1,
				newLine: j + 1,
				text: before[i],
			})
			i += 1
			j += 1
		} else if (table[i + 1][j] >= table[i][j + 1]) {
			rows.push({
				kind: 'removed',
				oldLine: i + 1,
				newLine: null,
				text: before[i],
			})
			i += 1
		} else {
			rows.push({
				kind: 'added',
				oldLine: null,
				newLine: j + 1,
				text: after[j],
			})
			j += 1
		}
	}
	while (i < oldLength) {
		rows.push({
			kind: 'removed',
			oldLine: i + 1,
			newLine: null,
			text: before[i],
		})
		i += 1
	}
	while (j < newLength) {
		rows.push({
			kind: 'added',
			oldLine: null,
			newLine: j + 1,
			text: after[j],
		})
		j += 1
	}
	return rows
}

/** Changed files of one revision against its parent, with a unified line diff. */
export function diffRevisionsRows(
	from: AndinaPayRevisionId | null,
	to: AndinaPayRevisionId,
): readonly FileChange[] {
	const before = from ? revisionById(from) : undefined
	const after = revisionById(to)
	if (!after) return []

	const paths = new Set([
		...(before?.files.map((file) => file.path) ?? []),
		...after.files.map((file) => file.path),
	])

	return [...paths]
		.sort((a, b) => a.localeCompare(b, 'en'))
		.flatMap((path) => {
			const oldLines =
				before?.files.find((file) => file.path === path)?.lines ?? []
			const newLines =
				after.files.find((file) => file.path === path)?.lines ?? []
			if (oldLines.join('\n') === newLines.join('\n')) return []
			const rows = diffFileLines(oldLines, newLines)
			return [
				{
					path,
					rows,
					additions: rows.filter((row) => row.kind === 'added').length,
					deletions: rows.filter((row) => row.kind === 'removed').length,
					oldCount: oldLines.length,
					newCount: newLines.length,
				},
			]
		})
}
