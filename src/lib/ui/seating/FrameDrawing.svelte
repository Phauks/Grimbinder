<script lang="ts">
	import {
		CLIP_RING,
		LAUREL_COLOURS,
		type Frame,
		type FrameShape
	} from '#lib/core/frames/index.ts';

	/**
	 * A frame's drawing (`core/frames`), filling the box it is placed in, and its motion
	 * (Trevor, 2026-10-28): a light sweeping across it or round it, inside its own outline; the
	 * whole drawing turning, pulsing, breathing, flickering or growing in again; or sparkles
	 * twinkling round it. All are CSS transforms, opacity or a short mask, so a full town of
	 * them stays smooth. The light is cut to the frame by a mask inside the drawing itself, not
	 * a CSS mask round a moving layer, which a browser may move without the mask and so sweep
	 * the light over the player's picture (Trevor, 2026-11-16).
	 * Purely decorative: the seat's label says everything, so it is hidden from screen readers.
	 */
	interface Props {
		frame: Frame;
		/**
		 * Regrow draws the laurel in once and then stays, rather than every few seconds. In a
		 * profile, where the arrival means nothing (Trevor, 2026-12-16: "when viewing user
		 * profile, don't auto refresh the join animation").
		 */
		once?: boolean;
	}

	let { frame, once = false }: Props = $props();

	/** How it moves (core/frames/motion.ts): the app's own or a Workshop motion's settings. */
	const moves = $derived(frame.moves);
	/** How far each sparkle sits past its even place, in shares of the gap, so they look scattered. */
	const SCATTER = [0, 0.25, 1 / 6, 0.25, 1 / 6, 1 / 6];
	/** Where Twinkle's sparkles sit round the ring, and each one's delay. */
	const sparkles = $derived.by(() => {
		if (moves?.move !== 'twinkle') return [];
		const { count = 0, seconds } = moves;
		return Array.from({ length: count }, (_, i) => {
			const radians = ((20 + ((i + SCATTER[i % 6]) * 360) / count) * Math.PI) / 180;
			return {
				left: 50 + 46 * Math.sin(radians),
				top: 50 - 46 * Math.cos(radians),
				delay: (i * 0.37) % seconds
			};
		});
	});
	const light = $derived(moves?.move === 'sweep' || moves?.move === 'orbit');
	const id = $props.id();
	/** A circle round the middle, for the ring a layered laurel is cut to. */
	const circle = (r: number) =>
		`M${50 - r} 50a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
	const clip = $derived(frame.clipped ? `url(#${id}-ring)` : undefined);
	/** Where a mask lets the light through; never seen itself. */
	const SHOW = 'white'; // colour-ok: a mask's paint, read only for where it is
	/** The light round the ring: a soft wedge, brightest near its leading edge. */
	const WEDGE = [0.15, 0.4, 0.75, 1, 0.6, 0.25].map((opacity, i) => {
		const from = ((300 + i * 10) * Math.PI) / 180;
		const to = ((310 + i * 10) * Math.PI) / 180;
		const point = (a: number) => `${50 + 80 * Math.sin(a)} ${50 - 80 * Math.cos(a)}`;
		return { d: `M50 50L${point(from)}L${point(to)}Z`, opacity };
	});
</script>

<!-- The frame's own outline, all in white: where the light may show. -->
{#snippet outline(part: FrameShape)}
	{#if part.shape === 'circle'}<circle
			cx={part.cx}
			cy={part.cy}
			r={part.r}
			fill={part.fill ? SHOW : 'none'}
			stroke={part.stroke ? SHOW : 'none'}
			stroke-width={part.width}
			opacity={part.opacity}
		/>{:else if part.shape === 'ellipse'}<ellipse
			cx={part.cx}
			cy={part.cy}
			rx={part.rx}
			ry={part.ry}
			transform="rotate({part.rotate} {part.cx} {part.cy})"
			fill={part.fill ? SHOW : 'none'}
			stroke={part.stroke ? SHOW : 'none'}
			stroke-width={part.width}
			opacity={part.opacity}
		/>{:else}<path
			d={part.d}
			fill={part.fill ? SHOW : 'none'}
			stroke={part.stroke ? SHOW : 'none'}
			stroke-width={part.width}
			stroke-linecap="round"
			stroke-linejoin="round"
			opacity={part.opacity}
		/>{/if}
{/snippet}

<span
	class="frame-drawing"
	data-motion={frame.motion}
	data-move={moves?.move}
	data-reverse={moves?.reverse}
	style:--motion-seconds={moves && `${moves.seconds}s`}
	style:--motion-strength={moves?.strength}
	data-once={once || undefined}
	aria-hidden="true"
>
	{#if moves?.glow}<span
			class="glow"
			style:--glow={frame.colour && LAUREL_COLOURS[frame.colour][1]}
			style:opacity={moves.glow}
		></span>{/if}
	<svg class="frame" viewBox="0 0 100 100" data-frame={frame.id}>
		{#if clip}<clipPath id="{id}-ring"
				><path
					d={circle(CLIP_RING.outer) + circle(CLIP_RING.inner)}
					clip-rule="evenodd"
				/></clipPath
			>{/if}
		<g clip-path={clip}>
			{#each frame.drawing as part, index (index)}
				{#if part.shape === 'circle'}
					<circle
						cx={part.cx}
						cy={part.cy}
						r={part.r}
						stroke-width={part.width}
						style:fill={part.fill ?? 'none'}
						style:stroke={part.stroke}
						style:opacity={part.opacity}
					/>
				{:else if part.shape === 'ellipse'}
					<ellipse
						cx={part.cx}
						cy={part.cy}
						rx={part.rx}
						ry={part.ry}
						transform="rotate({part.rotate} {part.cx} {part.cy})"
						stroke-width={part.width}
						style:fill={part.fill ?? 'none'}
						style:stroke={part.stroke}
						style:opacity={part.opacity}
					/>
				{:else}
					<path
						d={part.d}
						stroke-width={part.width}
						stroke-linecap="round"
						stroke-linejoin="round"
						style:fill={part.fill ?? 'none'}
						style:stroke={part.stroke}
						style:opacity={part.opacity}
					/>
				{/if}
			{/each}
		</g>
		{#if light}
			<defs>
				<mask id="{id}-outline" maskUnits="userSpaceOnUse" x="-50" y="-50" width="200" height="200">
					<g clip-path={clip}
						>{#each frame.drawing as part, index (index)}{@render outline(part)}{/each}</g
					>
				</mask>
				<linearGradient id="{id}-band" gradientTransform="rotate(15 0.5 0.5)">
					<stop offset="0.4" style:stop-color="var(--frame-shine)" stop-opacity="0" />
					<stop offset="0.5" style:stop-color="var(--frame-shine)" />
					<stop offset="0.6" style:stop-color="var(--frame-shine)" stop-opacity="0" />
				</linearGradient>
			</defs>
			<g class="shine" data-shimmer mask="url(#{id}-outline)">
				{#if moves?.move === 'sweep'}<rect
						class="band"
						x="-10"
						y="-10"
						width="120"
						height="120"
						fill="url(#{id}-band)"
					/>{:else}<g class="wedge">
						{#each WEDGE as slice, index (index)}<path
								d={slice.d}
								style:fill="var(--frame-shine)"
								opacity={slice.opacity}
							/>{/each}
					</g>{/if}
			</g>
		{/if}
	</svg>
	{#each sparkles as sparkle, i (i)}<span
			class="sparkle"
			style:left="{sparkle.left}%"
			style:top="{sparkle.top}%"
			style:animation-delay="{sparkle.delay}s"
		></span>{/each}
</span>

<style>
	.frame-drawing {
		position: relative;
		display: block;
		width: 100%;
		height: 100%;
		pointer-events: none;
	}
	.frame {
		display: block;
		width: 100%;
		height: 100%;
		overflow: visible;
	}
	/* A soft light past the ring's edge, clear of the face. */
	.glow {
		position: absolute;
		inset: -14%;
		background: radial-gradient(closest-side, transparent 72%, var(--glow) 78%, transparent);
	}
	/* Turns slowly round its centre, either way. */
	.frame-drawing[data-move='turn'] {
		animation: frame-turn var(--motion-seconds) linear infinite;
	}
	.frame-drawing[data-move='turn'][data-reverse] {
		animation-direction: reverse;
	}
	/* A heartbeat: two quick swells, then rest. */
	.frame-drawing[data-move='pulse'] {
		animation: frame-pulse var(--motion-seconds) ease-in-out infinite;
	}
	@keyframes frame-pulse {
		0%,
		40%,
		100% {
			scale: 1;
		}
		15% {
			scale: calc(1 + var(--motion-strength));
		}
		28% {
			scale: calc(1 + var(--motion-strength) / 2);
		}
	}
	/* Slowly brightening and dimming. */
	.frame-drawing[data-move='breathe'] {
		animation: frame-breathe var(--motion-seconds) ease-in-out infinite alternate;
	}
	@keyframes frame-breathe {
		from {
			opacity: calc(1 - var(--motion-strength));
		}
		to {
			opacity: 1;
		}
	}
	/* An uneven glow, like a candle. */
	.frame-drawing[data-move='flicker'] {
		animation: frame-flicker var(--motion-seconds) linear infinite;
	}
	@keyframes frame-flicker {
		0%,
		100% {
			opacity: 1;
		}
		8% {
			opacity: calc(1 - 0.65 * var(--motion-strength));
		}
		12% {
			opacity: calc(1 - 0.15 * var(--motion-strength));
		}
		31% {
			opacity: calc(1 - 0.88 * var(--motion-strength));
		}
		36% {
			opacity: 1;
		}
		58% {
			opacity: calc(1 - 0.44 * var(--motion-strength));
		}
		63% {
			opacity: calc(1 - var(--motion-strength));
		}
		70% {
			opacity: calc(1 - 0.09 * var(--motion-strength));
		}
	}
	/* The unlock draw-in again every few seconds: two arcs up from the foot. */
	@property --regrow-sweep {
		syntax: '<angle>';
		inherits: false;
		initial-value: 180deg;
	}
	.frame-drawing[data-move='regrow'] {
		mask-image: conic-gradient(
			from 180deg,
			currentColor 0deg var(--regrow-sweep),
			transparent var(--regrow-sweep) calc(360deg - var(--regrow-sweep)),
			currentColor calc(360deg - var(--regrow-sweep))
		);
		animation: frame-regrow var(--motion-seconds) ease-out infinite;
	}
	.frame-drawing[data-move='regrow'][data-once] {
		animation-iteration-count: 1;
	}
	@keyframes frame-regrow {
		0% {
			--regrow-sweep: 0deg;
		}
		18%,
		100% {
			--regrow-sweep: 180deg;
		}
	}
	/* Small four-pointed sparkles blinking on and off round the frame. */
	.sparkle {
		position: absolute;
		width: 12%;
		height: 12%;
		translate: -50% -50%;
		background: var(--frame-shine);
		clip-path: polygon(50% 0, 60% 40%, 100% 50%, 60% 60%, 50% 100%, 40% 60%, 0 50%, 40% 40%);
		opacity: 0;
		animation: frame-twinkle var(--motion-seconds) ease-in-out infinite;
	}
	@keyframes frame-twinkle {
		0%,
		60%,
		100% {
			opacity: 0;
			scale: 0.4;
		}
		30% {
			opacity: 1;
			scale: 1;
		}
	}
	@keyframes frame-turn {
		to {
			rotate: 1turn;
		}
	}
	/* A band of light crossing the frame, cut to its outline. */
	.band {
		transform-box: fill-box;
		animation: frame-shine var(--motion-seconds) linear infinite;
	}
	@keyframes frame-shine {
		from {
			transform: translateX(-100%);
		}
		to {
			transform: translateX(100%);
		}
	}
	/* Round the ring instead: a wedge of light turning about the centre, either way. */
	.wedge {
		transform-box: view-box;
		transform-origin: 50% 50%;
		animation: frame-turn var(--motion-seconds) linear infinite;
	}
	[data-reverse] .band {
		animation-direction: reverse;
	}
	[data-reverse] .wedge {
		scale: -1 1;
		animation-direction: reverse;
	}
	:global(:root[data-motion-off]) .frame-drawing[data-motion],
	:global(:root[data-motion-off]) .band,
	:global(:root[data-motion-off]) .wedge {
		animation: none;
	}
	:global(:root[data-motion-off]) .frame-drawing[data-move='regrow'] {
		mask-image: none;
	}
	:global(:root[data-motion-off]) .shine,
	:global(:root[data-motion-off]) .sparkle {
		display: none;
	}
</style>
