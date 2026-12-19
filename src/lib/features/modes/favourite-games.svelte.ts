/**
 * The games starred on this device (Trevor, 2026-12-18: "add a favorites category and a way to
 * delineate a game as a favorite"): New game's Category drop-down lists them as Favourites.
 * Kept as the Game drop-down's values; one that no longer names a game is skipped there.
 */
import { readStored, writeStored } from '#lib/ui/stored.ts';

const KEY = 'grim-games:favourite-games:v1';

function read(): string[] {
	const raw = readStored(KEY);
	return Array.isArray(raw) ? raw.filter((id): id is string => typeof id === 'string') : [];
}

let list = $state.raw<string[]>(read());

export const favouriteGames = {
	get list(): readonly string[] {
		return list;
	},
	has(game: string): boolean {
		return list.includes(game);
	},
	/** Stars or unstars a game. Storage blocked: it stays for this visit only. */
	set(game: string, on: boolean): void {
		list = on ? [...list.filter((g) => g !== game), game] : list.filter((g) => g !== game);
		writeStored(KEY, list);
	}
};
