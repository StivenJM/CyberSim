import type { ActivityResourceRef } from '@cybersim/scenario-contract'
import { useEffect, useId } from 'react'

import { useActivityRegistry } from './ActivityRegistryProvider'

/**
 * Registers a DOM element as an annotation target while the global
 * annotation mode is active. The rendered attribute lets the registry
 * resolve the innermost target under the pointer before the page handles
 * the click.
 */
export function useAnnotationTarget(
	refs: readonly ActivityResourceRef[] | null | undefined,
	title: string,
	enabled = true,
): { readonly 'data-annotation-target'?: string } {
	const registry = useActivityRegistry()
	const id = useId()
	const register = registry.registerAnnotationTarget
	const active =
		registry.annotationMode && enabled && Boolean(refs && refs.length > 0)

	useEffect(() => {
		if (!active || !refs || refs.length === 0) return
		return register(id, { refs, title })
	}, [active, id, refs, register, title])

	return active ? { 'data-annotation-target': id } : {}
}
