/**
 * The games played on their own screen, with no board or script (History's table games): the
 * secret word games, the election games, One Night and Cheese Thief, and Two Rooms. One entry
 * each says everything the rest of the app asks of such a game: its name, which family New game
 * lists it under, its teams as History counts them, its own screen, and how a game of it left in
 * play is cleared. A new game of this kind is an entry here and nowhere else (code-health review
 * C2, 2026-12-19: the same games were listed by name in six files).
 *
 * All are data (core/elections, core/one-night, core/word-games, core/two-rooms), so their names
 * and teams come from their files; only their screens are named here.
 */
import { teamTone, type TeamTone } from '#lib/core/data/character-type.ts';
import { resolve } from '$app/paths';
import { electionRules, type ElectionRules } from '#lib/core/elections/rules.ts';
import { NIGHT_GAMES, nightRules, type NightRules } from '#lib/core/one-night/rules.ts';
import { ASK_GAMES, askRules, type AskRules } from '#lib/core/word-games/ask-rules.ts';
import { BLUFF_GAMES, bluffRules, type BluffRules } from '#lib/core/word-games/bluff-rules.ts';
import { QUICK_GAMES, quickRules, type QuickRules } from '#lib/core/word-games/quick-rules.ts';
import { PLACE_GAMES, placeRules, type PlaceRules } from '#lib/core/word-games/place-rules.ts';
import { ROOMS_GAMES, roomsRules, type RoomsRules } from '#lib/core/two-rooms/rules.ts';
import { WORD_GAMES, wordRules, type WordRules } from '#lib/core/word-games/rules.ts';
import { tableKindOf, type TableKindId } from '#lib/core/data/ruleset/table-kinds.ts';
import {
	isAskFile,
	isBluffFile,
	isElectionFile,
	isNightFile,
	isPlaceFile,
	isQuickFile,
	isRoomsFile,
	isWordFile,
	tableFileRules,
	type TableFile
} from '#lib/core/modes/index.ts';
import type { PlainMessageKey } from '#lib/i18n/catalog.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { customGames, OWN_GAME } from './custom-games.svelte.ts';

/** Which kind of game it is, and so which category New game lists it under. */
export type TableFamily = 'word' | 'election' | 'one-night' | 'party';

/** Each family's category in New game's Category drop-down. */
export const FAMILY_CATEGORY: Readonly<Record<TableFamily, PlainMessageKey>> = {
	word: 'modes.game.wordGames',
	election: 'modes.game.electionGames',
	'one-night': 'modes.game.oneNightGames',
	party: 'modes.game.partyGames'
};

/** How many people a game can start with. */
export interface PlayerRange {
	readonly min: number;
	readonly max: number;
}

/** A team in its game's words, in its colour when it has one. */
export interface TableTeam {
	id: string;
	name: string;
	side?: TeamTone;
}

export interface TableGame {
	id: string;
	family: TableFamily;
	/** Its name, in the app's language. */
	readonly name: string;
	/** How many can play it. */
	readonly players: PlayerRange;
	/** Its teams as History counts them; none for a game History doesn't keep. */
	readonly teams: readonly TableTeam[];
	/** It counts rounds (clue rounds, elections), so History gives their average. */
	rounds?: boolean;
	/** Players can be out by its end (voted out, killed), so History counts deaths. */
	deaths?: boolean;
	/** A round can end with no one winning (Insider's word not found). */
	nobody?: boolean;
	/** Its own screen. */
	screen(): string;
	/**
	 * Leaves behind any game of it in play on this device, as New game's Create and Last game's
	 * Delete game do. Its store loads only when this runs, so listing the games loads none.
	 */
	clear?(): Promise<void>;
	/**
	 * Sets it to be played on each player's own device, as a game chosen in the Room with people
	 * in it is; none for a game with one way to play.
	 */
	onOwnDevices?(): Promise<void>;
	/** The names it last started with, for New game's Keep seats; loads its store, as `clear`. */
	seats?(): Promise<KeptSeats>;
}

