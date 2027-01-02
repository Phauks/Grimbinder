<script lang="ts">
	import {
		dayLabel,
		featuresHere,
		gameRuleset,
		nightLabel
	} from '#lib/features/reference/game-words.svelte.ts';
	import { untrack } from 'svelte';
	import * as dayTimers from '#lib/core/rules/day/day-timer.ts';
	import { townCounts, type TownSeat } from '#lib/core/rules/day/voting.ts';
	import { townVoting } from '#lib/core/rules/day/voting-table.ts';
	import { type PlayersPhase, type SetupLook } from '#lib/core/rules/game-phase.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { contextCharacters } from '#lib/features/characters/character-context.ts';
	import { officialData } from '#lib/features/characters/game-data.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import type { Candle, SeatConnection } from '#lib/core/sync/seat-presence.ts';
	import ConnectedDialog from './ConnectedDialog.svelte';
	import CountBadge from './CountBadge.svelte';
	import DaySun from './DaySun.svelte';
	import SetupSky from './SetupSky.svelte';
	import { WatchedTimer } from './watched-timer.svelte.ts';

	/**
	 * A player's status line for where the game is up to (Trevor, 2026-10-26): Setup, the
	 * night, the day with its timer, or Town once the Storyteller calls Back to town, always
	 * with which night or day it is.
	 *
	 * The Storyteller's day timer on a player's phone (Trevor, 2026-10-26: "timer populates on
	 * other screens"), always as a sun (Trevor, 2026-10-29): it rises on the left and crosses the sky
	 * to set on the right as the day's time runs out, filling the sky beneath its path. At the
	 * right the time is all but up; it waits there until the Storyteller ends the day, and less
	 * time from the Storyteller only moves it faster.
	 *
	 * Given the seats, a tap opens the day's counts (Trevor, 2026-10-27): who is alive, the
	 * votes to put a nominee on the block and the ghost votes left, worked out as the
	 * Storyteller's are (`townCounts`), in a sheet so the line itself never grows. While a
	 * living Traveller is in play it also shows the players needed to exile one (Trevor,
	 * 2026-10-28).
	 *
	 * `wide`, on the player screen's own row (Trevor, 2026-10-27: "a sun that takes up 80% of the
	 * width", "flat arc ... more circular"): the sun crosses a shallow slice of a circle across
	 * 80% of the row. That slot is kept in every phase, so the row is as tall at night as by day.
	 *
	 * The sun itself is `DaySun`. With the Storyteller's switch on (Trevor, 2026-12-23: "Time
	 * showing should be a storyteller toggle"), the time left shows under the day. At night the slot shows
	 * a night sky instead, a crescent moon and stars with no arc, so it is never empty. In Setup
	 * it shows what the Storyteller chose (`SetupSky`): the seats' candles, the town at dusk or
	 * the dusk sky. Given the seats' connections, a tap on the candles opens who is connected
	 * instead of the counts, which mean nothing before the game (Trevor, 2026-10-29).
	 */
	interface Props {
		phase: PlayersPhase;
		/** The day's timer, while the Storyteller shows it to players. */
		timer?: dayTimers.PublicDayTimer;
		/** The town's seats, for the counts a tap opens; without them the line only shows. */
		seats?: readonly TownSeat[];
		/** Alone on its own row: the big sun (above). */
		wide?: boolean;
		/** What shows beside Setup on the wide row, as the Storyteller chose. */
		setupLook?: SetupLook;
		/** The seats' candles, for the candles beside Setup. */
		candles?: readonly Candle[];
		/** Connected phones with no seat, a count beside the candles. */
		unseated?: number;
		/** Each seat's connection, for the list a tap on the candles opens. */
		connections?: readonly SeatConnection[];
		/** The names of the phones with no seat, where they are known. */
		unseatedNames?: readonly string[];
	}

	let {
		phase,
		timer,
		seats,
		wide = false,
		setupLook,
		candles,
		unseated = 0,
		connections,
		unseatedNames
	}: Props = $props();
	const title = $derived(
		phase.kind === 'setup'
			? t('day.setup')
			: phase.kind === 'night'
				? nightLabel(phase.number)
				: phase.kind === 'town'
					? t('day.town')
					: dayLabel(phase.number)
	);

	let countsOpen = $state(false);
	let connectedOpen = $state(false);
	/** The candles beside Setup, with who is connected behind them. */
	const showsConnected = $derived(
		wide && phase.kind === 'setup' && setupLook === 'candles' && !!connections
	);
	const characters = contextCharacters();
	/** The voting rules of the Travellers the town knows (the Voudon: most votes, no majority). */
	const table = $derived.by(() => {
		const lookup = characters?.() ?? officialData.current?.byId;
		return seats && lookup ? townVoting(seats, lookup) : {};
	});
	const counts = $derived(
		!showsConnected && seats && featuresHere().has('death')
			? townCounts(seats, table, gameRuleset())
			: undefined
	);
	const taps = $derived(showsConnected || !!counts);
	const aliveLabel = $derived(
		counts && t('day.aliveLabel', { count: counts.alive, total: counts.total })
	);
	const votesLabel = $derived(
		counts &&
			(table.noMajority
				? t('day.count.mostVotes')
				: counts.needed === undefined
					? undefined
					: t('day.votesBadgeLabel', { count: counts.needed, alive: counts.alive }))
	);
	const exileLabel = $derived(
		counts?.exile !== undefined
			? t('day.exileLabel', { count: counts.exile, total: counts.total })
			: undefined
	);
	const ghostLabel = $derived(counts && t('day.ghostVotesLabel', { count: counts.ghostVotes }));

	/** By day the sun; in Town the sun, set. */
	const showTimer = $derived(!!timer && (phase.kind === 'day' || phase.kind === 'town'));
	const watched = new WatchedTimer();
	/** The time beside the sun, while the Storyteller shows it; in Town the day's time is over.
	    A slow game's nights have an end too. */
	const timed = $derived(
		!!timer?.showTime && (phase.kind === 'day' || (!!timer.slow && phase.kind === 'night'))
	);
	// Each copy from the room replaces the last; untracked, as set reads what it writes.
	$effect(() => {
		const next = timer;
		untrack(() => watched.set(next));
	});
	$effect(() => () => watched.stop());
	const id = $props.id();
	/**
	 * The share of the day's time left. Called Back to town, the sun has set at the end of its
	 * path (Trevor, 2026-10-27), wherever the timer stopped.
	 */
	const left = $derived(phase.kind === 'town' ? 0 : watched.left);
	/** The night sky's drawing, in the wide sun's units: its size, and the horizon's height. */
	const SKY_W = 270;
	const SKY_H = 60;
	const GROUND = SKY_H - 10;
	/** The night's stars, in the wide sky's units: scattered, a few brighter. */
	const STARS = [
		[18, 30],
		[34, 12],
		[52, 40],
		[70, 22],
		[88, 8],
		[104, 34],
		[122, 16],
		[140, 44],
		[158, 26],
		[176, 8],
		[214, 18],
		[232, 42],
		[250, 26],
		[262, 10],
		[44, 26],
		[134, 4],
		[226, 6]
	] as const;
	/** The moon, up and to the right of the middle. */
	const MOON = { x: 196, y: 20, r: 9 };
