/**
 * The characters a game offers to the builders (Trevor, 2026-12-18: the Script builder,
 * Character builder, Game designer and Character analyzer each "choose the game it is built
 * for"). Blood on the Clocktower's are TPI's characters; another game's are the ones its bundled
 * scripts write, or its file holds when it is the Library's, as a script's own characters, so
 * they keep their game's words and rules.
 */
import type { GameData } from './game-data.ts';
import { BOTC } from './ruleset/botc.ts';
import { rulesetById } from './ruleset/index.ts';
import { libraryGame } from './ruleset/moved-games.ts';
import { MAIN_GAME } from './ruleset/main-game.ts';
import type { Ruleset } from './ruleset/types.ts';
import { loadScript } from './script.ts';
import { bundledScriptsOf } from './script-collections.ts';
import type { Character, CharacterId } from './types.ts';

/** The game a builder makes things for when none is chosen, or the chosen one is unknown. */
export const DEFAULT_GAME = MAIN_GAME.id;

/** The game with this id, or the main game when the app doesn't play it. */
export function builderRuleset(game: string | undefined): Ruleset {
	return (game && rulesetById(game)) || MAIN_GAME;
}

/** The id of a game this device has, else `undefined` (a stored draft from another build, say). */
export function knownGame(raw: unknown): string | undefined {
	return typeof raw === 'string' ? rulesetById(raw)?.id : undefined;
}

/**
 * A game's own characters as its file or its bundled scripts write them, by id, the first wins:
 * what a builder puts on a script so the character reads as the game's own (`isBundledGameCharacter`).
 * None for Blood on the Clocktower, whose characters are TPI's.
 */
export function gameCharacterEntries(
	game: string
): ReadonlyMap<CharacterId, Readonly<Record<string, unknown>>> {
	const entries = new Map<CharacterId, Readonly<Record<string, unknown>>>();
	if (game === BOTC.id) return entries;
	const library = libraryGame(game);
	for (const json of library ? [library.characters] : bundledScriptsOf(game)) {
		for (const entry of json) {
			if (typeof entry !== 'object' || entry === null) continue;
			const id = (entry as { id?: unknown }).id;
			if (typeof id !== 'string' || id === '_meta' || entries.has(id as CharacterId)) continue;
			entries.set(id as CharacterId, entry as Record<string, unknown>);
		}
	}
	return entries;
}

/**
 * The characters a game offers, in its bundled scripts' order: TPI's for Blood on the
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