/** The players a game's setup offers again on this device. */
export interface KeptSeats {
	lastPlayers(): readonly string[];
	/** Its next setup starts with no players, the rest of it as it was. */
	forgetPlayers(): void;
}

/** The rules of an election game this device can start: a bundled one, or one in its Library. */
export const electionGame = (id: string): ElectionRules | undefined =>
	electionRules(id) ?? ownRules(id, isElectionFile);

/** The rules of a one night game this device can start: a bundled one, or one in its Library. */
export const nightGame = (id: string): NightRules | undefined =>
	NIGHT_GAMES.find((game) => game.id === id) ?? ownRules(id, isNightFile);

/** The rules of a secret word game this device can start: a bundled one, or one in its Library. */
export const wordGame = (id: string): WordRules | undefined =>
	WORD_GAMES.find((game) => game.id === id) ?? ownRules(id, isWordFile);

/** The rules of a game of questions this device can start: a bundled one, or one in its Library. */
export const askGame = (id: string): AskRules | undefined =>
	ASK_GAMES.find((game) => game.id === id) ?? ownRules(id, isAskFile);

/** The rules of a game of places this device can start: a bundled one, or one in its Library. */
export const placeGame = (id: string): PlaceRules | undefined =>
	PLACE_GAMES.find((game) => game.id === id) ?? ownRules(id, isPlaceFile);

/** The rules of a game of made-up answers this device can start: a bundled one, or its Library's. */
export const bluffGame = (id: string): BluffRules | undefined =>
	BLUFF_GAMES.find((game) => game.id === id) ?? ownRules(id, isBluffFile);

/** The rules of a quick guessing game this device can start: a bundled one, or its Library's. */
export const quickGame = (id: string): QuickRules | undefined =>
	QUICK_GAMES.find((game) => game.id === id) ?? ownRules(id, isQuickFile);

/** The rules of a game of two rooms this device can start: a bundled one, or its Library's. */
export const roomsGame = (id: string): RoomsRules | undefined =>
	ROOMS_GAMES.find((game) => game.id === id) ?? ownRules(id, isRoomsFile);

/** A role's name in a game played without a board ("Kingpin"); none for a role it doesn't have. */
export const tableRoleName = (game: string, role: string): string | undefined =>
	(
		electionGame(game) ??
		nightGame(game) ??
		wordGame(game) ??
		askGame(game) ??
		placeGame(game)
	)?.types.find((type) => type.id === role)?.one;

const ownTable = (id: string) => customGames.tables.find((game) => game.id === id);

/** The rules of a game in the Library, when it is of this kind. */
function ownRules<F extends TableFile>(id: string, is: (file: TableFile) => file is F) {
	const own = ownTable(id);
	return own && is(own) ? tableFileRules(own) : undefined;
}

/** A game's teams as its file names and colours them. */
const teamsOf = (rules: Pick<ElectionRules, 'alignments'>): TableTeam[] =>
	rules.alignments.map(({ id, name }) => ({ id, name, side: teamTone(id, rules) }));

/** An election game's entry, its name and teams read from its file. */
function election(id: string, screen: () => string): TableGame {
	const rules = () => electionGame(id);
	const store = async () =>
		(await import('#lib/features/elections/shared-election.svelte.ts')).sharedElection(id);
	return {
		id,
		family: 'election',
		get name() {
			return rules()?.name ?? id;
		},
		get players() {
			return rules()?.setup ?? { min: 0, max: 0 };
		},
		get teams() {
			const game = rules();
			return game ? teamsOf(game) : [];
		},
		rounds: true,
		deaths: true,
		screen,
		clear: async () => (await store()).clear(),
		seats: store,
		onOwnDevices: async () =>
			(await import('#lib/features/elections/play-on.svelte.ts')).playOn.set('own')
	};
}

/** Sets a game to each player's own device (one-night/played-on.svelte.ts). */
const ownDevices = (game: string) => async () =>
	(await import('#lib/features/one-night/played-on.svelte.ts')).playedOn.set(game, 'devices');

