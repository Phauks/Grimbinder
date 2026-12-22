/**
 * The games this person starred (Trevor, 2026-12-18: "add a favorites category and a way to
 * delineate a game as a favorite"): New game's Category drop-down lists them as Favourites.
 * Kept as the Game drop-down's values; one that no longer names a game is skipped there.
 */
import { readStored, writeStored } from '#lib/ui/stored.ts';

export const FAVOURITE_GAMES_KEY = 'grim-games:favourite-games:v1';

/** Starred games as stored or synced. */
export function parseFavourites(raw: unknown): string[] {
	return Array.isArray(raw) ? raw.filter((id): id is string => typeof id === 'string') : [];
}

let list = $state.raw<string[]>(parseFavourites(readStored(FAVOURITE_GAMES_KEY)));

export const favouriteGames = {
	get list(): readonly string[] {
		return list;
	},
	has(game: string): boolean {
		return list.includes(game);
	},
	/** Stars or unstars a game. Storage blocked: it stays for this visit only. */
	set(game: string, on: boolean): void {
		this.show(on ? [...list.filter((g) => g !== game), game] : list.filter((g) => g !== game));
	},
	/** Stars exactly these games. */
	show(games: string[]): void {
		list = games;
		writeStored(FAVOURITE_GAMES_KEY, list);
	}
};
