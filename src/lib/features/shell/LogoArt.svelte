<script lang="ts">
	import { LOGO_ART } from './logo-art.ts';

	interface Props {
		/** The two moons alone, where the whole logo has no room. */
		moons?: boolean;
	}

	let { moons = false }: Props = $props();
	const { left, top, width, height } = LOGO_ART.moonsBox;
	const viewBox = $derived(
		moons ? `${left} ${top} ${width} ${height}` : `0 0 ${LOGO_ART.width} ${LOGO_ART.height}`
	);
</script>

<!-- The logo's shapes, in the colour of the text around them. Its place sets the height. -->
<svg {viewBox} fill="currentColor" aria-hidden="true">
	<path class="discs" d={LOGO_ART.discs} />
	<path d={LOGO_ART.lit} />
	{#if !moons}<path d={LOGO_ART.letters} />{/if}
</svg>

<style>
	svg {
		display: block;
		width: auto;
		height: var(--logo-height, calc(2.5 * var(--u)));
		max-width: 100%;
	}
	.discs {
		opacity: 0.28;
	}
</style>