/** A one night game's entry, its name and teams read from its file. */
function oneNight(rules: NightRules, screen: () => string): TableGame {
	const { id, name } = rules;
	const cards = !!rules.night.cards;
	const store = async () => {
		const stores = await import('#lib/features/one-night/night-games.svelte.ts');
		return cards ? stores.cardNight(id) : stores.diceNight(id);
	};
	return {
		id,
		family: 'one-night',
		name,
		players: rules.setup,
		teams: teamsOf(rules),
		// With cards, no one can win, and anyone can be voted out; dice always leave a winner.
		deaths: cards,
		nobody: cards,
		screen,
		clear: async () => (await store()).set(undefined),
		seats: store,
		onOwnDevices: ownDevices(id)
	};
}

/** A secret word game's entry, its name and teams read from its file. */
function secretWord(rules: WordRules, screen: () => string): TableGame {
	const { id, name } = rules;
	// Where votes go on until a side has won, players go out and the clue rounds count.
	const goesOn = rules.vote.until === 'won';
	const store = async () =>
		(await import('#lib/features/word-games/clue-games.svelte.ts')).clueGame(id);
	return {
		id,
		family: 'word',
		name,
		players: rules.setup,
		teams: teamsOf(rules),
		rounds: goesOn,
		deaths: goesOn,
		screen,
		clear: async () => (await store()).set(undefined),
		seats: store,
		onOwnDevices: ownDevices(id)
	};
}

/** The entry of a secret word game of questions, its name and teams read from its file. */
function questions(rules: AskRules, screen: () => string): TableGame {
	const { id, name } = rules;
	const store = async () =>
		(await import('#lib/features/word-games/ask-games.svelte.ts')).askGameStore(id);
	return {
		id,
		family: 'word',
		name,
		players: rules.setup,
		teams: teamsOf(rules),
		// Where no one is looked for once the word is missed, everyone loses.
		nobody: !rules.ending.missed,
		screen,
		clear: async () => (await store()).set(undefined),
		seats: store,
		onOwnDevices: ownDevices(id)
	};
}

/** The entry of a secret word game of places, its name and teams read from its file. */
function places(rules: PlaceRules, screen: () => string): TableGame {
	const { id, name } = rules;
	const store = async () =>
		(await import('#lib/features/word-games/place-games.svelte.ts')).placeGameStore(id);
	return {
		id,
		family: 'word',
		name,
		players: rules.setup,
		teams: teamsOf(rules),
		screen,
		clear: async () => (await store()).set(undefined),
		seats: store,
		onOwnDevices: ownDevices(id)
	};
}

/** Where everyone plays for themselves: one team, and no side to win. */
const forThemselves = (): TableTeam[] => [{ id: 'players', name: t('history.team.players') }];

/** The entry of a game everyone plays for themselves, whose points say who won. */
const forPoints = (
	{ id, name, setup }: Pick<BluffRules, 'id' | 'name' | 'setup'>,
	store: () => Promise<KeptSeats & { set(game: undefined): void }>,
	screen: () => string
): TableGame => ({
	id,
	family: 'word',
	name,
	players: setup,
	get teams() {
		return forThemselves();
	},
	screen,
	clear: async () => (await store()).set(undefined),
	seats: store,
	onOwnDevices: ownDevices(id)
});

/** The entry of a game of made-up answers, its name read from its file. */
const madeUp = (rules: BluffRules, screen: () => string): TableGame =>
	forPoints(
		rules,
		async () =>
			(await import('#lib/features/word-games/bluff-games.svelte.ts')).bluffGameStore(rules.id),
		screen
	);

/** The entry of a quick guessing game, its name read from its file. */
const quick = (rules: QuickRules, screen: () => string): TableGame =>
	forPoints(
		rules,
		async () =>
			(await import('#lib/features/word-games/quick-games.svelte.ts')).quickGameStore(rules.id),
		screen
	);

