export function RegistroConsultasIcon({
	size = 24,
}: {
	readonly size?: number
}) {
	return (
		<svg
			width={size}
			height={size}
			viewBox="0 0 24 24"
			fill="none"
			aria-hidden="true"
		>
			<rect
				x="4"
				y="3"
				width="16"
				height="18"
				rx="2.2"
				stroke="currentColor"
				strokeWidth="1.6"
			/>
			<path
				d="M8 8h8M8 12h8M8 16h5"
				stroke="currentColor"
				strokeWidth="1.6"
				strokeLinecap="round"
			/>
			<circle cx="17.5" cy="15.5" r="1.2" fill="currentColor" />
		</svg>
	)
}
