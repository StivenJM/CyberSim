export function InspectorIcon({ size = 48 }: { readonly size?: number }) {
	return (
		<svg
			width={size}
			height={size}
			viewBox="0 0 64 64"
			role="img"
			aria-label="Comprobaciones AndeanLogix"
		>
			<rect width="64" height="64" rx="10" fill="#5b3fa0" />
			<path
				d="M13 24h30l-6-6M51 40H21l6 6"
				stroke="#ffffff"
				strokeWidth="4"
				strokeLinecap="round"
				strokeLinejoin="round"
				fill="none"
			/>
		</svg>
	)
}
