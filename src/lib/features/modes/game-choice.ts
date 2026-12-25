/**
 * New game's Game drop-down (Trevor, 2026-12-17: picked "New Game drop-down first", placed as
 * the first row, above Host): the bundled games, then the games played on their own screen with
 * no script (`table-games.ts`), then the games made on this device in the Game designer (Trevor,
 * 2026-12-17: one builder makes games and modes). A game's scripts are the collections whose scripts play it
 * (`collectionGame`); a game of one's own has those in its file, and plays a saved script too.
 */
import { ALL_RULESETS, rulesetById } from '#lib/core/data/ruleset/index.ts';
import { playerRange } from '#lib/core/data/ruleset/ports.ts';
import { BOTC } from '#lib/core/data/ruleset/botc.ts';
import { MAIN_GAME } from '#lib/core/data/ruleset/main-game.ts';
import type { Ruleset } from '#lib/core/data/ruleset/types.ts';
import {
	collectionGame,
	OFFICIAL_EDITIONS,
	SCRIPT_COLLECTIONS,
	type LoadedScript
} from '#lib/core/data/index.ts';
import { gameFileRuleset } from '#lib/core/modes/index.ts';
import { NEW_GAME_MAX_PLAYERS } from '#lib/features/setup/selection.svelte.ts';
import { itemOfGame } from '#lib/features/workshop/game-item.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { customGames, OWN_GAME } from './custom-games.svelte.ts';
import { favouriteGames } from './favourite-games.svelte.ts';
import { gameHostBy } from './game-host.ts';
import {
	collectionChoices,
	ownGameFile,
	ownGameScripts,
	type ScriptChoice
} from './script-choices.svelte.ts';
import { FAMILY_CATEGORY, TABLE_GAMES, tableGame, type PlayerRange } from './table-games.ts';

/** A game with no script, game mode or special rules: one played on its own screen. */
export const isScriptless = (game: string): boolean => tableGame(game) !== undefined;

/** One game New game can start, with the categories it is listed under. */
interface ListedGame {
	value: string;
	label: string;
	categories: readonly string[];
}

/** Whether the game is on the Workshop, as far as this device knows. */
const fromWorkshop = (id: string): boolean => itemOfGame(id) !== undefined;

/** Every game New game can start, each with its categories. */
function listedGames(): ListedGame[] {
	return [
		...ALL_RULESETS.map((r) => ({ value: r.id, label: r.name, categories: r.categories })),
		...TABLE_GAMES.map((game) => ({
			value: game.id,
			label: t('modes.beta', { name: game.name }),
			categories: [t(FAMILY_CATEGORY[game.family])]
		})),
		...customGames.all.map((g) => ({
			value: ownGameValue(g.id),
			// One from the Workshop is a game like the app's own; one made here says so.
			label: fromWorkshop(g.id) ? g.name : t('modes.game.own', { name: g.name }),
			categories: g.categories ?? []
		}))
	];
}

/** The Category drop-down's value that lists every game. */
export const ALL_GAMES = '';

/** The Category drop-down's value for games listed under no category. */
const OTHER = 'other:';

/** The Category drop-down's value for the games starred on this device. */
export const FAVOURITES = 'favourites:';

const key = (category: string) => category.trim().toLowerCase();

/**
 * New game's Category drop-down (Trevor, 2026-12-17: "allow games to be categorized, word games,
 * execution games, etc."; 2026-12-18: a drop-down for the category "and then that loads the list
 * of games"). A game is listed under each of its categories, written in its author's own words;
 * categories that differ only in case are one, named as first written. All games comes first,
 * then Favourites once a game is starred (Trevor, 2026-12-18), and Other games, for games with
 * none, last.
 */
export function categoryOptions(): { value: string; label: string }[] {
	const named = new Map<string, string>();
	let other = false;
	for (const game of listedGames()) {
		if (!game.categories.length) other = true;
		for (const category of game.categories)
			if (!named.has(key(category))) named.set(key(category), category.trim());
	}
	const starred = gameOptions(FAVOURITES).length > 0;
	return [
		{ value: ALL_GAMES, label: t('modes.game.allGames') },
		...(starred ? [{ value: FAVOURITES, label: t('modes.game.favourites') }] : []),
		...[...named].map(([value, label]) => ({ value, label })),
		...(other ? [{ value: OTHER, label: t('modes.game.otherGames') }] : [])
	];
}

