<script lang="ts">
	import { preferences } from '#lib/ui/preferences.svelte.ts';
	import { FLOWER_ANGLE, leafLayout, type LeafMarks } from './leaves.ts';
	import { iconFallback } from './icon-fallback.ts';

	interface Props {
		/** Icon image URL; the face stays (empty) when there is none. */
		src?: string;
		/** Shown instead if `src` fails to load (a homebrew image's dead link, or offline). */
		fallback?: string;
		/** Accessible name: the character and what the leaves say. */
		label: string;
		leaves: LeafMarks;
		/** Fixed size in px, so the token never changes size when data or icons arrive. */
		size?: number;
		/** The character's name, written along the bottom of the token (grimoire tokens). */
		name?: string;
		/**
		 * Night order numbers in a badge on the side leaves (Settings, Trevor 2026-10-17): the
		 * first night on the left leaf, other nights on the right. Shown only with the leaf.
		 */
		nightNumbers?: { first?: number; other?: number };
	}

	let { src, fallback, label, leaves, size = 56, name, nightNumbers }: Props = $props();
	// Theme > Character tokens: the reminder leaves (on), the night leaves (on) and the setup flower
	// (off) can be switched.
	const appearance = $derived(preferences.current.tokenAppearance);
	const shown = $derived({
		...leaves,
		...(appearance.reminderLeaves ? {} : { reminders: 0 }),
		...(appearance.nightLeaves === 'off' ? { firstNight: false, otherNight: false } : {})
	});
	// Each badge sits on the middle of its leaf (the leaf runs from the rim inwards). The
	// user's Night order badge size (--night-badge-scale) scales it about that point.
	const badges = $derived(
		[
			{ night: 'first', x: 12.5, value: shown.firstNight ? nightNumbers?.first : undefined },
			{ night: 'other', x: 87.5, value: shown.otherNight ? nightNumbers?.other : undefined }
		].flatMap((b) =>
			b.value === undefined
				? []
				: [{ ...b, text: String(b.value), width: Math.max(16, 7 + String(b.value).length * 6.5) }]
		)
	);
	const layout = $derived(leafLayout(shown));
	const flower = $derived(appearance.setupFlower && !!leaves.setup);
	// A leaf pointing up from (0,0) to (0,-19), with a midrib. Leaves hang from the rim of the
	// face towards the middle, always inside the token (Trevor, 2026-10-15).
	const LEAF = 'M0 0 C7 -5 7 -13 0 -19 C-7 -13 -7 -5 0 0 Z';
	// The setup flower: five petals round a centre, inside the face at the bottom right.
	const FLOWER_R = 36;
	const flowerX = 50 + FLOWER_R * Math.cos((FLOWER_ANGLE * Math.PI) / 180);
	const flowerY = 50 + FLOWER_R * Math.sin((FLOWER_ANGLE * Math.PI) / 180);
	const PETALS = [0, 72, 144, 216, 288];

	const NAME_SIZE = 13;
	/**
	 * The name's own width in the token's font, measured once drawn: a guess from its letter
	 * count left Boomdandy a letter too long for the edge, and the path cut off its last
	 * letter (Trevor, 2026-11-04). The guess stands in until the measure is in.
	 */
	let natural = $state<{ name: string; width: number }>();
	const nameWidth = $derived(
		natural && natural.name === name ? natural.width : (name?.length ?? 0) * NAME_SIZE * 0.62
	);
	/** Squeezes a long name into `room`; short ones keep their natural width. */
	const fit = (room: number) => (name && nameWidth > room ? room : undefined);
	/** Measures the name off the path, again when the fonts or the font setting change. */
	function measureName(node: SVGTextElement) {
		const measured = name;
		void preferences.current;
		const read = () => {
			const width = node.getComputedTextLength();
			if (measured && width > 0) natural = { name: measured, width };
		};
		read();
		const frame = requestAnimationFrame(read);
		document.fonts?.addEventListener('loadingdone', read);
		return () => {
			cancelAnimationFrame(frame);
			document.fonts?.removeEventListener('loadingdone', read);
		};
	}

	// Edge: along the bottom inside the rim, clear of the side leaves (at 180° and 0°). With
	// the setup flower (at 45°) it stops short of the flower only when Theme > Character tokens says so
	// (off by default, Trevor 2026-10-19). The top of the rim belongs to the reminder leaves.
	const EDGE_R = 37;
	const EDGE_FROM = 150;
	const edgeTo = $derived(flower && appearance.setupMovesName ? 68 : 30);
	const edgePath = $derived.by(() => {
		const point = (degrees: number) => {
			const a = (degrees * Math.PI) / 180;
			return `${(50 + EDGE_R * Math.cos(a)).toFixed(2)} ${(50 + EDGE_R * Math.sin(a)).toFixed(2)}`;
		};
		return `M ${point(EDGE_FROM)} A ${EDGE_R} ${EDGE_R} 0 0 0 ${point(edgeTo)}`;
	});
	const edgeLength = $derived(fit((EDGE_R * (EDGE_FROM - edgeTo) * Math.PI) / 180));

	const pathId = $props.id();
