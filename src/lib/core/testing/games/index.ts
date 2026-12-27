/**
 * Werewolf, Mafia and Bar the Doors, as the Workshop has them, for tests that need a game other
 * than the main one. The app brings none of them (Trevor, 2026-12-23), so no app code imports this.
 */
import { setLibraryGames, type LibraryGame } from '#lib/core/data/ruleset/moved-games.ts';
import { MAIN_GAME } from '#lib/core/data/ruleset/main-game.ts';
import type { Ruleset } from '#lib/core/data/ruleset/types.ts';
import { gameFileRuleset, gameScriptJson, gameScripts } from '#lib/core/modes/index.ts';
import type { GameFile } from '#lib/core/modes/index.ts';
import { readGameFile } from '#lib/core/modes/kept-files.ts';
import lastOrdersFile from '#lib/core/data/games/last-orders.game.json' with { type: 'json' };
import barTheDoorsFile from './bar-the-doors.game.json' with { type: 'json' };
import mafiaFile from './mafia.game.json' with { type: 'json' };
import werewolfFile from './werewolf.game.json' with { type: 'json' };

function read(raw: unknown): GameFile {
	const parsed = readGameFile(raw);
	if (!parsed.ok) throw new Error(parsed.issues.join('\n'));
	return parsed.game as GameFile;
}

export const WEREWOLF_FILE = read(werewolfFile);
export const MAFIA_FILE = read(mafiaFile);
export const BAR_THE_DOORS_FILE = read(barTheDoorsFile);
export const WEREWOLF: Ruleset = gameFileRuleset(WEREWOLF_FILE);
export const MAFIA: Ruleset = gameFileRuleset(MAFIA_FILE);
export const BAR_THE_DOORS: Ruleset = gameFileRuleset(BAR_THE_DOORS_FILE);

/** The game as a bundled game's own file is written: its header, then its parts. */
const asBundled = <G extends object>(file: GameFile, game: G) => ({
	id: file.id,
	name: file.name,
	version: file.version,
	about: file.about!,
	source: file.sources[0].url,
	categories: [...(file.categories ?? [])],
	...game
});
export const werewolfJson = asBundled(WEREWOLF_FILE, werewolfFile.game);
export const mafiaJson = asBundled(MAFIA_FILE, mafiaFile.game);

/** The game's first script (Classic Werewolf, Classic Mafia) in TPI's format, carrying the game. */
export const classicScript = (file: GameFile): unknown[] =>
	gameScriptJson(file, gameScripts(file)[0]);

const inLibrary = (file: GameFile, ruleset: Ruleset): LibraryGame => ({
	ruleset,
	characters: file.characters ?? [],
	scripts: gameScripts(file).map((s) => ({ id: s.id, json: gameScriptJson(file, s) }))
});
const LIBRARY = [
	inLibrary(WEREWOLF_FILE, WEREWOLF),
	inLibrary(MAFIA_FILE, MAFIA),
	inLibrary(BAR_THE_DOORS_FILE, BAR_THE_DOORS)
];

/**
 * Puts the three games in the Library, so the ids they had in the app play them; `withMain` adds
 * the main game, which joins them on a device once its file has loaded.
 */
export function addTestGames(withMain = false): void {
	const main = withMain ? [inLibrary(read(lastOrdersFile), MAIN_GAME)] : [];
	const games = [...main, ...LIBRARY];
	setLibraryGames(() => games);
}
