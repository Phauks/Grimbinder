/**
 * What this device played last, for Discover's suggestions (plan M206). Read from the games kept
 * here and used here: none of it is sent to the server.
 */
import { storytellerGames } from '#lib/features/game/storyteller-games.ts';
import { tablePlays } from '#lib/features/history/table-plays.ts';

export interface LastPlayed {
	/** The games played, the last one first, by the id the rules know each by. */
	games: string[];
	/** How many sat at the last one; undefined when none is kept. */
	players?: number;
}

export async function lastPlayed(): Promise<LastPlayed> {
	// Storage blocked: the page still suggests what it can.
	const saved = await storytellerGames().then(
		({ all }) => all.map((g) => ({ game: g.game, at: g.savedAt, players: g.seatCount })),
		() => []
	);
	const plays = [...saved, ...tablePlays()].toSorted((a, b) => b.at - a.at);
	return { games: [...new Set(plays.map((play) => play.game))], players: plays[0]?.players };
}