/** The Game list's games in a category from `categoryOptions`, whose name or category has `search`. */
export function gameOptions(
	category: string = ALL_GAMES,
	search = ''
): { value: string; label: string }[] {
	return listedGames()
		.filter((game) =>
			[game.label, ...game.categories].some((words) => key(words).includes(key(search)))
		)
		.filter((game) =>
			category === ALL_GAMES
				? true
				: category === FAVOURITES
					? favouriteGames.has(game.value)
					: category === OTHER
						? !game.categories.length
						: game.categories.some((c) => key(c) === category)
		)
		.map(({ value, label }) => ({ value, label }));
}

/** Whether the app can run the game itself, so nobody at the table has to (Trevor, 2026-12-22). */
export function needsNoStoryteller(game: string): boolean {
	return gameHostBy(ownGameOf(game) ?? game) !== 'person';
}

/** How many players a game can start with, for its line in New game's list. */
export function playersOfGame(game: string): PlayerRange | undefined {
	const table = tableGame(game);
	if (table) return table.players;
	const ruleset = ownGameOf(game) ?? rulesetById(game);
	return ruleset && playerRange(ruleset, NEW_GAME_MAX_PLAYERS);
}

/**
 * Whether `people` in the Room are too few to play a game: one of them is its Storyteller,
 * unless the app can run it. Never while they may only be the first to arrive.
 */
export function tooFewFor(game: string, people: number): boolean {
	const players = playersOfGame(game);
	if (!players || people < GATHERED) return false;
	return people - (needsNoStoryteller(game) ? 0 : 1) < players.min;
}
/** From this many people on, a Room is a group choosing what to play. */
const GATHERED = 3;

/** The category New game shows for a game: Favourites when starred, its first, else Other games. */
export function categoryOfGame(game: string): string {
	if (favouriteGames.has(game)) return FAVOURITES;
	const found = listedGames().find((g) => g.value === game);
	if (!found) return ALL_GAMES;
	return found.categories.length ? key(found.categories[0]) : OTHER;
}

/**
 * The versions of a game this device holds, for New game's Version drop-down (Trevor,
 * 2026-12-18), newest first. A bundled game or one's own has the one version it carries; a
 * game played on its own screen has no version number, so it shows Latest.
 */
export function gameVersions(game: string): { value: string; label: string }[] {
	const own = ownGameIdOf(game);
	const version = (rulesetById(game) ?? customGames.all.find((g) => g.id === own))?.version;
	return version === undefined
		? [{ value: 'latest', label: t('modes.game.latest') }]
		: [{ value: String(version), label: t('modes.game.version', { version }) }];
}

/** The Game drop-down value of a game of one's own. */
export const ownGameValue = (id: string): string => `${OWN_GAME}${id}`;

/** The id of the game of one's own a Game drop-down value names; undefined for any other. */
export function ownGameIdOf(choice: string): string | undefined {
	return choice.startsWith(OWN_GAME) ? choice.slice(OWN_GAME.length) : undefined;
}

/** The game of one's own a Game drop-down value names, as the ruleset its scripts carry. */
export function ownGameOf(choice: string): Ruleset | undefined {
	const file = ownGameFile(choice);
	return file ? gameFileRuleset(file) : undefined;
}

/** A script as a game of one's own plays it, carrying the game whole; as it is with none. */
export const playedAs = (loaded: LoadedScript, own: Ruleset | undefined): LoadedScript =>
	own ? { ...loaded, meta: { ...loaded.meta, game: own, ruleset: own.id } } : loaded;

/** The game a script choice plays: its own game's or collection's, else the app's main game. */
export function gameOfChoice(choice: ScriptChoice): string {
	const own = ownGameFile(choice);
	if (own) return ownGameValue(own.id);
	const found = SCRIPT_COLLECTIONS.find(
		(c) =>
			'scripts' in c &&
			c.scripts.some((s) => choice === `collection:${'scriptId' in s ? s.scriptId : s.id}`)
	);
	return found ? collectionGame(found) : MAIN_GAME.id;
}

/** The first script a game offers, chosen when the game is picked. */
export function firstChoiceOf(game: string): ScriptChoice | undefined {
	if (game === BOTC.id) return OFFICIAL_EDITIONS[0].id;
	const own = ownGameFile(game);
	if (own) return ownGameScripts(own)[0]?.value;
	const collection = SCRIPT_COLLECTIONS.find((c) => collectionGame(c) === game);
	if (!collection || !('scripts' in collection)) return undefined;
	const values = new Set(collectionChoices().map((o) => o.value));
	return collection.scripts
		.map((s) => `collection:${'scriptId' in s ? s.scriptId : s.id}`)
		.find((v) => values.has(v));
}

/** The script a new choice starts on: the main game's first. */
export function mainScript(): ScriptChoice {
	return firstChoiceOf(MAIN_GAME.id) ?? OFFICIAL_EDITIONS[0].id;
}
