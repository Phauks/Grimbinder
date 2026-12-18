/**
 * New game's Game drop-down (Trevor, 2026-12-17: picked "New Game drop-down first", placed as
 * the first row, above Host): the bundled games, then the secret word games, which have no
 * script, then the games made on this device in the Mode builder (Trevor, 2026-12-17: one
 * builder makes games and modes). A game's scripts are the collections whose scripts play it
 * (`collectionGame`); a game of one's own has none, so it plays a saved script.
 */
import { ALL_RULESETS } from '#lib/core/data/ruleset/index.ts';
import type { Ruleset } from '#lib/core/data/ruleset/types.ts';
import { collectionGame, SCRIPT_COLLECTIONS } from '#lib/core/data/index.ts';
import { gameFileRuleset } from '#lib/core/modes/index.ts';
import { ELECTION_GAMES } from '#lib/core/elections/rules.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { customGames } from './custom-games.svelte.ts';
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

export function gameOptions(): { value: string; label: string }[] {
	return [
		...ALL_RULESETS.map((r) => ({ value: r.id, label: r.name })),
		...WORD_GAMES.map((game) => ({
			value: game,
			label: t('modes.beta', { name: t(`word-games.${game}`) })
		})),
		...ELECTION_GAMES.map((game) => ({
			value: game.id,
			label: t('modes.beta', { name: game.name })
		})),
		...TABLE_GAMES.map((game) => ({
			value: game,
			label: t('modes.beta', { name: t(TABLE_GAME_NAMES[game]) })
		})),
		...PARTY_GAMES.map((game) => ({
			value: game,
			label: t('modes.beta', { name: t(`${game}.name`) })
		})),
		...customGames.list.map((g) => ({
			value: `${OWN}${g.id}`,
			label: t('modes.game.own', { name: g.name })
		}))
	];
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
