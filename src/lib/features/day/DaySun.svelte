<script lang="ts">
	/**
	 * The day's sun (Trevor, 2026-10-26): it rises on the left and crosses the sky to set on the
	 * right as the day's time runs out, filling the sky beneath its path. The path it has crossed
	 * is a solid line, the sky beneath it turns from gold in the morning through amber to red, and
	 * the sun pulses slowly, with no rays (Trevor, 2026-10-28).
	 *
	 * Small it is half a circle, as wide as a word. `wide` is a shallow slice of a circle for a row
	 * of its own (Trevor, 2026-10-27: "flat arc ... more circular"); `tall` lifts that arc, so the
	 * Storyteller's clock fits under it (Trevor, 2026-12-23).
	 */
	interface Props {
		/** The share of the day's time still to come: 1 before it starts, 0 once it is up. */
		left: number;
		wide?: boolean;
		tall?: boolean;
		/** What it says to a screen reader; without it, it is only a picture beside a clock. */
		label?: string;
	}

	let { left, wide = false, tall = false, label }: Props = $props();
	const id = $props.id();

	/**
	 * The drawing: its size, the horizon's height, room at either end for the sun's glow, how high
	 * the path rises (leaving room above for the glow), and the sun and its glow. The path is a
	 * slice of a circle whose ends sit on the horizon.
	 */
	const drawing = $derived(
		wide
			? { w: 270, h: tall ? 72 : 60, end: 17, rise: tall ? 46 : 34, sun: 7.5, glow: 12, line: 6 }
			: { w: 48, h: 28, end: 7, rise: 17, sun: 3.5, glow: 5.5, line: 3 }
	);
	/** Room under the horizon for the sun's lower half as it rises and sets. */
	const ground = $derived(drawing.h - (wide ? 10 : 4));
	const chord = $derived(drawing.w - 2 * drawing.end);
	const radius = $derived(chord ** 2 / (8 * drawing.rise) + drawing.rise / 2);
	/** Half the angle the path spans, seen from the circle's centre. */
	const span = $derived(Math.asin(Math.min(1, chord / 2 / radius)));
	const along = $derived(-span + 2 * span * (1 - left));
	const x = $derived(drawing.w / 2 + radius * Math.sin(along));
	const y = $derived(ground - drawing.rise + radius - radius * Math.cos(along));
	const path = $derived(
		`M${drawing.end} ${ground} A${radius} ${radius} 0 0 1 ${drawing.w - drawing.end} ${ground}`
	);

	/**
	 * The sky's colour by the share of the day used: gold to amber over the first 60%, then
	 * amber to red, as `--sky-from`, `--sky-to` and how far between them.
	 */
	const skyStyle = $derived.by(() => {
		const used = 1 - left;
		const [from, to, share] =
			used < 0.6 ? ['morning', 'afternoon', used / 0.6] : ['afternoon', 'late', (used - 0.6) / 0.4];
		return `--sky-from: var(--sky-${from}); --sky-to: var(--sky-${to}); --sky-mix: ${Math.round(share * 100)}%`;
	});
</script>

<svg
	viewBox="0 0 {drawing.w} {drawing.h}"
	data-wide={wide ? '' : undefined}
	style={skyStyle}
	role={label ? 'img' : undefined}
	aria-label={label}
	aria-hidden={label ? undefined : 'true'}
>
	<!-- The sky under the sun's crossed path, strongest at the top. -->
	<linearGradient id="{id}-sky" x1="0" y1="0" x2="0" y2="1">
		<stop class="sky-top" offset="0" />
		<stop class="sky-low" offset="1" />
	</linearGradient>
	<clipPath id="{id}-passed"><rect x="0" y="0" width={x} height={ground} /></clipPath>
	<path d="{path} Z" fill="url(#{id}-sky)" clip-path="url(#{id}-passed)" />
	<path class="path" d={path} />
	<path class="crossed" d={path} clip-path="url(#{id}-passed)" />
	<line class="horizon" x1={drawing.line} y1={ground} x2={drawing.w - drawing.line} y2={ground} />
	<!-- Over the horizon, so it rises and sets on the path's ends. -->
	<g class="sun">
		<circle class="glow" cx={x} cy={y} r={drawing.glow} />
		<circle class="disc" cx={x} cy={y} r={drawing.sun} />
	</g>
</svg>

<style>
	svg {
		width: 4rem;
		height: 2.35rem;
		overflow: hidden;
		/* The sky's colour for the time of day (skyStyle), between two of the theme's sky colours. */
		--sky: color-mix(in srgb, var(--sky-from), var(--sky-to) var(--sky-mix));
		/* colour-ok: the share moves with the day's time */
	}
	/* The sun's glow may spill into the row's padding as it pulses on the horizon. */
	svg[data-wide] {
		width: 100%;
		height: 100%;
		overflow: visible;
	}
	.path {
		fill: none;
		stroke: var(--on-surface-muted);
		stroke-width: 0.75;
		stroke-dasharray: 1.5 1.5;
	}
	.crossed {
		fill: none;
		stroke: var(--sky);
		stroke-width: 1.2;
	}
	.horizon {
		stroke: var(--on-surface-muted);
		stroke-width: 1.5;
		stroke-linecap: round;
	}
	svg[data-wide] .path {
		stroke-width: 1.2;
		stroke-dasharray: 1.5 4;
	}
	svg[data-wide] .crossed {
		stroke-width: 1.8;
	}
	svg[data-wide] .horizon {
		stroke-width: 2;
	}
	.sky-top {
		stop-color: var(--sky);
		stop-opacity: 0.6;
	}
	.sky-low {
		stop-color: var(--sky);
		stop-opacity: 0.1;
	}
	.sun {
		fill: var(--sky-sun);
	}
	.sun .glow {
		fill: var(--sky);
		opacity: 0.3;
	}
	/* The sun breathes slowly (Trevor, 2026-10-28): its glow swells and fades, the disc with it. */
	.sun .glow,
	.sun .disc {
		transform-box: fill-box;
		transform-origin: center;
	}
	:global(:root:not([data-motion-off])) .sun .glow {
		animation: sun-glow 4s ease-in-out infinite;
	}
	:global(:root:not([data-motion-off])) .sun .disc {
		animation: sun-swell 4s ease-in-out infinite;
	}
	@keyframes sun-glow {
		0%,
		100% {
			transform: scale(0.9);
			opacity: 0.35;
		}
		50% {
			transform: scale(1.25);
			opacity: 0.12;
		}
	}
	@keyframes sun-swell {
		0%,
		100% {
			transform: scale(1);
		}
		50% {
			transform: scale(1.04);
		}
	}
</style>
