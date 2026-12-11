import { API_BASE_URL } from '../../../common/utils/apiConfig'
import type { ProgresoEscenario } from '../contexts/ProgresoEstudianteContext'

class ProgressRequestError extends Error {
	constructor(readonly retryable: boolean) {
		super('No se pudo cargar tu progreso')
	}
}

function wait(ms: number, signal: AbortSignal): Promise<void> {
	signal.throwIfAborted()
	return new Promise((resolve, reject) => {
		const cancel = () => {
			clearTimeout(timer)
			reject(signal.reason)
		}
		const timer = setTimeout(() => {
			signal.removeEventListener('abort', cancel)
			resolve()
		}, ms)
		signal.addEventListener('abort', cancel, { once: true })
	})
}

/** A brief backend restart must not leave the course map permanently failed. */
export async function loadStudentProgress(
	id: number,
	{
		signal,
		request = fetch,
		retryDelays = [500, 1500],
	}: {
		readonly signal: AbortSignal
		readonly request?: typeof fetch
		readonly retryDelays?: readonly number[]
	},
): Promise<ProgresoEscenario[]> {
	for (let attempt = 0; ; attempt++) {
		signal.throwIfAborted()
		try {
			const response = await request(
				`${API_BASE_URL}/progreso/estudiante/${id}`,
				{
					signal: AbortSignal.any([signal, AbortSignal.timeout(8000)]),
				},
			)
			if (!response.ok) {
				throw new ProgressRequestError(
					response.status >= 500 ||
						response.status === 408 ||
						response.status === 429,
				)
			}
			const result: unknown = await response.json()
			if (
				!result ||
				typeof result !== 'object' ||
				!('success' in result) ||
				result.success !== true ||
				!('data' in result) ||
				!Array.isArray(result.data)
			) {
				throw new ProgressRequestError(false)
			}
			return result.data as ProgresoEscenario[]
		} catch (error) {
			signal.throwIfAborted()
			if (
				attempt >= retryDelays.length ||
				(error instanceof ProgressRequestError && !error.retryable) ||
				error instanceof SyntaxError
			) {
				throw new Error('No se pudo cargar tu progreso')
			}
			await wait(retryDelays[attempt], signal)
		}
	}
}
