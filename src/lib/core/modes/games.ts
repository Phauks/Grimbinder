/**
 * The games a mode or special rule is written for, each at a version (Trevor, 2026-12-17:
 * "modes will need to be verified against a version number of the game, in case there are
 * updates"). A file names every game it changes in `games`, with the version of that game's
 * ruleset (`data/ruleset/`) it was written and checked against. New game offers a file only for
 * a game it names; one written for another version of that game is still offered, marked, since
 * the Storyteller decides (warn, never lock).
 */
import { rulesetById } from '#lib/core/data/ruleset/index.ts';
import { MAIN_GAME } from '#lib/core/data/ruleset/main-game.ts';
import { currentGameId, movedGame } from '#lib/core/data/ruleset/moved-games.ts';
import { partsOfGame } from '#lib/core/data/ruleset/read.ts';
import type { GameParts, Ruleset } from '#lib/core/data/ruleset/types.ts';
import type { GameHeader } from '#lib/core/data/ruleset/read.ts';
import { readCards } from '#lib/core/data/info-token-cards.ts';
import type { PlacedCharacter } from '#lib/core/rules/night/night-order.ts';
import { gameNightSheet } from '#lib/core/rules/night/game-sheet.ts';
import { isObject, Issues } from '#lib/core/data/validate.ts';
import type { CharacterId } from '#lib/core/data/types.ts';
import type { AnyGameFile, GameFile, TableFile } from './types.ts';

/** One game a file is written for: a ruleset's id and the version it was checked against. */
export interface GameVersion {
	id: string;
	version: number;
}

/** A ruleset as a file names it today: its id and current version. */
export const currentGame = (ruleset: Ruleset): GameVersion => ({
	id: ruleset.id,
	version: ruleset.version
});

/**
 * How a file fits a game: written for a version whose files still play right (`fits`, from the
 * game's `fitsFrom` on), for an older one or a newer one, or not for this game at all.
 */
export type GameFit = 'fits' | 'older' | 'newer' | 'other-game';

export function gameFit(file: { games: readonly GameVersion[] }, ruleset: Ruleset): GameFit {
	const named = file.games.find((g) => currentGameId(g.id) === ruleset.id);
	if (!named) return 'other-game';
	if (named.version > ruleset.version) return 'newer';
	return named.version < (ruleset.fitsFrom ?? ruleset.version) ? 'older' : 'fits';
}

/**
 * What a reader knows of a game a file names: its name, and its parts where it has them, or
 * undefined for a game no file may name.
 */
export type GameNames = (id: string) => { name: string; parts?: Partial<GameParts> } | undefined;

const GAME_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * The games any file may name: the app's, the Library's, and any other by a well-formed id, as
 * games are Workshop items (Trevor, 2026-12-23) and a device needn't have the one a file is for.
 */
export const appGames: GameNames = (id) => {
	const ruleset = rulesetById(id);
	if (ruleset) return { name: ruleset.name, parts: partsOfGame(ruleset) };
	return movedGame(id) ?? (GAME_ID.test(id) ? { name: id } : undefined);
};

/**
 * The character ids to check a mode or rule against: the main game's (`known`), or none for a file
 * of another game, whose characters this device may not have.
 */
export function knownFor(
	file: unknown,
	known: ReadonlySet<CharacterId> | undefined
): ReadonlySet<CharacterId> | undefined {
	const games = isObject(file) && Array.isArray(file.games) ? file.games : [];
	return games.every((game) => !isObject(game) || game.id === MAIN_GAME.id) ? known : undefined;
}

/** Reads a file's `games`, adding each problem under its path. */
export function checkGames(
	value: unknown,
	add: (path: string, message: string) => void,
	named: GameNames = appGames
): void {
	if (!Array.isArray(value) || value.length === 0) {
		add('games', 'must name at least one game, each { "id": …, "version": … }');
		return;
	}
	const seen = new Set<string>();
	value.forEach((game, i) => {
		const at = `games[${i}]`;
		if (!isObject(game)) return add(at, 'must be { "id": …, "version": … }');
		if (typeof game.id !== 'string' || !named(game.id))
			add(`${at}.id`, 'must be a game’s id: lower-case letters, digits and dashes');
		else if (seen.has(game.id)) add(`${at}.id`, `names ${game.id} twice`);
		else seen.add(game.id);
		if (typeof game.version !== 'number' || !Number.isInteger(game.version) || game.version < 1)
			add(`${at}.version`, 'must be a whole number from 1');
	});
}

/**
 * A game of one's own (`GameFile`, made in the Mode builder) as the ruleset a script carries
 * (`_meta.game`) and play reads: its header, every part, its info token cards, its fonts and its characters' night order. Where its rules come from is its
 * first source, or nothing when no page describes it.
 */
export function gameFileRuleset(file: GameFile): Ruleset {
	const cards = readCards(file.infoTokens, 'infoTokens', new Issues());
	const nightSheet = gameNightSheet((file.characters ?? []) as unknown as PlacedCharacter[]);
	return {
		...headerOf(file),
		...(cards.length ? { infoTokens: cards } : {}),
		...(file.fonts ? { fonts: file.fonts } : {}),
		...(nightSheet ? { nightSheet } : {}),
		...file.game
	};
}

/** A game of one's own that the app runs itself, as its rules play and a room reads it. */
export function tableFileRules<F extends TableFile>(file: F): GameHeader & F['game'] {
	return { ...headerOf(file), ...file.game };
}

const headerOf = (file: AnyGameFile) => ({
	id: file.id,
	name: file.name,
	version: file.version,
	...(file.fitsFrom === undefined ? {} : { fitsFrom: file.fitsFrom }),
	source: file.sources[0]?.url ?? '',
	categories: file.categories ?? []
});
