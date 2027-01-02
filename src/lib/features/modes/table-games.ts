/**
 * The games played on their own screen, with no board or script (History's table games): the
 * secret word games, the election games, the one night games and those of two rooms. All come from
 * this device's Library (Trevor, 2026-12-23: "All games are workshop items"). One entry each says
 * everything the rest of the app asks of such a game: its name, its teams as History counts them,
 * its own screen, and how a game of it left in play is cleared. A new kind of game is an entry
 * here and nowhere else (code-health review C2, 2026-12-19).
 *
 * All are data (core/elections, core/one-night, core/word-games, core/two-rooms), so names and
 * teams come from each game's file; only the screen of each kind is named here.
 */
import { teamTone, type TeamTone } from '#lib/core/data/character-type.ts';
import { resolve } from '$app/paths';
import type { ElectionRules } from '#lib/core/elections/rules.ts';
import type { NightRules } from '#lib/core/one-night/rules.ts';
import type { AskRules } from '#lib/core/word-games/ask-rules.ts';
import type { BluffRules } from '#lib/core/word-games/bluff-rules.ts';
import type { TrickRules } from '#lib/core/data/ruleset/read-trick.ts';
import type { QuickRules } from '#lib/core/data/ruleset/read-quick.ts';
import type { PlaceRules } from '#lib/core/word-games/place-rules.ts';
import type { RoomsRules } from '#lib/core/two-rooms/rules.ts';
import type { WordRules } from '#lib/core/word-games/rules.ts';
import { tableFeatures } from '#lib/core/data/ruleset/features.ts';
import { currentGameId } from '#lib/core/data/ruleset/moved-games.ts';
import { tableKindOf, type TableKindId } from '#lib/core/data/ruleset/table-kinds.ts';
import {
	isAskFile,
	isBluffFile,
	isElectionFile,
	isNightFile,
	isPlaceFile,
	isQuickFile,
	isRoomsFile,
	isTrickFile,
	isWordFile,
	tableFileRules,
	type TableFile
} from '#lib/core/modes/index.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { customGames, OWN_GAME } from './custom-games.svelte.ts';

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
	/** A round can end with no one winning (Leading Question's word not found). */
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

/** The rules of a game this device can start, one in its Library, by its kind; none for any other. */
export const electionGame = (id: string): ElectionRules | undefined => ownRules(id, isElectionFile);
export const nightGame = (id: string): NightRules | undefined => ownRules(id, isNightFile);
export const wordGame = (id: string): WordRules | undefined => ownRules(id, isWordFile);
export const askGame = (id: string): AskRules | undefined => ownRules(id, isAskFile);
export const placeGame = (id: string): PlaceRules | undefined => ownRules(id, isPlaceFile);
export const bluffGame = (id: string): BluffRules | undefined => ownRules(id, isBluffFile);
export const quickGame = (id: string): QuickRules | undefined => ownRules(id, isQuickFile);
export const trickGame = (id: string): TrickRules | undefined => ownRules(id, isTrickFile);
export const roomsGame = (id: string): RoomsRules | undefined => ownRules(id, isRoomsFile);

/** A role's name in a game played without a board ("Kingpin"); none for a role it doesn't have. */
export const tableRoleName = (game: string, role: string): string | undefined =>
	(
		electionGame(game) ??
		nightGame(game) ??
		wordGame(game) ??
		askGame(game) ??
		placeGame(game)
	)?.types.find((type) => type.id === role)?.one;

/** By its file's id, or the one it had while the app still brought it. */
const ownTable = (id: string) => customGames.tables.find((game) => game.id === currentGameId(id));

/** The rules of a game in the Library, when it is of this kind. */
function ownRules<F extends TableFile>(id: string, is: (file: TableFile) => file is F) {
	const own = ownTable(id);
	return own && is(own) ? tableFileRules(own) : undefined;
}

/** A game's teams as its file names and colours them. */
const teamsOf = (rules: Pick<ElectionRules, 'alignments'>): TableTeam[] =>
	rules.alignments.map(({ id, name }) => ({ id, name, side: teamTone(id, rules) }));

