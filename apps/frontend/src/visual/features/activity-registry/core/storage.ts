import type {
	ActivityEventInput,
	ActivityNoteType,
	ActivityResourceRef,
} from '@cybersim/scenario-contract'

const DB_NAME = 'cybersim-activity'
const DB_VERSION = 1
const STORES = ['events', 'operations', 'drafts', 'meta', 'dead'] as const

export interface StoredEvent {
	readonly id: string
	readonly attemptId: string
	readonly event: ActivityEventInput
	readonly createdAt: string
}

export interface StoredOperation {
	readonly id: string
	readonly attemptId: string
	readonly kind: string
	readonly body: Readonly<Record<string, unknown>>
	readonly createdAt: string
}

export interface StoredDraft {
	readonly key: string
	readonly attemptId: string
	readonly scopeKey: string
	readonly text: string
	readonly noteType?: ActivityNoteType
	readonly resourceRefs: readonly ActivityResourceRef[]
	readonly updatedAt: string
}

export interface StoredMeta {
	readonly key: string
	readonly value: string
}

export class StorageUnavailable extends Error {
	constructor(cause: unknown) {
		super(cause instanceof Error ? cause.message : 'IndexedDB unavailable')
	}
}

function request<T>(value: IDBRequest<T>): Promise<T> {
	return new Promise((resolve, reject) => {
		value.onsuccess = () => resolve(value.result)
		value.onerror = () => reject(value.error)
	})
}

/**
 * Cola durable local. Si IndexedDB no está disponible, cae a memoria y lo
 * declara explícitamente: nunca se anuncia persistencia local cuando no la hay.
 */
export class ActivityStorage {
	private constructor(
		private readonly db: IDBDatabase | null,
		private readonly accountId: string,
	) {
		this.durable = db !== null
	}

	readonly memory = new Map<string, unknown>()
	readonly durable: boolean

	static async open(accountId: string): Promise<ActivityStorage> {
		if (typeof indexedDB === 'undefined') {
			return new ActivityStorage(null, accountId)
		}
		try {
			const db = await new Promise<IDBDatabase>((resolve, reject) => {
				const open = indexedDB.open(DB_NAME, DB_VERSION)
				open.onupgradeneeded = () => {
					const database = open.result
					for (const name of STORES) {
						if (!database.objectStoreNames.contains(name)) {
							database.createObjectStore(name, {
								keyPath:
									name === 'drafts' ? 'key' : name === 'meta' ? 'key' : 'id',
							})
						}
					}
				}
				open.onsuccess = () => resolve(open.result)
				open.onerror = () => reject(open.error)
			})
			return new ActivityStorage(db, accountId)
		} catch (error) {
			console.warn(
				'IndexedDB no disponible; la cola queda sólo en memoria.',
				error,
			)
			return new ActivityStorage(null, accountId)
		}
	}

	async putEvent(event: StoredEvent): Promise<void> {
		await this.put('events', event)
	}

	async listEvents(attemptId: string): Promise<readonly StoredEvent[]> {
		const all = await this.all<StoredEvent>('events')
		return all
			.filter((entry) => entry.attemptId === attemptId)
			.sort((a, b) => a.createdAt.localeCompare(b.createdAt))
	}

	async deleteEvents(ids: readonly string[]): Promise<void> {
		await Promise.all(ids.map((id) => this.remove('events', id)))
	}

	async clearAttempt(attemptId: string): Promise<void> {
		const [events, operations, drafts] = await Promise.all([
			this.listEvents(attemptId),
			this.listOperations(attemptId),
			this.listDrafts(attemptId),
		])
		await Promise.all([
			this.deleteEvents(events.map((entry) => entry.id)),
			...operations.map((entry) => this.deleteOperation(entry.id)),
			...drafts.map((entry) => this.deleteDraft(entry.key)),
		])
	}

	async putDead(entry: StoredEvent & { error: string }): Promise<void> {
		await this.put('dead', entry)
	}

	async putOperation(operation: StoredOperation): Promise<void> {
		await this.put('operations', operation)
	}

	async putOperationDead(
		operation: StoredOperation & { error: string },
	): Promise<void> {
		await this.put('dead', operation)
	}

	async listOperations(attemptId: string): Promise<readonly StoredOperation[]> {
		const all = await this.all<StoredOperation>('operations')
		return all
			.filter((entry) => entry.attemptId === attemptId)
			.sort((a, b) => a.createdAt.localeCompare(b.createdAt))
	}

	async deleteOperation(id: string): Promise<void> {
		await this.remove('operations', id)
	}

	async putDraft(draft: StoredDraft): Promise<void> {
		await this.put('drafts', draft)
	}

	async getDraft(key: string): Promise<StoredDraft | null> {
		return this.get<StoredDraft>('drafts', key)
	}

	async listDrafts(attemptId: string): Promise<readonly StoredDraft[]> {
		const all = await this.all<StoredDraft>('drafts')
		return all.filter((entry) => entry.attemptId === attemptId)
	}

	async deleteDraft(key: string): Promise<void> {
		await this.remove('drafts', key)
	}

	async setMeta(key: string, value: string): Promise<void> {
		await this.put('meta', { key: `${this.accountId}:${key}`, value })
	}

	async getMeta(key: string): Promise<string | null> {
		const entry = await this.get<StoredMeta>('meta', `${this.accountId}:${key}`)
		return entry?.value ?? null
	}

	async deleteMeta(key: string): Promise<void> {
		await this.remove('meta', `${this.accountId}:${key}`)
	}

	private store(name: (typeof STORES)[number]): IDBObjectStore | null {
		if (!this.db) return null
		return this.db.transaction(name, 'readwrite').objectStore(name)
	}

	private async put(
		name: (typeof STORES)[number],
		value: unknown,
	): Promise<void> {
		if (!this.db) {
			const key =
				name === 'drafts' || name === 'meta'
					? String((value as { key: string }).key)
					: String((value as { id: string }).id)
			this.memory.set(`${name}:${key}`, value)
			return
		}
		await request(this.store(name)?.put(value) as IDBRequest<unknown>)
	}

	private async get<T>(
		name: (typeof STORES)[number],
		key: string,
	): Promise<T | null> {
		if (!this.db) return (this.memory.get(`${name}:${key}`) as T) ?? null
		const store = this.db.transaction(name, 'readonly').objectStore(name)
		return ((await request(store.get(key))) as T | undefined) ?? null
	}

	private async all<T>(name: (typeof STORES)[number]): Promise<T[]> {
		if (!this.db) {
			return [...this.memory.entries()]
				.filter(([key]) => key.startsWith(`${name}:`))
				.map(([, value]) => value as T)
		}
		const store = this.db.transaction(name, 'readonly').objectStore(name)
		return (await request(store.getAll())) as T[]
	}

	private async remove(
		name: (typeof STORES)[number],
		key: string,
	): Promise<void> {
		if (!this.db) {
			this.memory.delete(`${name}:${key}`)
			return
		}
		await request(this.store(name)?.delete(key) as IDBRequest<undefined>)
	}
}