</script>

<svelte:element
	this={taps ? 'button' : 'div'}
	type={taps ? 'button' : undefined}
	class="players-status"
	data-testid="players-status"
	data-phase={phase.kind}
	data-wide={wide ? '' : undefined}
	aria-haspopup={taps ? 'dialog' : undefined}
	aria-label={showsConnected ? t('day.connected.open') : undefined}
	onclick={showsConnected
		? () => (connectedOpen = true)
		: counts
			? () => (countsOpen = true)
			: undefined}
	role={taps ? undefined : 'group'}
>
	<span class="words" data-timed={timed ? '' : undefined}>
		<span class="title">{title}</span>
		<!-- Town says which day it is too. -->
		{#if phase.kind === 'town'}<span class="day">{dayLabel(phase.number)}</span>{/if}
		{#if timed}<span class="time" role="timer" data-testid="players-time">{watched.clock}</span
			>{/if}
	</span>
	{#if wide}
		<!-- Kept in every phase, so the row never changes height. -->
		<span class="sky-slot">
			{#if showTimer}{@render shownTimer()}{:else if phase.kind === 'night'}{@render nightSky()}{:else if phase.kind === 'setup' && setupLook}<SetupSky
					look={setupLook}
					{candles}
					{unseated}
				/>{/if}
		</span>
	{:else if showTimer}{@render shownTimer()}{/if}
</svelte:element>

{#snippet nightSky()}
	<!-- Only a picture: the words beside it say which night it is. -->
	<svg
		class="night-sky"
		data-testid="players-night-sky"
		viewBox="0 0 {SKY_W} {SKY_H}"
		aria-hidden="true"
	>
		<linearGradient id="{id}-night" x1="0" y1="0" x2="0" y2="1">
			<stop class="night-top" offset="0" />
			<stop class="night-low" offset="1" />
		</linearGradient>
		<!-- The sky fades out at either end rather than stopping at an edge. -->
		<linearGradient id="{id}-ends" x1="0" y1="0" x2="1" y2="0">
			<stop class="hidden" offset="0" />
			<stop class="shown" offset="0.12" />
			<stop class="shown" offset="0.88" />
			<stop class="hidden" offset="1" />
		</linearGradient>
		<mask id="{id}-fade"
			><rect x="0" y="0" width={SKY_W} height={GROUND} fill="url(#{id}-ends)" /></mask
		>
		<mask id="{id}-crescent">
			<rect class="shown" x="0" y="0" width={SKY_W} height={SKY_H} />
			<circle
				class="hidden"
				cx={MOON.x + MOON.r * 0.45}
				cy={MOON.y - MOON.r * 0.3}
				r={MOON.r * 0.85}
			/>
		</mask>
		<rect
			x="0"
			y="0"
			width={SKY_W}
			height={GROUND}
			fill="url(#{id}-night)"
			mask="url(#{id}-fade)"
		/>
		{#each STARS as [x, y], i (i)}
			<circle
				class="star"
				data-bright={i % 3 ? undefined : ''}
				cx={x}
				cy={y}
				r={i % 4 ? 0.9 : 1.5}
			/>
		{/each}
		<circle class="moon-glow" cx={MOON.x} cy={MOON.y} r={MOON.r * 1.6} />
		<circle class="moon" cx={MOON.x} cy={MOON.y} r={MOON.r} mask="url(#{id}-crescent)" />
		<line class="horizon" x1="6" y1={GROUND} x2={SKY_W - 6} y2={GROUND} />
	</svg>
{/snippet}

{#snippet shownTimer()}
	{#if timer}
		<span
			class="players-timer"
			data-testid="players-timer"
			data-done={watched.done || phase.kind === 'town' ? '' : undefined}
		>
			<DaySun {left} {wide} label={t('day.sunLabel', { percent: Math.round(left * 100) })} />
		</span>
	{/if}
{/snippet}

{#if showsConnected && connections}
	<ConnectedDialog bind:open={connectedOpen} {connections} {unseated} {unseatedNames} />
{/if}

{#if counts}
	<!-- Read only: the Storyteller's badges, each with its words beside it. -->
	<Dialog bind:open={countsOpen} {title}>
		<ul class="counts" data-testid="players-counts">
			<li>
				<CountBadge kind="alive" label={aliveLabel!} testid="players-alive"
					><Icon name="alive" />{t('day.aliveBadge', {
						count: counts.alive,
						total: counts.total
					})}</CountBadge
				><span>{aliveLabel}</span>
			</li>
			<!-- None in a game with no day vote the app counts (its day part is none). -->
			{#if counts.needed !== undefined}
				<li>
					<CountBadge kind="votes" label={votesLabel!} testid="players-votes-needed"
						><Icon name="vote" />{counts.needed}</CountBadge
					><span>{votesLabel}</span>
				</li>
			{/if}
			{#if counts.exile !== undefined}
				<!-- Only while a living Traveller is in play: nobody else can be exiled. -->
				<li>
					<CountBadge kind="votes" label={exileLabel!} testid="players-exile-needed"
						><Icon name="exile" />{counts.exile}</CountBadge
					><span>{exileLabel}</span>
				</li>
			{/if}
			<!-- None in a game whose dead don't vote (Werewolf). -->
			{#if gameRuleset().death.vote !== 'none'}
				<li>
					<CountBadge kind="ghost" label={ghostLabel!} testid="players-ghost-votes"
						><Icon name="ghostVote" weight="fill" />{counts.ghostVotes}</CountBadge
					><span>{ghostLabel}</span>
				</li>{/if}
		</ul>
	</Dialog>
{/if}

<style>
	/* Beside the "You" row, in its look: the same edge, fill and corners. Wide enough for the
	   day and its sun from the start, so the row doesn't shift as the phase changes. */
	.players-status {
		display: inline-flex;
		flex-shrink: 0;
		align-items: center;
		justify-content: center;
		gap: var(--space-2);
		box-sizing: border-box;
		min-width: calc(var(--tap-target) * 3.25);
		min-height: var(--tap-target);
		padding: 0 var(--space-3);
		border: 1px solid var(--border);
		border-radius: var(--radius-md);
		background: var(--surface-raised);
		color: var(--on-surface);
		font: inherit;
	}
	/* The day on the left, the sky across 80% of the row (Trevor, 2026-10-27). */
	.players-status[data-wide] {
		justify-content: space-between;
		gap: var(--space-1);
		padding: var(--space-1) var(--space-2);
	}
	/* Never narrower than its words: at a large text size the sky gives way, not the day's name,
	   which ran out over the menu button. */
	.players-status[data-wide] .words {
		flex: 1;
		min-width: max-content;
	}
	.sky-slot {
		display: flex;
		flex: 0 1 80%;
		align-items: center;
		justify-content: center;
		min-width: 0;
		aspect-ratio: 270 / 60;
		/* Its box sets a lower ceiling where it sits in a toolbar (PlayerPane). */
		max-height: var(--sky-max, 7rem);
	}
	.sky-slot .players-timer {
		width: 100%;
		height: 100%;
		justify-content: center;
	}
	.night-sky {
		width: 100%;
		height: 100%;
		overflow: visible;
	}
	button.players-status {
		cursor: pointer;
	}
	/* Rows with lines between them, each badge in a column of its own width. */
	.counts {
		display: grid;
		grid-template-columns: calc(var(--tap-target) * 2) 1fr;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.counts li {
		display: grid;
		grid-column: 1 / -1;
		grid-template-columns: subgrid;
		align-items: center;
		gap: var(--space-3);
		padding: var(--space-2) 0;
	}
	.counts li + li {
		border-top: 1px solid var(--border);
	}
	.words {
		display: flex;
		flex-direction: column;
		align-items: center;
		line-height: calc(1.2 * var(--line-spacing));
	}
	.title {
		font-weight: 700;
		white-space: nowrap;
	}
	.day {
		color: var(--on-surface-muted);
		font-size: 0.85em;
		white-space: nowrap;
	}
	/* The time leads and the day sits small over it, in the height the day had alone. */
	.words[data-timed] {
		line-height: calc(1.1 * var(--line-spacing));
	}
	.words[data-timed] .title {
		color: var(--on-surface-muted);
		font-size: 0.8em;
	}
	.time {
		color: var(--heading);
		font-size: 1.15em;
		font-variant-numeric: tabular-nums;
		font-weight: 700;
	}
	.players-status[data-wide]:has(.time) .sky-slot {
		flex-basis: 68%;
	}
	.players-timer {
		display: inline-flex;
		align-items: center;
	}
	.night-top {
		stop-color: var(--sky-night);
		stop-opacity: 0;
	}
	.night-low {
		stop-color: var(--sky-night);
		stop-opacity: 0.75;
	}
	/* Mask paint: white shows, black hides. */
	.shown {
		stop-color: white; /* colour-ok: a mask's paint, never seen */
		fill: white; /* colour-ok: a mask's paint, never seen */
	}
	.hidden {
		stop-color: black; /* colour-ok: a mask's paint, never seen */
		fill: black; /* colour-ok: a mask's paint, never seen */
	}
	.star {
		fill: var(--sky-moon);
		opacity: 0.55;
	}
	.star[data-bright] {
		opacity: 0.9;
	}
	.moon,
	.moon-glow {
		fill: var(--sky-moon);
	}
	.moon-glow {
		opacity: 0.08;
	}
	.horizon {
		stroke: var(--on-surface-muted);
		stroke-width: 2;
		stroke-linecap: round;
	}
	.players-status:has([data-done]) {
		border-color: var(--evil);
	}
</style>