/** An election game's entry, its name and teams read from its file. */
function election(rules: ElectionRules): TableGame {
	const { id, name } = rules;
	const store = async () =>
		(await import('#lib/features/elections/shared-election.svelte.ts')).sharedElection(id);
	return {
		id,
		name,
		players: rules.setup,
		teams: teamsOf(rules),
		rounds: true,
		deaths: tableFeatures(rules).has('death'),
		screen: () => OWN_PAGES.election(id),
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
function oneNight(rules: NightRules): TableGame {
	const { id, name } = rules;
	const cards = !!rules.night.cards;
	const store = async () => {
		const stores = await import('#lib/features/one-night/night-games.svelte.ts');
		return cards ? stores.cardNight(id) : stores.diceNight(id);
	};
	return {
		id,
		name,
		players: rules.setup,
		teams: teamsOf(rules),
		// With cards, no one can win; dice always leave a winner.
		deaths: tableFeatures(rules).has('death'),
		nobody: cards,
		screen: () => OWN_PAGES['one-night'](id),
		clear: async () => (await store()).set(undefined),
		seats: store,
		onOwnDevices: ownDevices(id)
	};
}

/** A secret word game's entry, its name and teams read from its file. */
function secretWord(rules: WordRules): TableGame {
	const { id, name } = rules;
	// Where votes go on until a side has won, players go out and the clue rounds count.
	const goesOn = rules.vote.until === 'won';
	const store = async () =>
		(await import('#lib/features/word-games/clue-games.svelte.ts')).clueGame(id);
	return {
		id,
		name,
		players: rules.setup,
		teams: teamsOf(rules),
		rounds: goesOn,
		deaths: tableFeatures(rules).has('death'),
		screen: () => OWN_PAGES.word(id),
		clear: async () => (await store()).set(undefined),
		seats: store,
		onOwnDevices: ownDevices(id)
	};
}

/** The entry of a secret word game of questions, its name and teams read from its file. */
function questions(rules: AskRules): TableGame {
	const { id, name } = rules;
	const store = async () =>
		(await import('#lib/features/word-games/ask-games.svelte.ts')).askGameStore(id);
	return {
		id,
		name,
		players: rules.setup,
		teams: teamsOf(rules),
		// Where no one is looked for once the word is missed, everyone loses.
		nobody: !rules.ending.missed,
		screen: () => OWN_PAGES.ask(id),
		clear: async () => (await store()).set(undefined),
		seats: store,
		onOwnDevices: ownDevices(id)
	};
}

/** The entry of a secret word game of places, its name and teams read from its file. */
function places(rules: PlaceRules): TableGame {
	const { id, name } = rules;
	const store = async () =>
		(await import('#lib/features/word-games/place-games.svelte.ts')).placeGameStore(id);
	return {
		id,
		name,
		players: rules.setup,
		teams: teamsOf(rules),
		screen: () => OWN_PAGES.place(id),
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
const madeUp = (rules: BluffRules): TableGame =>
	forPoints(
		rules,
		async () =>
			(await import('#lib/features/word-games/bluff-games.svelte.ts')).bluffGameStore(rules.id),
		() => OWN_PAGES.bluff(rules.id)
	);

/** The entry of a quick guessing game, its name read from its file. */
const quick = (rules: QuickRules): TableGame =>
	forPoints(
		rules,
		async () =>
			(await import('#lib/features/word-games/quick-games.svelte.ts')).quickGameStore(rules.id),
		() => OWN_PAGES.quick(rules.id)
	);

/** The entry of a trick-taking card game, its name read from its file. */
const tricks = (rules: TrickRules): TableGame =>
	forPoints(
		rules,
		async () =>
			(await import('#lib/features/trick-games/trick-games.svelte.ts')).trickGameStore(rules.id),
		() => OWN_PAGES.trick(rules.id)
	);

/**
 * The entry of a game of two rooms, its name read from its file. It keeps no game on this device
 * (the room server holds it), so there is none to clear, and History keeps none.
 */
const twoRooms = ({ id, name, setup }: RoomsRules): TableGame => ({
	id,
	name,
	players: setup,
	teams: [],
	screen: () => OWN_PAGES.rooms(id)
});

/** Where a game the app runs itself is played, by its kind. */
const OWN_PAGES: Readonly<Record<TableKindId, (id: string) => string>> = {
	election: (game) => resolve('/elections/[game]', { game }),
	'one-night': (game) => resolve('/one-night/[game]', { game }),
	word: (game) => resolve('/word-games/[game]', { game }),
	ask: (game) => resolve('/question-games/[game]', { game }),
	place: (game) => resolve('/place-games/[game]', { game }),
	bluff: (game) => resolve('/bluff-games/[game]', { game }),
	quick: (game) => resolve('/quick-games/[game]', { game }),
	trick: (game) => resolve('/trick-games/[game]', { game }),
	rooms: (game) => resolve('/two-rooms/[game]', { game })
};

/** The page of the game `id` with these parts; none for one played on the board. */
export function ownGamePage(id: string, parts: object): string | undefined {
	const kind = tableKindOf(parts);
	return kind && OWN_PAGES[kind](id);
}

/** The entry of a game in this device's Library that the app runs itself. */
function entry(own: TableFile): TableGame {
	if (isElectionFile(own)) return election(tableFileRules(own));
	if (isWordFile(own)) return secretWord(tableFileRules(own));
	if (isAskFile(own)) return questions(tableFileRules(own));
	if (isPlaceFile(own)) return places(tableFileRules(own));
	if (isBluffFile(own)) return madeUp(tableFileRules(own));
	if (isQuickFile(own)) return quick(tableFileRules(own));
	if (isTrickFile(own)) return tricks(tableFileRules(own));
	if (isRoomsFile(own)) return twoRooms(tableFileRules(own));
	return oneNight(tableFileRules(own));
}

/**
 * The game played on its own screen with this id, or this New game value (`own:<id>`): one in
 * this device's Library that the app runs itself; none for any other game.
 */
export function tableGame(id: string): TableGame | undefined {
	const own = ownTable(id.startsWith(OWN_GAME) ? id.slice(OWN_GAME.length) : id);
	return own && entry(own);
}
