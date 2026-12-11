import type { ReactNode } from 'react'
import {
	createContext,
	useCallback,
	useContext,
	useEffect,
	useRef,
	useState,
} from 'react'
import { loadStudentProgress } from '../utils/loadStudentProgress'

export interface ProgresoEscenario {
	id_progreso: number
	id_estudiante: number
	slug_escenario: string
	nombre_escenario: string
	terminado: boolean
	tiempo: number | null
}

interface ProgresoEstudianteContextType {
	progresos: ProgresoEscenario[]
	loading: boolean
	error: string | null
	refetch: () => Promise<void>
}

const ProgresoEstudianteContext = createContext<
	ProgresoEstudianteContextType | undefined
>(undefined)

function getStudentId(): number | null {
	try {
		const userStr = localStorage.getItem('user')
		if (!userStr) return null
		const user = JSON.parse(userStr)
		return user.id_estudiante ?? null
	} catch {
		return null
	}
}

interface ProgresoEstudianteProviderProps {
	children: ReactNode
}

/**
 * Carga el progreso del estudiante una sola vez por sesión de navegación y lo
 * comparte con la cabecera (progreso del curso) y el mapa de niveles (estado de
 * cada nodo, resumen y sugerencia). Evita que cada consumidor haga su propia
 * petición y que la cabecera y el mapa muestren cifras distintas.
 */
export function ProgresoEstudianteProvider({
	children,
}: ProgresoEstudianteProviderProps) {
	const idEstudiante = getStudentId()
	const [progresos, setProgresos] = useState<ProgresoEscenario[]>([])
	const [loading, setLoading] = useState<boolean>(idEstudiante !== null)
	const [error, setError] = useState<string | null>(null)
	const activeRequest = useRef<AbortController | null>(null)

	const fetchProgresos = useCallback(async () => {
		activeRequest.current?.abort()
		const controller = new AbortController()
		activeRequest.current = controller
		if (!idEstudiante) {
			setProgresos([])
			setLoading(false)
			setError(null)
			return
		}
		setLoading(true)
		try {
			const progress = await loadStudentProgress(idEstudiante, {
				signal: controller.signal,
			})
			if (controller.signal.aborted) return
			setProgresos(progress)
			setError(null)
		} catch (err) {
			if (controller.signal.aborted) return
			setError(
				err instanceof Error ? err.message : 'No se pudo cargar tu progreso',
			)
		} finally {
			if (!controller.signal.aborted) setLoading(false)
		}
	}, [idEstudiante])

	useEffect(() => {
		void fetchProgresos()
		return () => activeRequest.current?.abort()
	}, [fetchProgresos])

	useEffect(() => {
		if (!error) return
		const recover = () => {
			if (
				!activeRequest.current ||
				activeRequest.current.signal.aborted ||
				!loading
			) {
				void fetchProgresos()
			}
		}
		window.addEventListener('online', recover)
		window.addEventListener('focus', recover)
		const timer = window.setInterval(recover, 10_000)
		return () => {
			window.removeEventListener('online', recover)
			window.removeEventListener('focus', recover)
			window.clearInterval(timer)
		}
	}, [error, loading, fetchProgresos])

	return (
		<ProgresoEstudianteContext.Provider
			value={{ progresos, loading, error, refetch: fetchProgresos }}
		>
			{children}
		</ProgresoEstudianteContext.Provider>
	)
}

export function useProgresoEstudiante(): ProgresoEstudianteContextType {
	const context = useContext(ProgresoEstudianteContext)
	if (context === undefined) {
		throw new Error(
			'useProgresoEstudiante debe ser usado dentro de un ProgresoEstudianteProvider',
		)
	}
	return context
}
