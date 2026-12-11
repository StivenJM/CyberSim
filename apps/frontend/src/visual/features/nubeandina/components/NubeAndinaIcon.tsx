import { CalendarDays, Cloud } from 'lucide-react'

/**
 * Small composite icon for NubeAndina: cloud plus calendar. It reuses the
 * project's icon primitives instead of introducing a new visual identity.
 */
export function NubeAndinaIcon({ size = 24 }: { readonly size?: number }) {
	return (
		<span
			aria-hidden="true"
			style={{
				position: 'relative',
				display: 'inline-flex',
				alignItems: 'center',
				justifyContent: 'center',
				width: size,
				height: size,
				flex: 'none',
			}}
		>
			<Cloud size={size} strokeWidth={1.6} />
			<CalendarDays
				size={Math.max(8, Math.round(size * 0.52))}
				strokeWidth={2}
				style={{ position: 'absolute', top: size * 0.33 }}
			/>
		</span>
	)
}
