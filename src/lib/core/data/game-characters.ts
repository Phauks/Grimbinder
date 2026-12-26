/**
 * The characters a game offers to the builders (Trevor, 2026-12-18: the Script builder,
 * Character builder, Game designer and Character analyzer each "choose the game it is built
 * for"). Blood on the Clocktower's are TPI's characters; another game's are the ones its file in
 * the Library holds, as a script's own characters, so they keep their game's words and rules.
 */
import type { GameData } from './game-data.ts';
import { FIRST_GAME } from './games/first-game.ts';
import { BOTC } from './ruleset/botc.ts';
import { rulesetById } from './ruleset/index.ts';
import { libraryGame } from './ruleset/moved-games.ts';
import { MAIN_GAME } from './ruleset/main-game.ts';
import type { Ruleset } from './ruleset/types.ts';
import { loadScript } from './script.ts';
import type { Character, CharacterId } from './types.ts';

/**
 * The game of a script, character or card that names none, or an unknown one. A builder with
 * nothing on it yet starts on `FIRST_GAME` instead.
 */
export const DEFAULT_GAME = MAIN_GAME.id;

/** The game with this id, or the main game when the app doesn't play it. */
export function builderRuleset(game: string | undefined): Ruleset {
	return (game && rulesetById(game)) || MAIN_GAME;
}

/**
 * The id of a game this device has, else `undefined` (a stored draft from another build, say).
 * Every device has the game that comes with the app, though its file may still be loading.
 */
export function knownGame(raw: unknown): string | undefined {
	if (raw === FIRST_GAME.id) return FIRST_GAME.id;
	return typeof raw === 'string' ? rulesetById(raw)?.id : undefined;
}

/**
 * A Library game's own characters as its file writes them, by id, the first wins: what a builder
 * puts on a script so the character reads as the game's own (`own-characters.ts`). None for Blood
 * on the Clocktower, whose characters are TPI's.
 */
export function gameCharacterEntries(
	game: string
): ReadonlyMap<CharacterId, Readonly<Record<string, unknown>>> {
	const entries = new Map<CharacterId, Readonly<Record<string, unknown>>>();
	for (const entry of libraryGame(game)?.characters ?? []) {
		const { id } = entry;
		if (typeof id === 'string' && !entries.has(id as CharacterId))
			entries.set(id as CharacterId, entry);
	}
	return entries;
}

/**
 * The characters a game offers, in its file's order: TPI's for Blood on the
 * Clocktower (`data.characters`), else its own characters, read as a script of that game reads
 * them.
 */
export function gameCharacters(game: string, data: GameData): Character[] {
	if (game === BOTC.id) return [...data.characters];
	const entries = [...gameCharacterEntries(game).values()];
	if (!entries.length) return [];
	const { script } = loadScript([{ id: '_meta', name: '', ruleset: game }, ...entries], data);
	return script ? [...script.characters] : [];
}
