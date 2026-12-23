<script lang="ts">
	import { FLAG_ART } from '#lib/core/profile/flag-art.ts';
	import { countryFlagPath, isCountryFlag } from '#lib/core/profile/country-flags.ts';
	import type { FlagId } from '#lib/core/profile/flags.ts';
	import FlagShapes from './FlagShapes.svelte';
	import { flagLabel } from './flag-label.ts';

	/**
	 * Someone's flag as a ring round their picture (Trevor, 2026-12-23), over its edge, so the
	 * picture keeps its size and a laurel stays outside it. Fills its parent, the picture's box.
	 */
	let { id }: { id: FlagId } = $props();
	const clip = $props.id();
	/** The ring's inner edge; the picture's own edge is 50. */
	const INNER = 41;
</script>

<svg
	class="ring"
	viewBox="0 0 100 100"
	role="img"
	aria-label={flagLabel(id)}
	data-testid="flag-ring"
	data-flag={id}
>
	<clipPath id={clip}
		><path
			clip-rule="evenodd"
			d="M0 50a50 50 0 1 0 100 0a50 50 0 1 0 -100 0zM{50 - INNER} 50a{INNER} {INNER} 0 1 0 {2 *
				INNER} 0a{INNER} {INNER} 0 1 0 {-2 * INNER} 0z"
		/></clipPath
	>
	<g clip-path="url(#{clip})"
		>{#if isCountryFlag(id)}<image
				href={countryFlagPath(id)}
				width="100"
				height="100"
				preserveAspectRatio="xMidYMid slice"
			/>{:else}<svg
				viewBox="0 0 30 20"
				width="100"
				height="100"
				preserveAspectRatio={FLAG_ART[id].side === 'left' ? 'xMinYMid slice' : 'xMidYMid slice'}
				><FlagShapes {id} ring /></svg
			>{/if}</g
	>
	<circle cx="50" cy="50" r={INNER} />
</svg>

<style>
	.ring {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		pointer-events: none;
	}
	/* Parts the flag from a picture of the same colour. */
	circle {
		fill: none;
		stroke: var(--on-token);
		stroke-width: 1.2;
	}
</style>
