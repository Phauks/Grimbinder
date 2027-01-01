/**
 * The games this device is storytelling, as Join game's As Storyteller lists them, and the
 * line under each one's name. Join game, the leave dialog and the menu's last game share
 * them, so all three say the same.
 */
import type { SavedGameSummary, UnreadableGame } from '#lib/core/engine/persistence.ts';
import type { GameId } from '#lib/core/model/index.ts';
import { gamePhase } from '#lib/core/rules/game-phase.ts';
import { isSideGame } from '#lib/features/game/side-games.ts';
import { gameStore } from '#lib/features/game/game-store.ts';
import {
	endedGames,
	gameStarts,
	nightUnderway,
	nightViews,
	type EndedGame
} from '#lib/features/board/game-progress.ts';
import { phaseText } from '#lib/features/reference/phase-text.ts';

export interface StorytellerGames {
	/** Every saved game, ended ones too, without those the app made for its pages (isSideGame). */
	all: SavedGameSummary[];
	unreadable: UnreadableGame[];
	ended: Record<string, EndedGame>;
}

export async function storytellerGames(): Promise<StorytellerGames> {
	const { games, unreadable } = await gameStore().list();
	return { all: games.filter((g) => !isSideGame(g.gameId)), unreadable, ended: endedGames.read() };
}

/** Where a game is up to: the board's phase (gamePhase), so the list and the board agree. */
export function gameStageText(
	gameId: GameId,
	days: number,
	ended: boolean,
	dayFirst = false
): string {
	const phase = gamePhase(days, {
		begun: gameStarts.read(gameId) !== undefined,
		nightUnderway: nightUnderway(nightViews.read(gameId), days, ended),
		dayFirst
	});
	return phase.kind === 'setup' ? 'Setting up' : phaseText(phase);
}

/** "Day 2 · 8 seats": a game's stage and seats, as its row says them. */
export function storytellerGameLine(
	gameId: GameId,
	days: number,
	seats: number,
	dayFirst = false
): string {
	return `${gameStageText(gameId, days, false, dayFirst)} · ${seats} seats`;
}
