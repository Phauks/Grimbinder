<script lang="ts">
	import type { SVGAttributes } from 'svelte/elements';

	/**
	 * The small eye before the name of a player someone watching follows (plan M235), on their
	 * seat for everyone to see. Placed inside another drawing with `x`, `y`, `width` and
	 * `height`, as SignalBars is; what holds it says it to a screen reader.
	 */
	type Props = Pick<SVGAttributes<SVGSVGElement>, 'x' | 'y' | 'width' | 'height'>;
	let place: Props = $props();
</script>

<svg {...place} viewBox="0 0 16 16" aria-hidden="true" data-testid="followed-eye">
	<path d="M1 8C3 4.4 5.4 3 8 3s5 1.4 7 5c-2 3.6-4.4 5-7 5S3 11.6 1 8Z" />
	<circle cx="8" cy="8" r="2.4" />
</svg>

<style>
	path {
		fill: none;
		stroke: var(--on-surface);
		stroke-width: 1.6;
		stroke-linejoin: round;
	}
	circle {
		fill: var(--on-surface);
	}
</style>
