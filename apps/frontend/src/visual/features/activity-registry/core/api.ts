import { API_BASE_URL } from '../../../../shared/config/apiConfig'

export class RegistryApiError extends Error {
	constructor(
		readonly status: number,
		readonly code: string,
		readonly details?: unknown,
		message = code,
	) {
		super(message)
	}
}

export interface ApiRequestOptions {
	readonly method?: string
	readonly body?: unknown
	readonly signal?: AbortSignal
}

export function authToken(): string | null {
	try {
		return localStorage.getItem('authToken')
	} catch {
		return null
	}
}

export async function registryRequest<T = unknown>(
	path: string,
	options: ApiRequestOptions = {},
): Promise<T> {
	const token = authToken()
	if (!token) throw new RegistryApiError(401, 'AUTH_REQUIRED')
	const response = await fetch(`${API_BASE_URL}/registro${path}`, {
		method: options.method ?? (options.body === undefined ? 'GET' : 'POST'),
		headers: {
			...(options.body === undefined
				? {}
				: { 'content-type': 'application/json' }),
			authorization: `Bearer ${token}`,
		},
		body: options.body === undefined ? undefined : JSON.stringify(options.body),
		signal: options.signal,
	})
	const text = await response.text()
	let payload: unknown = null
	try {
		payload = text ? JSON.parse(text) : null
	} catch {
		payload = null
	}
	if (!response.ok) {
		const error = (
			payload as {
				error?: { code?: string; message?: string; details?: unknown }
			}
		)?.error
		throw new RegistryApiError(
			response.status,
			error?.code ?? `HTTP_${response.status}`,
			error?.details,
			error?.message ?? `HTTP ${response.status}`,
		)
	}
	return payload as T
}

export async function downloadRegistryExport(
	attemptId: string,
): Promise<{ blob: Blob; filename: string }> {
	const token = authToken()
	if (!token) throw new RegistryApiError(401, 'AUTH_REQUIRED')
	const response = await fetch(
		`${API_BASE_URL}/registro/docente/${attemptId}/export`,
		{ headers: { authorization: `Bearer ${token}` } },
	)
	if (!response.ok) {
		let code = `HTTP_${response.status}`
		try {
			const payload = (await response.json()) as { error?: { code?: string } }
			code = payload.error?.code ?? code
		} catch {
			// The status code remains the useful signal.
		}
		throw new RegistryApiError(response.status, code)
	}
	const disposition = response.headers.get('content-disposition') ?? ''
	const match = /filename="([^"]+)"/.exec(disposition)
	const filename = match?.[1] ?? `cybersim-registro-${attemptId}.json`
	return { blob: await response.blob(), filename }
}

export function saveBlob(blob: Blob, filename: string): void {
	const url = URL.createObjectURL(blob)
	const anchor = document.createElement('a')
	anchor.href = url
	anchor.download = filename
	anchor.rel = 'noopener'
	document.body.appendChild(anchor)
	anchor.click()
	anchor.remove()
	setTimeout(() => URL.revokeObjectURL(url), 1000)
}
