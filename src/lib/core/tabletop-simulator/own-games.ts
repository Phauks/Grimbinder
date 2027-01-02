/**
 * The games in Tabletop Simulator's own folder (Trevor, 2027-01-01, picked "Both A and B now").
 * Steam puts each game a person subscribes to in `Mods/Workshop` as `<number>.json`, its picture
 * beside it as `<number>.png`, and Tabletop Simulator lists their names in one file there.
 */
import { objects, text } from './save-json.ts';

/** The folders from Tabletop Simulator's own down to its games. */
export const GAMES_PATH = ['Mods', 'Workshop'] as const;
/** The file that names them. */
export const GAME_LIST_FILE = 'WorkshopFileInfos.json';

/** How much of a game's file is read for its name, which is its first field but one. */
export const NAME_BYTES = 4096;

/** The number in a game's file name; its picture has the same one. */
export const gameNumber = (fileName: string): string | undefined =>
	/^(\d+)\.json$/i.exec(fileName)?.[1];

/** Each game's name by its number, from `GAME_LIST_FILE`. */
export function readGameNames(json: unknown): Map<string, string> {
	const names = new Map<string, string>();
	for (const { Directory, Name } of objects(json)) {
		if (typeof Directory !== 'string') continue;
		const number = gameNumber(Directory.split(/[\\/]/).at(-1) ?? '');
		const name = text(Name);
		if (number && name) names.set(number, name);
	}
	return names;
}

/** The name in the first part of a game's file, for one the list leaves out. */
export function nameInFile(start: string): string | undefined {
	const written = /"SaveName"\s*:\s*("(?:[^"\\]|\\.)*")/.exec(start)?.[1];
	if (!written) return undefined;
	try {
		return text(JSON.parse(written)) || undefined;
	} catch {
		return undefined;
	}
}

/** The newest first, as the folder's owner last had them; then by name. */
export const byNewest = <G extends { name: string; updated: number }>(games: readonly G[]): G[] =>
	[...games].sort((a, b) => b.updated - a.updated || a.name.localeCompare(b.name));