</script>

<!-- Drawn at the size given: the Character token size setting only sizes the board's seats
     (Trevor, 2026-10-19), which pass it in. -->
<span
	class="token"
	data-token-face
	data-named={name ? '' : undefined}
	role="img"
	aria-label={label}
	style:--token-size="{size}px"
>
	<svg viewBox="0 0 100 100" aria-hidden="true">
		<circle class="face" cx="50" cy="50" r="48" />
	</svg>
	<!-- The icon fills most of the face, as on a real token (Trevor, 2026-10-16), less the name's band. -->
	{#if src}<img
			{src}
			alt=""
			width={size}
			height={size}
			loading="lazy"
			referrerpolicy="no-referrer"
			{@attach iconFallback(fallback)}
		/>{/if}
	<!-- Leaves are drawn over the icon, so they always show. -->
	<svg class="marks" viewBox="0 0 100 100" aria-hidden="true">
		{#each layout as leaf, i (i)}
			<g
				class="leaf"
				data-kind={leaf.kind}
				transform="rotate({leaf.angle + 90} 50 50) translate(50 5) rotate(180) scale(0.8)"
			>
				<path d={LEAF} />
				<path class="rib" d="M0 -2 L0 -16" />
			</g>
		{/each}
		{#if flower}
			<g
				class="flower"
				data-kind="setup"
				data-testid="setup-flower"
				transform="translate({flowerX} {flowerY})"
			>
				{#each PETALS as angle (angle)}
					<ellipse cx="0" cy="-4.2" rx="2.8" ry="4.2" transform="rotate({angle})" />
				{/each}
				<circle class="centre" r="2.4" />
			</g>
		{/if}
		{#if name}
			<!-- Never seen: only measures the name's width in the token's font. -->
			<text class="name measure" font-size={NAME_SIZE} {@attach measureName}>{name}</text>
			<path id="name-{pathId}" d={edgePath} fill="none" />
			<text class="name" font-size={NAME_SIZE} text-anchor="middle" data-testid="token-name"
				><textPath
					href="#name-{pathId}"
					startOffset="50%"
					textLength={edgeLength}
					lengthAdjust="spacingAndGlyphs">{name}</textPath
				></text
			>
		{/if}
	</svg>
	{#if badges.length}
		<svg class="night-badges" viewBox="0 0 100 100" aria-hidden="true">
			{#each badges as badge (badge.night)}
				<g
					class="night-badge"
					data-testid="night-badge"
					data-night={badge.night}
					style:transform="translate({badge.x}px, 50px) scale(var(--night-badge-scale, 1))"
				>
					<rect x={-badge.width / 2} y="-8" width={badge.width} height="16" rx="8" />
					<text y="4" font-size="11" text-anchor="middle">{badge.text}</text>
				</g>
			{/each}
		</svg>
	{/if}
</span>

<style>
	.token {
		position: relative;
		display: inline-block;
		flex: none;
		width: var(--token-size);
		height: var(--token-size);
	}
	svg {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
	}
	/* Badges may reach past the rim at large sizes. */
	.night-badges {
		overflow: visible;
		pointer-events: none;
	}
	/* The same neutral pill as the player name badge (PlayerNameMark). */
	.night-badge rect {
		fill: var(--surface-raised);
		stroke: var(--border);
		stroke-width: 0.75;
	}
	.night-badge text {
		fill: var(--on-surface);
		font-family: var(--font-control);
		font-weight: 600;
		font-variant-numeric: tabular-nums;
	}
	.face {
		fill: var(--token-face);
		stroke: var(--token-face-shade, var(--border));
		stroke-width: 2;
	}
	.flower ellipse {
		fill: var(--token-flower);
	}
	.flower .centre {
		fill: var(--token-flower-centre);
	}
	.leaf path {
		fill: var(--leaf);
	}
	.leaf .rib {
		fill: none;
		stroke: var(--token-face);
		stroke-width: 1;
		opacity: 0.6;
	}
	/* Character icon size (Theme > Character tokens) scales it about the middle. */
	img {
		position: absolute;
		left: 50%;
		top: 50%;
		width: calc(74% * var(--token-icon, 1));
		height: calc(74% * var(--token-icon, 1));
		translate: -50% -50%;
		object-fit: contain;
	}
	/* With the name along the bottom, the icon is smaller and higher, so the name has its own
	   band and never runs over the picture (Trevor, 2026-12-17: "better fit emojis with
	   character names so they do not overlap"). Its bottom stays above the ends of the name's
	   arc, which rise towards the side leaves, so wide emoji (lips, a magnifying glass) clear
	   the first and last letters too. */
	[data-named] img {
		top: 35%;
		width: calc(48% * var(--token-icon, 1));
		height: calc(48% * var(--token-icon, 1));
	}
	.name {
		fill: var(--on-token);
		font-family: var(--font-character);
		font-weight: 700;
	}
	.measure {
		visibility: hidden;
	}
</style>
