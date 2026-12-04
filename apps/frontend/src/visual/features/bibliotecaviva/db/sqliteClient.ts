interface WorkerResponse {
	readonly id: number
	readonly ok: boolean
	readonly kind?: 'query' | 'technical'
	readonly rows?: readonly Record<string, unknown>[]
	readonly error?: string
}

interface Pending {
	readonly resolve: (rows: readonly Record<string, unknown>[]) => void
	readonly reject: (error: BvSqlExecutionError) => void
	readonly timer: ReturnType<typeof setTimeout>
}

export class BvSqlExecutionError extends Error {
	constructor(
		message: string,
		readonly kind: 'query' | 'technical',
	) {
		super(message)
	}
}

/**
 * One isolated SQLite worker per page. Every query builds a fresh in-memory
 * database from the synthetic schema, so a search can never persist a write.
 */
export class BvSqliteClient {
	private worker: Worker | null = null
	private nextId = 1
	private readonly pending = new Map<number, Pending>()

	private ensureWorker(): Worker {
		if (this.worker) return this.worker
		const worker = new Worker(new URL('./sqliteWorker.ts', import.meta.url), {
			type: 'module',
		})
		worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
			const response = event.data
			const entry = this.pending.get(response.id)
			if (!entry) return
			clearTimeout(entry.timer)
			this.pending.delete(response.id)
			if (response.ok) entry.resolve(response.rows ?? [])
			else
				entry.reject(
					new BvSqlExecutionError(
						response.error ?? 'Fallo del motor SQLite.',
						response.kind ?? 'technical',
					),
				)
		}
		worker.onerror = (event) => {
			const message =
				event.message || 'No se pudo iniciar el laboratorio SQLite.'
			for (const [id, entry] of this.pending) {
				clearTimeout(entry.timer)
				entry.reject(new BvSqlExecutionError(message, 'technical'))
				this.pending.delete(id)
			}
			worker.terminate()
			if (this.worker === worker) this.worker = null
		}
		this.worker = worker
		return worker
	}

	query(
		sql: string,
		params?: readonly (string | number | null)[],
	): Promise<readonly Record<string, unknown>[]> {
		const worker = this.ensureWorker()
		const id = this.nextId++
		return new Promise((resolve, reject) => {
			const timer = setTimeout(() => {
				this.pending.delete(id)
				reject(
					new BvSqlExecutionError(
						'El laboratorio superó el límite de tiempo.',
						'technical',
					),
				)
			}, 5000)
			this.pending.set(id, { resolve, reject, timer })
			worker.postMessage({ id, type: 'query', sql, params })
		})
	}

	dispose() {
		this.worker?.terminate()
		this.worker = null
		for (const [id, entry] of this.pending) {
			clearTimeout(entry.timer)
			entry.reject(
				new BvSqlExecutionError('El laboratorio SQLite se cerró.', 'technical'),
			)
			this.pending.delete(id)
		}
	}
}

let shared: BvSqliteClient | null = null

export function bvSqliteClient(): BvSqliteClient {
	shared ??= new BvSqliteClient()
	return shared
}
