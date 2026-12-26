<script lang="ts">
	import type { PlanMark } from '#lib/core/profile/plan-mark.ts';
	import { planMarkLabel } from './plan-mark-label.ts';

	/**
	 * The gold band over the top of a seat that says its player supports the app or has Pro
	 * (Trevor, 2026-12-25, picked "B: a band over the top of the seat"). It fills its parent,
	 * which must be exactly the token's box, and lies along its rim or its laurel, clear of the
	 * name and the reminders. The seat's button says the word, so this is only a picture.
	 */
	let { mark }: { mark: PlanMark } = $props();
	const id = $props.id();

	const word = $derived(planMarkLabel(mark).toLocaleUpperCase());
	/** The band's middle, and the line its letters stand on, from the token's middle. */
	const RADIUS = 55;
	const BASELINE = 52.4;
	/** Half the band's angle: room for each letter, and a little at both ends. */
	const half = $derived((word.length * 5.6 + 8) / RADIUS / 2);
	/** An arc over the top of the token, `angle` to each side. */
	const arc = (radius: number, angle: number) => {
		const [x, y] = [radius * Math.sin(angle), 50 - radius * Math.cos(angle)];
		return `M${50 - x} ${y}A${radius} ${radius} 0 0 1 ${50 + x} ${y}`;
	};
</script>

<svg viewBox="0 0 100 100" aria-hidden="true" data-testid="plan-mark-band" data-mark={mark}>
	<path class="band" d={arc(RADIUS, half)} />
	<path id="{id}-line" d={arc(BASELINE, 1.2)} fill="none" />
	<text text-anchor="middle"><textPath href="#{id}-line" startOffset="50%">{word}</textPath></text>
</svg>

<style>
	svg {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		overflow: visible;
		pointer-events: none;
	}
	.band {
		fill: none;
		stroke: var(--plan-mark);
		stroke-width: 11;
		stroke-linecap: round;
	}
	text {
		fill: var(--on-plan-mark);
		font-family: var(--font-player);
		font-size: 7.4px; /* px-ok: the SVG's own units, a share of the token */
		font-weight: 800;
		letter-spacing: 0.4px; /* px-ok: the SVG's own units */
	}
</style>
