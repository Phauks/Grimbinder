import type { GameLog } from '#lib/core/engine/index.ts';
import type { CharacterLookup, Game } from '#lib/core/model/index.ts';
import { publicBlock, publicHistory, type PublicHistory } from '#lib/core/sync/public-history.ts';
import {
	publicProjection,
	type PublicCorner,
	type PublicGameState,
	type PublicSeatLayout
} from '#lib/core/sync/public-projection.ts';
import { stageStarts } from '#lib/features/board/game-progress.ts';
import { liveDayTimer } from '#lib/features/day/day-timer.svelte.ts';
import { gameSettings } from '#lib/features/game-settings/game-settings.svelte.ts';
import { gameSheetRules } from '#lib/features/modes/sheet-rules.ts';
import { publicTravellerTest } from '#lib/features/player/travellers-in-play.ts';
import { gameSound } from '#lib/features/sound/room-sounds.svelte.ts';
import type { RoomHost } from './host.svelte.ts';
import { storytellerLook } from './storyteller-look.svelte.ts';

/** Each log's History, worked out once: it replays the game, and the table changes more often. */
const told = new WeakMap<GameLog, PublicHistory>();

/** The game so far as the town saw it. */
export function historyOf(log: GameLog, game: Game, characters: CharacterLookup): PublicHistory {
	let history = told.get(log);
	if (!history) {
		const { nights } = stageStarts.read(game.gameId);
		const publicTraveller = publicTravellerTest(game, characters);
		history = publicHistory({ log, characters, nights, publicTraveller });
		told.set(log, history);
	}
	return history;
}

/**
 * The game's public state as players' phones get it now: the town, where the game is up to,
 * the day timer as players see it, the rules, the board's look, the Storyteller's own look and
 * the sounds the room plays. The room sends it, and the
 * board's Script and the grim cover's Player view draw from it too, so they show whatever
 * phones show (Trevor, 2026-10-27: "Design it so that these additions move in
 * automatically"), with or without a room. With the game's `log`, it holds players' History.
 */
export function tableState(
	host: RoomHost,
	game: Game,
	characters: CharacterLookup,
	layout?: PublicSeatLayout,
	corner?: PublicCorner,
	log?: GameLog
): PublicGameState {
	const now = host.phase.forPlayers(game.gameId);
	const state = publicProjection(
		game,
		publicTravellerTest(game, characters),
		layout,
		corner,
		characters,
		gameSheetRules(game),
		// By day, and in Town, where a sun shows set (Trevor, 2026-10-27).
		now?.kind === 'day' || now?.kind === 'town'
			? liveDayTimer.forPlayers(gameSettings.of(game.gameId).timerShowTime)
			: undefined,
		now,
		host.table.lookOf(game.gameId).look,
		// Beside Setup, the Storyteller's choice for this game (Trevor, 2026-10-28).
		now?.kind === 'setup' ? gameSettings.of(game.gameId).setupForPlayers : undefined,
		// Played by the Public Town and phones, never by the board (Trevor, 2026-10-30).
		gameSound(now)
	);
	const block = log && now?.kind !== 'night' && publicBlock(historyOf(log, game, characters));
	if (block) state.block = block;
	// What the town saw only while the Storyteller shows it (Trevor, 2026-12-18: "some
	// storytellers don't want this shown").
	const { dayForPlayers, slow, narrated, standIn } = gameSettings.of(game.gameId);
	if (narrated) state.appRuns = true;
	if (slow) state.slow = slow;
	// At a table the players see that the Storyteller is there. Until the call says, it may be on.
	else if (standIn && !narrated && host.online !== false) state.standIn = true;
	if (log && dayForPlayers) state.history = historyOf(log, game, characters);
	// The Storyteller's own avatar and laurel, as each phone shares its own (Trevor, 2026-10-30).
	const storyteller = storytellerLook(host.code);
	return storyteller ? { ...state, storyteller } : state;
}