/**
 * The entry of a game of two rooms, its name read from its file. It keeps no game on this device
 * (the room server holds it), so there is none to clear, and History keeps none.
 */
const twoRooms = ({ id, name, setup }: RoomsRules, screen: () => string): TableGame => ({
	id,
	family: 'party',
	name,
	players: setup,
	teams: [],
	screen
});

/** Every game played on its own screen, in New game's order within each family. */
export const TABLE_GAMES: readonly TableGame[] = [
	secretWord(wordRules('imposter'), () => resolve('/imposter')),
	secretWord(wordRules('crossed-wires'), () => resolve('/crossed-wires')),
	places(placeRules('spyfall'), () => resolve('/spyfall')),
	questions(askRules('insider'), () => resolve('/insider')),
	questions(askRules('werewords'), () => resolve('/werewords')),
	secretWord(wordRules('fake-artist'), () => resolve('/fake-artist')),
	quick(quickRules('heads-up'), () => resolve('/heads-up')),
	madeUp(bluffRules('fools-gold'), () => resolve('/fools-gold')),
	election('crooked-council', () => resolve('/crooked-council')),
	election('dry-county', () => resolve('/dry-county')),
	oneNight(nightRules('one-night'), () => resolve('/one-night')),
	oneNight(nightRules('cheese-thief'), () => resolve('/cheese-thief')),
	twoRooms(roomsRules('two-rooms'), () => resolve('/two-rooms'))
];

const BY_ID = new Map(TABLE_GAMES.map((game) => [game.id, game]));

/** Where a game the app doesn't bring, but runs itself, is played, by its kind. */
const OWN_PAGES: Readonly<Record<TableKindId, (id: string) => string>> = {
	election: (game) => resolve('/elections/[game]', { game }),
	'one-night': (game) => resolve('/one-night/[game]', { game }),
	word: (game) => resolve('/word-games/[game]', { game }),
	ask: (game) => resolve('/question-games/[game]', { game }),
	place: (game) => resolve('/place-games/[game]', { game }),
	bluff: (game) => resolve('/bluff-games/[game]', { game }),
	quick: (game) => resolve('/quick-games/[game]', { game }),
	rooms: (game) => resolve('/two-rooms/[game]', { game })
};

/** The page of the game `id` with these parts; none for one played on the board. */
export function ownGamePage(id: string, parts: object): string | undefined {
	const kind = tableKindOf(parts);
	return kind && OWN_PAGES[kind](id);
}

/** The entry of a game in this device's Library that the app runs itself. */
function ownEntry(own: TableFile): TableGame {
	const { id } = own;
	if (isElectionFile(own)) return election(id, () => OWN_PAGES.election(id));
	if (isWordFile(own)) return secretWord(tableFileRules(own), () => OWN_PAGES.word(id));
	if (isAskFile(own)) return questions(tableFileRules(own), () => OWN_PAGES.ask(id));
	if (isPlaceFile(own)) return places(tableFileRules(own), () => OWN_PAGES.place(id));
	if (isBluffFile(own)) return madeUp(tableFileRules(own), () => OWN_PAGES.bluff(id));
	if (isQuickFile(own)) return quick(tableFileRules(own), () => OWN_PAGES.quick(id));
	if (isRoomsFile(own)) return twoRooms(tableFileRules(own), () => OWN_PAGES.rooms(id));
	return oneNight(tableFileRules(own), () => OWN_PAGES['one-night'](id));
}

/**
 * The game played on its own screen with this id, or this New game value (`own:<id>`): one of
 * the app's, else one in this device's Library that the app runs itself; none for any other game.
 */
export function tableGame(id: string): TableGame | undefined {
	const ownId = id.startsWith(OWN_GAME) ? id.slice(OWN_GAME.length) : undefined;
	const bundled = ownId === undefined ? BY_ID.get(id) : undefined;
	if (bundled) return bundled;
	const own = ownTable(ownId ?? id);
	return own && ownEntry(own);
}
