<script lang="ts">
	import type { SVGAttributes } from 'svelte/elements';

	/**
	 * Signal bars: how good a connection is, `lit` of 3. In the ping to a listed game's room, and
	 * with one lit in amber (`slow`) before the name of someone whose connection is slow, on
	 * their seat and face (Trevor, 2026-12-24, picked "Small signal bars by the name"). Sized by
	 * the text beside it, or placed inside another drawing with `x`, `y`, `width` and `height`.
	 */
	interface Props extends Pick<SVGAttributes<SVGSVGElement>, 'x' | 'y' | 'width' | 'height'> {
		lit?: number;
		slow?: boolean;
		/** What it says to a screen reader; left out where something round it says it. */
		label?: string;
	}
	let {
		slow = false,
		lit = slow ? 1 : 0,
		label,
		width = '0.95em',
		height = '0.95em',
		...place
	}: Props = $props();
	const HEIGHTS = [3.6, 5.8, 8];
</script>

<svg
	{...place}
	{width}
	{height}
	viewBox="0 0 8 8"
	role={label ? 'img' : undefined}
	aria-label={label}
	aria-hidden={label ? undefined : 'true'}
	class:slow
	data-testid="signal-bars"
>
	{#each HEIGHTS as height, i (height)}
		<rect class:lit={i < lit} x={i * 3} y={8 - height} width="2" {height} rx="0.5" />
	{/each}
</svg>

<style>
	svg {
		flex: none;
	}
	rect {
		fill: var(--on-surface);
		stroke: none;
		opacity: 0.35;
	}
	.lit {
		opacity: 1;
	}
	.slow .lit {
		fill: var(--call-slow);
	}
</style>
