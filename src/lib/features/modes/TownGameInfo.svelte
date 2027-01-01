<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { ScriptMeta } from '#lib/core/data/index.ts';
	import { rulesetOf } from '#lib/core/data/ruleset/index.ts';
	import { STANDARD } from '#lib/core/modes/index.ts';
	import * as gameClock from '#lib/core/rules/game-clock.ts';
	import type { PublicCorner, PublicStoryteller } from '#lib/core/sync/public-projection.ts';
	import { shownRoomCode } from '#lib/ui/streamer-mode.ts';
	import { phaseText } from '#lib/features/reference/phase-text.ts';
	import ConnectionFigures from '#lib/features/room/ConnectionFigures.svelte';
	import { gameCallOf } from '#lib/features/voice/game-call.svelte.ts';
	import StorytellerProfile from '#lib/features/player/StorytellerProfile.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { dealtSeats } from '#lib/core/town/dealt-seats.ts';
	import { standardPlayerCounts } from './players-line.ts';
	import GameInfoSheet, { type GameInfo } from './GameInfoSheet.svelte';

	/**
	 * Game info on a player's grim, from the script's name in its line of game info (Trevor, 2026-10-30): what the
	 * Storyteller's board sends the town, laid out as the Storyteller's own Game info. The Storyteller's name opens their profile, so a player can add them as a friend.
	 */
	interface Props {
		/** The script's name, which opens it; without it, a sheet opened by `open` (the grim's ⓘ). */
		children?: Snippet;
		open?: boolean;
		meta: ScriptMeta;
		storytellerName?: string;
		/** The Storyteller's avatar, laurel and picture, for their profile as a player's shows. */
		storyteller?: PublicStoryteller;
		corner?: PublicCorner;
		/** The town's seats, to count the players and the Travellers it knows of. */
		seats: readonly { traveller?: string }[];
		/** The live room this phone is in; without it the Storyteller's name opens nothing. */
		roomCode?: string;
	}

	let {
		children,
		open = $bindable(false),
		meta,
		storytellerName,
		storyteller,
		corner,
		seats,
		roomCode
	}: Props = $props();
	let profileOpen = $state(false);
	/** The room this device is in, whose connection the sheet tells of. */
	const gameCall = gameCallOf();

	/** Game time ticks while it is open, as the line's does. */
	let clockNow = $state(Date.now());
	const clock = $derived(corner?.gameTime);
	$effect(() => {
		if (!open || !clock?.begun || clock.endedAt !== undefined) return;
		clockNow = Date.now();
		const tick = setInterval(() => (clockNow = Date.now()), 1000);
		return () => clearInterval(tick);
	});
	// 0:00 until the first night, as on the line: Game phase says Setup.
	const gameTime = $derived(
		!clock
			? undefined
			: !clock.begun
				? gameClock.formatGameLength(0)
				: clock.startedAt === undefined
					? undefined
					: gameClock.formatGameLength(
							gameClock.gameLength(
								clock.startedAt,
								Math.max(clockNow, clock.startedAt),
								clock.endedAt
							)
						)
	);

	/**
	 * The table's standard split, worked out here from the seats everyone can count: a setup
	 * change such as the Baron's is the Storyteller's to know
	 * (https://wiki.bloodontheclocktower.com/Baron).
	 */
	const players = $derived.by(() => {
		if (seats.length === 0) return undefined;
		const { travellers } = dealtSeats(seats);
		return standardPlayerCounts(seats.length, travellers || undefined, rulesetOf({ meta }));
	});
	const info = $derived<GameInfo>({
		script: meta.name,
		author: meta.author,
		version: corner?.version,
		game: corner?.game,
		storyteller: storytellerName,
		phase: corner?.phase && phaseText(corner.phase),
		gameTime,
		joinCode: roomCode ? shownRoomCode(roomCode) : null,
		players,
		rules: [
			{
				key: 'mode',
				label: t('modes.label'),
				value: corner && (corner.mode ?? STANDARD.name)
			},
			{ key: 'rules', label: t('modes.info.rules'), value: corner?.rules.join(', ') }
		]
	});
</script>

{#snippet connection()}<ConnectionFigures ping={gameCall?.player?.roundTrip} />{/snippet}
<GameInfoSheet
	bind:open
	{info}
	{children}
	onStoryteller={roomCode ? () => (profileOpen = true) : undefined}
	connection={roomCode ? connection : undefined}
/>
{#if roomCode}<StorytellerProfile
		bind:open={profileOpen}
		name={storytellerName}
		look={storyteller}
		{roomCode}
	/>{/if}
