export interface DiffRow {
	readonly kind: 'same' | 'removed' | 'added'
	readonly oldLine: number | null
	readonly newLine: number | null
	readonly text: string
}

/**
 * Small LCS diff for the query block. It is a presentation aid, not a security
 * evaluation.
 */
export function lineDiff(
	previous: readonly string[],
	next: readonly string[],
): readonly DiffRow[] {
	const table: number[][] = Array.from({ length: previous.length + 1 }, () =>
		new Array<number>(next.length + 1).fill(0),
	)
	for (let i = previous.length - 1; i >= 0; i -= 1) {
		for (let j = next.length - 1; j >= 0; j -= 1) {
			table[i][j] =
				previous[i] === next[j]
					? table[i + 1][j + 1] + 1
					: Math.max(table[i + 1][j], table[i][j + 1])
		}
	}
	const rows: DiffRow[] = []
	let i = 0
	let j = 0
	while (i < previous.length && j < next.length) {
		if (previous[i] === next[j]) {
			rows.push({
				kind: 'same',
				oldLine: i + 1,
				newLine: j + 1,
				text: previous[i],
			})
			i += 1
			j += 1
		} else if (table[i + 1][j] >= table[i][j + 1]) {
			rows.push({
				kind: 'removed',
				oldLine: i + 1,
				newLine: null,
				text: previous[i],
			})
			i += 1
		} else {
			rows.push({
				kind: 'added',
				oldLine: null,
				newLine: j + 1,
				text: next[j],
			})
			j += 1
		}
	}
	while (i < previous.length) {
		rows.push({
			kind: 'removed',
			oldLine: i + 1,
			newLine: null,
			text: previous[i],
		})
		i += 1
	}
	while (j < next.length) {
		rows.push({
			kind: 'added',
			oldLine: null,
			newLine: j + 1,
			text: next[j],
		})
		j += 1
	}
	return rows
}
