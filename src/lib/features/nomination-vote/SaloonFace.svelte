<script lang="ts">
	/**
	 * The face of the app's own clock (Trevor's pick, 2026-12-27: "Built in saloon clock"): a brass
	 * case in the theme's gold, a dark band for the bulbs and a cream face with its minutes.
	 */
	interface Props {
		/** The Storyteller is the face, so it needs no minutes. */
		plain?: boolean;
	}

	let { plain = false }: Props = $props();

	const uid = $props.id();
	const MINUTES = Array.from({ length: 60 }, (_, i) => i);
</script>

<svg class="face" viewBox="-50 -50 100 100" aria-hidden="true" data-testid="saloon-clock">
	<defs>
		<linearGradient id="{uid}-brass" x1="0" y1="0" x2="1" y2="1">
			<stop class="light" offset="0" /><stop class="brass" offset="0.3" /><stop
				class="dark"
				offset="0.55"
			/><stop class="brass" offset="0.8" /><stop class="deep" offset="1" />
		</linearGradient>
		<radialGradient id="{uid}-cream" cx="0.5" cy="0.35" r="0.75">
			<stop class="cream" offset="0" /><stop class="aged" offset="1" />
		</radialGradient>
	</defs>
	<circle r="49.4" fill="url(#{uid}-brass)" />
	<circle class="band" r="46" />
	<circle r="35.6" fill="url(#{uid}-brass)" />
	<circle class="glass" r="33.8" fill="url(#{uid}-cream)" />
	{#if !plain}{#each MINUTES as minute (minute)}<line
				class:five={minute % 5 === 0}
				x1={minute % 5 === 0 ? 29.4 : 31}
				x2="32.6"
				transform="rotate({minute * 6})"
			/>{/each}{/if}
</svg>

<style>
	.face {
		position: absolute;
		inset: 0;
	}
	.light {
		stop-color: var(--brass-light);
	}
	.brass {
		stop-color: var(--heading);
	}
	.dark {
		stop-color: var(--brass-dark);
	}
	.deep {
		stop-color: var(--brass-deep);
	}
	.cream {
		stop-color: var(--token-face);
	}
	.aged {
		stop-color: var(--clock-face-edge);
	}
	.band {
		fill: var(--surface);
	}
	.glass {
		stroke: var(--brass-deep);
		stroke-width: 0.6;
	}
	line {
		stroke: var(--on-token);
		stroke-width: 0.45;
		opacity: 0.55;
	}
	line.five {
		stroke-width: 1;
		opacity: 0.8;
	}
</style>
