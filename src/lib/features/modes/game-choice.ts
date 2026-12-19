/**
 * New game's Game drop-down (Trevor, 2026-12-17: picked "New Game drop-down first", placed as
 * the first row, above Host): the bundled games, then the secret word games, which have no
 * script, then the games made on this device in the Mode builder (Trevor, 2026-12-17: one
 * builder makes games and modes). A game's scripts are the collections whose scripts play it
 * (`collectionGame`); a game of one's own has none, so it plays a saved script.
 */
import { ALL_RULESETS, rulesetById } from '#lib/core/data/ruleset/index.ts';
import type { Ruleset } from '#lib/core/data/ruleset/types.ts';
import { collectionGame, SCRIPT_COLLECTIONS } from '#lib/core/data/index.ts';
import { gameFileRuleset } from '#lib/core/modes/index.ts';
import { ELECTION_GAMES } from '#lib/core/elections/rules.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { customGames } from './custom-games.svelte.ts';
import { favouriteGames } from './favourite-games.svelte.ts';
import { collectionChoices, type ScriptChoice } from './script-choices.svelte.ts';

/** The secret word games, each played on its own screen with no script. */
export const WORD_GAMES = [
	'imposter',
	'undercover',
	'spyfall',
	'insider',
	'werewords',
	'fake-artist'
] as const;
export type WordGame = (typeof WORD_GAMES)[number];
export const isWordGame = (game: string): game is WordGame =>
	(WORD_GAMES as readonly string[]).includes(game);

/**
 * One Night and Cheese Thief: hidden-card games of one night and one vote (Trevor, 2026-12-18).
 * New game only picks one; its own screen sets it up (Trevor: "The point on the new game screen
 * is to select what game to play, not the details yet").
 */
export const TABLE_GAMES = ['one-night', 'cheese-thief'] as const;
export type TableGame = (typeof TABLE_GAMES)[number];
export const isTableGame = (game: string): game is TableGame =>
	(TABLE_GAMES as readonly string[]).includes(game);
const TABLE_GAME_NAMES = {
	'one-night': 'one-night.oneNight',
	'cheese-thief': 'one-night.cheeseThief'
} as const satisfies Record<TableGame, string>;

/** The election games (Secret Hitler), each played on its own screen with no script. */
export const isElectionGame = (game: string): boolean => ELECTION_GAMES.some((g) => g.id === game);

/**
 * Games played in the live room on everyone's own phone, the hidden cards on the room server
 * (core/party). New game only picks one (Trevor, 2026-12-18); its own screen sets it up.
 */
export const PARTY_GAMES = ['two-rooms'] as const;
export type PartyGame = (typeof PARTY_GAMES)[number];
export const isPartyGame = (game: string): game is PartyGame =>
	(PARTY_GAMES as readonly string[]).includes(game);

/** A game with no script, game mode or special rules: a word, election, table or party game. */
export const isScriptless = (game: string): boolean =>
	isWordGame(game) || isElectionGame(game) || isTableGame(game) || isPartyGame(game);

/** A game of one's own is chosen as `own:<id>`, so its id never meets a bundled one's. */
const OWN = 'own:';

/** One game New game can start, with the categories it is listed under. */
interface ListedGame {
	value: string;
	label: string;
	categories: readonly string[];
}

/** Every game New game can start, each with its categories. */
function listedGames(): ListedGame[] {
	return [
		...ALL_RULESETS.map((r) => ({ value: r.id, label: r.name, categories: r.categories })),
		...WORD_GAMES.map((game) => ({
			value: game,
			label: t('modes.beta', { name: t(`word-games.${game}`) }),
			categories: [t('modes.game.wordGames')]
		})),
		...ELECTION_GAMES.map((game) => ({
			value: game.id,
			label: t('modes.beta', { name: game.name }),
			categories: [t('modes.game.electionGames')]
		})),
		...TABLE_GAMES.map((game) => ({
			value: game,
			label: t('modes.beta', { name: t(TABLE_GAME_NAMES[game]) }),
			categories: [t('modes.game.oneNightGames')]
		})),
		...PARTY_GAMES.map((game) => ({
			value: game,
			label: t('modes.beta', { name: t(`${game}.name`) }),
			categories: [t('modes.game.partyGames')]
		})),
		...customGames.list.map((g) => ({
			value: `${OWN}${g.id}`,
			label: t('modes.game.own', { name: g.name }),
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

/** The Game drop-down's games in a category from `categoryOptions`. */
export function gameOptions(category: string = ALL_GAMES): { value: string; label: string }[] {
	return listedGames()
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
 * word, election or table game has no version number, so it shows Latest.
 */
export function gameVersions(game: string): { value: string; label: string }[] {
	const version = (rulesetById(game) ?? ownGameOf(game))?.version;
	return version === undefined
		? [{ value: 'latest', label: t('modes.game.latest') }]
		: [{ value: String(version), label: t('modes.game.version', { version }) }];
}

/** The id of the game of one's own a Game drop-down value names; undefined for any other. */
export function ownGameIdOf(choice: string): string | undefined {
	return choice.startsWith(OWN) ? choice.slice(OWN.length) : undefined;
}

/** The game of one's own a Game drop-down value names, as the ruleset its scripts carry. */
export function ownGameOf(choice: string): Ruleset | undefined {
	if (!choice.startsWith(OWN)) return undefined;
	const id = choice.slice(OWN.length);
	const file = customGames.list.find((g) => g.id === id);
	return file ? gameFileRuleset(file) : undefined;
}

/** The game a script choice plays: its collection's, else Blood on the Clocktower. */
export function gameOfChoice(choice: ScriptChoice): string {
	const found = SCRIPT_COLLECTIONS.find(
		(c) =>
			'scripts' in c &&
			c.scripts.some((s) => choice === `collection:${'scriptId' in s ? s.scriptId : s.id}`)
	);
	return found ? collectionGame(found) : 'botc';
}

/** The first script a game offers, chosen when the game is picked. */
export function firstChoiceOf(game: string): ScriptChoice | undefined {
	if (game === 'botc') return 'tb';
	const collection = SCRIPT_COLLECTIONS.find((c) => collectionGame(c) === game);
	if (!collection || !('scripts' in collection)) return undefined;
	const values = new Set(collectionChoices().map((o) => o.value));
	return collection.scripts
		.map((s) => `collection:${'scriptId' in s ? s.scriptId : s.id}`)
		.find((v) => values.has(v));
}
