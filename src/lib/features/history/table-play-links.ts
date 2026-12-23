/**
 * Where each game played without a board opens, and how one still going is ended from Last
 * game's ⋯ (Delete game), for `table-plays.ts`: each game's entry in `modes/table-games.ts`.
 * Home and Join game list these, so they import this only once they have one to show.
 */
import { tableGame } from '#lib/features/modes/table-games.ts';
import type { TablePlay } from './table-plays.ts';

/** The game's name and its own screen; none for a game this build no longer plays. */
export function tablePlayRow({ game }: TablePlay): { name: string; href: string } | undefined {
	const entry = tableGame(game);
	return entry && { name: entry.name, href: entry.screen() };
}

/** Ends the game on this device, as its own screen's New game would clear it. */
export async function endTablePlay(game: string): Promise<void> {
	await tableGame(game)?.clear?.();
}
