/**
 * The characters a game offers to the builders (Trevor, 2026-12-18: the Script builder,
 * Character builder, Game designer and Character analyzer each "choose the game it is built
 * for"): the ones its file holds, read as a script's own characters, so they keep their game's
 * words and rules.
 */
import type { GameData } from './game-data.ts';
import { rulesetById } from './ruleset/index.ts';
import { libraryGame } from './ruleset/moved-games.ts';
import { MAIN_GAME } from './ruleset/main-game.ts';
import type { Ruleset } from './ruleset/types.ts';
import { loadScript } from './script.ts';
import type { Character, CharacterId } from './types.ts';

/** The game of a script, character or card that names none, or an unknown one. */
export const DEFAULT_GAME = MAIN_GAME.id;

/** The game with this id, or the main game when the app doesn't play it. */
export function builderRuleset(game: string | undefined): Ruleset {
	return (game && rulesetById(game)) || MAIN_GAME;
}

/**
 * The id of a game this device has, else `undefined` (a stored draft from another build, say).
 */
export function knownGame(raw: unknown): string | undefined {
	return typeof raw === 'string' ? rulesetById(raw)?.id : undefined;
}

/**
 * A game's own characters as its file writes them, by id, the first wins: what a builder puts on
 * a script so the character reads as the game's own (`own-characters.ts`).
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

/** The characters a game offers, in its file's order, read as a script of that game reads them. */
export function gameCharacters(game: string, data: GameData): Character[] {
	const entries = [...gameCharacterEntries(game).values()];
	if (!entries.length) return game === MAIN_GAME.id ? [...data.characters] : [];
	const { script } = loadScript([{ id: '_meta', name: '', ruleset: game }, ...entries], data);
	return script ? [...script.characters] : [];
}
