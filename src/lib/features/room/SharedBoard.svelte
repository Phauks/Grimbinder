<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { readSavedGame, savedOlder, SavedGameError } from '#lib/core/engine/index.ts';
	import type { SharedGrimoire } from '#lib/core/sync/room.ts';
	import { parsePublicLook } from '#lib/core/sync/public-projection.ts';
	import { parseSeatPictures } from '#lib/core/sync/room-pictures.ts';
	import { watchedTable } from '#lib/core/sync/watched-table.ts';
	import * as dayTimers from '#lib/core/rules/day/day-timer.ts';
	import { provideCharacters } from '#lib/features/characters/character-context.ts';
	import { loadOfficialData } from '#lib/features/characters/game-data.svelte.ts';
	import { WatchedTimer } from '#lib/features/day/watched-timer.svelte.ts';
	import { errorMessage } from '#lib/features/errors/app-error.ts';
	import ErrorBoundary from '#lib/features/errors/ErrorBoundary.svelte';
	import { OpenGame } from '#lib/features/game/session.svelte.ts';
	import { parseReminderCopyIds, parseReminderSpots } from '#lib/features/board/device-notes.ts';
	import { parseStageStarts, type EndedGame } from '#lib/features/board/game-progress.ts';
	import { Grimoire } from '#lib/features/grimoire/grimoire.svelte.ts';
	import GrimoireBoard from '#lib/features/grimoire/GrimoireBoard.svelte';
	import { parseAspect, parseSeatLayout } from '#lib/ui/seating/seat-layout.ts';
	import { lookForNewerBuild } from './newer-build.ts';

	/**
	 * The Storyteller's grimoire as another device sent it, drawn view-only: the view-only
	 * link (Specters) and the finished grimoire shared with players after the game (Share
	 * grim, plan R5). Each new grimoire is checked as a saved game before it shows.
	 */
	interface Props {
		shared: SharedGrimoire | undefined;
		/** Told whether a grimoire is drawn. */
		onReady?: (ready: boolean) => void;
		/** Told why the grimoire can't be shown, or `undefined` once it can. */
		onProblem?: (problem: string | undefined) => void;
		/** The room says the game is over: its History can be stepped through here. */
		over?: EndedGame;
		/** The room it came through, which holds the board's background picture. */
		room?: string;
		/** History can be looked through while the game goes on (Live games, Grim view). */
		history?: boolean;
		/** False leaves out the board's toolbar, for a board in a dialog of its own (the final grimoire). */
		toolbar?: boolean;
		/** The table alone, with no reminder bank or corner (the board sent with a question, plan M159). */
		plain?: boolean;
		/**
		 * The board's height in a box smaller than the screen (Grim view's dialog), in pixels;
		 * by default the screen's.
		 */
		boxHeight?: number;
		/** Clean, as Show the Grimoire shows it to a player: nothing to tap, the bluffs in the bank. */
		showing?: boolean;
	}

	let {
		shared,
		onReady,
		onProblem,
		over,
		room,
		history = false,
		toolbar = true,
		plain = false,
		boxHeight,
		showing = false
	}: Props = $props();

	let board = $state.raw<Grimoire>();
	/** The Storyteller's day timer, as sent with the grimoire. */
	const timer = new WatchedTimer();
	$effect(() => () => timer.stop());

	provideCharacters(() => board?.open.characters);

	$effect(() => {
		if (shared) void show(shared);
	});
	$effect(() => {
		onReady?.(!!board);
	});

	async function show(next: SharedGrimoire) {
		try {
			const saved = readSavedGame(next.saved);
			const data = await loadOfficialData();
			if (shared !== next) return;
			let drawn = board;
			if (!drawn || drawn.game.gameId !== saved.gameId || !drawn.open.follow(saved)) {
				drawn = new Grimoire(OpenGame.watch(data, saved));
			}
			drawn.layout = parseSeatLayout(next.layout);
			drawn.reminderSpots = parseReminderSpots(next.reminderSpots);
			drawn.copies = parseReminderCopyIds(next.copies);
			drawn.sentStarts = parseStageStarts(next.starts);
			drawn.look = parsePublicLook(next.look);
			drawn.room = room;
			drawn.aspect = parseAspect(next.aspect);
			drawn.pictures = parseSeatPictures(next.pictures);
			drawn.watched = watchedTable(next);
			timer.set(dayTimers.parseSharedTimer(next.timer));
			board = drawn;
			onProblem?.(undefined);
		} catch (e) {
			const tooNew = e instanceof SavedGameError && e.problem === 'too-new';
			// The Storyteller's app is newer: offer its build rather than a dead end.
			if (tooNew) lookForNewerBuild();
			// The Storyteller's app is older: it hears of this build from the room (host-view).
			const tooOld = e instanceof SavedGameError && savedOlder(next.saved);
			onProblem?.(
				tooNew ? t('room.grimoireTooNew') : tooOld ? t('room.grimoireTooOld') : errorMessage(e)
			);
		}
	}
</script>

{#if board}
	<ErrorBoundary area="grimoire">
		<GrimoireBoard
			grimoire={board}
			watching
			watchedTimer={timer.known ? timer : undefined}
			{over}
			watchedHistory={history}
			{toolbar}
			{plain}
			{boxHeight}
			{showing}
		/>
	</ErrorBoundary>
{/if}
