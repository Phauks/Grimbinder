<script lang="ts">
	import { countryFlagPath, isCountryFlag } from '#lib/core/profile/country-flags.ts';
	import { nameFlags, type ShownFlags } from '#lib/core/profile/flags.ts';
	import FollowedEye from '#lib/ui/icons/FollowedEye.svelte';
	import SignalBars from '#lib/ui/icons/SignalBars.svelte';

	/**
	 * A seat's player name in a pill straddling the bottom of its token's rim (Trevor,
	 * 2026-10-17: "player name is badge"). It fills its parent, which must be exactly the
	 * token's box, and sits over the token rather than inside it. The leaves, the
	 * icon and the character name on the edge never move for it.
	 */
	interface Props {
		name: string;
		/** The player's flags: the ones beside their name go in the pill, after it. */
		flags?: ShownFlags;
		/** Their connection is slow in the call: signal bars before their name. */
		slow?: boolean;
		/** Someone watching follows them: an eye before their name (plan M235). */
		followed?: boolean;
		/** Their pronouns, small on a second line under the name (Trevor, 2026-12-31). */
		pronouns?: string;
	}

	let { name, flags, slow = false, followed = false, pronouns }: Props = $props();

	const SIZE = 10;
	/** One flag's width in the pill, and the room it takes with the gap before it. */
	const FLAG = 11.4;
	const FLAG_ROOM = 13;
	const shown = $derived(nameFlags(flags));
	/** The slow connection's bars, and the room they take with the gap after them. */
	const BARS = 8;
	/** The follower's eye, before them, with its gap. */
	const EYE = 9;
	const eye = $derived(followed ? 11 : 0);
	const lead = $derived(eye + (slow ? 11 : 0));
	const extra = $derived(shown.length * FLAG_ROOM + lead);
	/** The name's own part of the pill; the flags' part follows it. */
	const width = $derived(Math.min(96 - extra, name.length * SIZE * 0.55 + 10));
	const left = $derived(50 - (width + extra) / 2);
	/** The pronouns' line, and the pill made wide enough for it. */
	const UNDER = 9;
	const underRoom = $derived((pronouns?.length ?? 0) * UNDER * 0.55);
	const pill = $derived(Math.max(width + extra, Math.min(96, pronouns ? underRoom + 11 : 0)));
	/** Squeezes a long name into the pill; short ones keep their natural width. */
	const length = $derived(name.length * SIZE * 0.55 > width - 8 ? width - 8 : undefined);
</script>

<svg class="player-name" viewBox="0 0 100 100" aria-hidden="true" data-testid="token-player-name">
	<rect x={50 - pill / 2} y="90" width={pill} height={pronouns ? 24.5 : 14} rx={pronouns ? 8 : 7} />
	{#if followed}<FollowedEye x={left + 4} y={92.5} width={EYE} height={EYE} />{/if}
	{#if slow}<SignalBars slow x={left + eye + 5} y={92.8} width={BARS} height={BARS} />{/if}
	<text
		x={left + lead + width / 2}
		y="100.5"
		font-size={SIZE}
		text-anchor="middle"
		textLength={length}
		lengthAdjust="spacingAndGlyphs">{name}</text
	>
	{#if pronouns}<text
			class="pronouns"
			x="50"
			y="110.6"
			font-size={UNDER}
			text-anchor="middle"
			textLength={underRoom > pill - 8 ? pill - 8 : undefined}
			lengthAdjust="spacingAndGlyphs"
			data-testid="seat-pronouns">{pronouns}</text
		>{/if}
	{#each shown as id, i (id)}
		{@const box = {
			x: left + lead + width - 3 + i * FLAG_ROOM,
			y: 93.2,
			width: FLAG,
			height: (FLAG * 2) / 3
		}}
		{#if isCountryFlag(id)}<image {...box} href={countryFlagPath(id)} data-flag={id} />
		{:else}<svg {...box} viewBox="0 0 30 20" data-flag={id}
				>{#await import('#lib/ui/flags/FlagShapes.svelte') then { default: FlagShapes }}<FlagShapes
						{id}
					/>{/await}</svg
			>{/if}
	{/each}
</svg>

<style>
	.player-name {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		overflow: visible;
		pointer-events: none;
		/* The badge size setting (--name-scale, Trevor 2026-10-17) grows it from its middle;
		   --name-offset moves it down, a share of the token (Trevor, 2026-10-18). */
		transform: translateY(calc(var(--name-offset, 0) * 100%)) scale(var(--name-scale, 1));
		transform-origin: 50% 97%;
	}
	text {
		font-family: var(--font-player);
		font-weight: 600;
		fill: var(--on-surface);
	}
	.pronouns {
		font-weight: 500;
		fill: var(--on-surface-muted);
	}
	/* The same neutral pill as the name under a seat. */
	rect {
		fill: var(--surface-raised);
		stroke: var(--border);
		stroke-width: 0.75;
	}
</style>
