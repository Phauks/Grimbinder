<script lang="ts" module>
	/** When the opening's move began (`performance.now()`), known once the first logo is drawn. */
	let openingFrom: number | undefined;

	/**
	 * The loading screen (src/app.html) plays the opening's move first, and the app's own logo goes
	 * on from there; it plays it whole when the app opened too fast for a loading screen. Once the
	 * app is on screen the opening is over: a game opened first, then Home, plays nothing.
	 */
	function openingBegan(): number {
		const loading = document.getElementById('boot-loading');
		if (!loading || getComputedStyle(loading).display === 'none') return -Infinity;
		const rising = loading
			.getAnimations({ subtree: true })
			.find((one) => one instanceof CSSAnimation && one.animationName.startsWith('opens-'));
		const played =
			Number(rising?.currentTime ?? 0) - Number(rising?.effect?.getTiming().delay ?? 0);
		return performance.now() - Math.max(0, played);
	}
</script>

<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { animationsOn } from '#lib/ui/animations.svelte.ts';
	import { LOGO_ART } from '#lib/core/logo/logo-art.ts';
	import { litPath } from '#lib/core/logo/moon-light.ts';
	import { lengthOf, moonTransform, poseAt, standing, type Pose } from './moons/draw.ts';
	import { moveAt, type MoonMoment } from './moons/moves.ts';

	interface Props {
		/** The two moons alone, where the whole logo has no room. */
		moons?: boolean;
		/** It is night in the game: the moons stand full. They turn as it changes. */
		night?: boolean;
		/** What this logo's coming on screen means, which its moons play (moons/moves.ts). */
		moment?: Extract<MoonMoment, 'appOpens' | 'menuOpens' | 'errorOpens'>;
	}

	let { moons = false, night = false, moment }: Props = $props();
	const foot = $props.id();
	const { left, top, width, height } = LOGO_ART.moonsBox;
	const viewBox = $derived(
		moons ? `${left} ${top} ${width} ${height}` : `0 0 ${LOGO_ART.width} ${LOGO_ART.height}`
	);

	/** Each moon as it moves; as it stands while nothing plays. */
	let moving = $state.raw<Pose[]>();
	const poses = $derived(moving ?? LOGO_ART.moons.map((moon) => standing(night, moon)));

	let frame = 0;
	function play(what: MoonMoment, from = performance.now()) {
		cancelAnimationFrame(frame);
		moving = undefined;
		const move = moveAt(what);
		if (!move || !animationsOn()) return;
		const draw = () => {
			const ms = performance.now() - from;
			const over = ms >= lengthOf(move) || !animationsOn();
			moving = over ? undefined : LOGO_ART.moons.map((_, index) => poseAt(move, ms, index));
			if (!over) frame = requestAnimationFrame(draw);
		};
		draw();
	}

	// Read before this logo is on the page, which ends the loading screen.
	if (untrack(() => moment) === 'appOpens') openingFrom ??= openingBegan();
	onMount(() => {
		if (moment) play(moment, moment === 'appOpens' ? openingFrom : undefined);
		return () => cancelAnimationFrame(frame);
	});

	let was = untrack(() => night);
	$effect.pre(() => {
		if (night === was) return;
		was = night;
		untrack(() => play(night ? 'nightFalls' : 'dayBreaks'));
	});
</script>

<!-- The logo's shapes, in the colour of the text around them. Its place sets the height. -->
<svg
	{viewBox}
	fill="currentColor"
	aria-hidden="true"
	data-moons={night ? 'full' : 'crescent'}
	data-moving={moving ? '' : undefined}
>
	<!-- A sunken moon is behind the word: nothing of it shows under the word's foot. -->
	<clipPath id={foot}>
		<rect y="-20" width={LOGO_ART.width} height={LOGO_ART.wordFoot + 20} />
	</clipPath>
	<g clip-path={poses.some((pose) => pose.sunk > 0) ? `url(#${foot})` : undefined}>
		{#each LOGO_ART.moons as moon, index (moon.x)}
			<g style:transform={moonTransform(moon, poses[index])}>
				<!-- The whole disc, faintly: the dark side, so a crescent still reads as an O. -->
				<circle class="disc" cx={moon.x} cy={LOGO_ART.moonsY} r={LOGO_ART.moonRadius} />
				<path d={litPath(moon, poses[index])} />
			</g>
		{/each}
	</g>
	{#if !moons}<path d={LOGO_ART.letters} />{/if}
</svg>

<style>
	svg {
		display: block;
		width: auto;
		height: var(--logo-height, calc(2.5 * var(--u)));
		max-width: 100%;
	}
	.disc {
		opacity: 0.28;
	}
</style>
