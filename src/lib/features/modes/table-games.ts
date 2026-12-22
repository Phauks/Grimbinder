/**
 * The games played on their own screen, with no board or script (History's table games): the
 * secret word games, the election games, One Night and Cheese Thief, and Two Rooms. One entry
 * each says everything the rest of the app asks of such a game: its name, which family New game
 * lists it under, its teams as History counts them, its own screen, and how a game of it left in
 * play is cleared. A new game of this kind is an entry here and nowhere else (code-health review
 * C2, 2026-12-19: the same games were listed by name in six files).
 *
 * Election and one night games are data (core/elections, core/one-night), so their names and
 * teams come from their files; only their screens are named here.
 */
import { teamTone, type TeamTone } from '#lib/core/data/character-type.ts';
import { resolve } from '$app/paths';
import { electionRules, type ElectionRules } from '#lib/core/elections/rules.ts';
import { NIGHT_GAMES, nightRules, type NightRules } from '#lib/core/one-night/rules.ts';
import { isElectionFile, tableFileRules } from '#lib/core/modes/index.ts';
import type { PlainMessageKey } from '#lib/i18n/catalog.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { customGames, OWN_GAME } from './custom-games.svelte.ts';
import { TABLE_GAME_NAMES, type NamedTableGame } from './table-game-names.ts';

/** Which kind of game it is, and so which category New game lists it under. */
export type TableFamily = 'word' | 'election' | 'one-night' | 'party';

/** Each family's category in New game's Category drop-down. */
export const FAMILY_CATEGORY: Readonly<Record<TableFamily, PlainMessageKey>> = {
	word: 'modes.game.wordGames',
	election: 'modes.game.electionGames',
	'one-night': 'modes.game.oneNightGames',
	party: 'modes.game.partyGames'
};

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

type TeamOf = [id: string, key: PlainMessageKey, side?: 'good' | 'evil'];

/** The parts of an entry written by hand; `make` adds its name (table-game-names.ts) and teams. */
interface Written extends Omit<TableGame, 'id' | 'name' | 'teams'> {
	id: NamedTableGame;
	teams?: readonly TeamOf[];
}

function make({ teams = [], ...rest }: Written): TableGame {
	return {
		...rest,
		get name() {
			return t(TABLE_GAME_NAMES[rest.id]);
		},
		get teams() {
			return teams.map(([id, key, side]) => ({ id, name: t(key), ...(side ? { side } : {}) }));
		}
	};
}

/** The rules of an election game this device can start: a bundled one, or one in its Library. */
export function electionGame(id: string): ElectionRules | undefined {
	const own = ownTable(id);
	return electionRules(id) ?? (own && isElectionFile(own) ? tableFileRules(own) : undefined);
}

/** The rules of a one night game this device can start: a bundled one, or one in its Library. */
export function nightGame(id: string): NightRules | undefined {
	const own = ownTable(id);
	return (
		NIGHT_GAMES.find((game) => game.id === id) ??
		(own && !isElectionFile(own) ? tableFileRules(own) : undefined)
	);
}

const ownTable = (id: string) => customGames.tables.find((game) => game.id === id);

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

/** What a game with a store on this device can do with it, each loading the store first. */
function stored<K extends string>(
	load: () => Promise<Record<K, KeptSeats & { set(game: undefined): void }>>,
	store: K
): Pick<TableGame, 'clear' | 'seats'> {
	return {
		clear: async () => (await load())[store].set(undefined),
		seats: async () => (await load())[store]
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

/** Every game played on its own screen, in New game's order within each family. */
export const TABLE_GAMES: readonly TableGame[] = [
	make({
		id: 'imposter',
		family: 'word',
		teams: [
			['players', 'history.team.players', 'good'],
			['imposter', 'history.team.imposter', 'evil']
		],
		screen: () => resolve('/imposter'),
		...stored(() => import('#lib/features/word-games/imposter-game.svelte.ts'), 'imposter'),
		onOwnDevices: ownDevices('imposter')
	}),
	make({
		id: 'undercover',
		family: 'word',
		teams: [
			['civilians', 'history.team.civilians', 'good'],
			['undercover', 'history.team.undercover', 'evil'],
			['mr-white', 'history.team.mrWhite']
		],
		rounds: true,
		deaths: true,
		screen: () => resolve('/undercover'),
		...stored(() => import('#lib/features/word-games/undercover-game.svelte.ts'), 'undercover'),
		onOwnDevices: ownDevices('undercover')
	}),
	make({
		id: 'spyfall',
		family: 'word',
		teams: [
			['players', 'history.team.players', 'good'],
			['spy', 'history.team.spy', 'evil']
		],
		screen: () => resolve('/spyfall'),
		...stored(() => import('#lib/features/word-games/spyfall-game.svelte.ts'), 'spyfall'),
		onOwnDevices: ownDevices('spyfall')
	}),
	make({
		id: 'insider',
		family: 'word',
		teams: [
			['commons', 'history.team.commons', 'good'],
			['insider', 'history.team.insider', 'evil']
		],
		nobody: true,
		screen: () => resolve('/insider'),
		...stored(() => import('#lib/features/word-games/insider-game.svelte.ts'), 'insider'),
		onOwnDevices: ownDevices('insider')
	}),
	make({
		id: 'werewords',
		family: 'word',
		teams: [
			['village', 'history.team.village', 'good'],
			['werewolves', 'history.team.werewolves', 'evil']
		],
		screen: () => resolve('/werewords'),
		...stored(() => import('#lib/features/word-games/werewords-game.svelte.ts'), 'werewords'),
		onOwnDevices: ownDevices('werewords')
	}),
	make({
		id: 'fake-artist',
		family: 'word',
		teams: [
			['artists', 'history.team.artists', 'good'],
			['fake', 'history.team.fake', 'evil']
		],
		screen: () => resolve('/fake-artist'),
		...stored(() => import('#lib/features/word-games/fake-artist-game.svelte.ts'), 'fakeArtist'),
		onOwnDevices: ownDevices('fake-artist')
	}),
	make({
		id: 'heads-up',
		family: 'word',
		// Everyone plays for themselves, so there is one team and no side to win.
		teams: [['players', 'history.team.players']],
		screen: () => resolve('/heads-up'),
		...stored(() => import('#lib/features/word-games/heads-up-game.svelte.ts'), 'headsUp'),
		onOwnDevices: ownDevices('heads-up')
	}),
	make({
		id: 'sounds-fishy',
		family: 'word',
		teams: [['players', 'history.team.players']],
		screen: () => resolve('/sounds-fishy'),
		...stored(() => import('#lib/features/word-games/sounds-fishy-game.svelte.ts'), 'soundsFishy'),
		onOwnDevices: ownDevices('sounds-fishy')
	}),
	election('crooked-council', () => resolve('/crooked-council')),
	election('avalon', () => resolve('/avalon')),
	oneNight(nightRules('one-night'), () => resolve('/one-night')),
	oneNight(nightRules('cheese-thief'), () => resolve('/cheese-thief')),
	// Two Rooms keeps no game on this device (the room server holds it), so there is none to clear.
	make({
		id: 'two-rooms',
		family: 'party',
		screen: () => resolve('/two-rooms')
	})
];

const BY_ID = new Map(TABLE_GAMES.map((game) => [game.id, game]));

/** Where a game the app doesn't bring, but runs itself, is played. */
export const electionPage = (id: string): string => resolve('/elections/[game]', { game: id });
export const nightPage = (id: string): string => resolve('/one-night/[game]', { game: id });

/**
 * The game played on its own screen with this id, or this New game value (`own:<id>`): one of
 * the app's, else one in this device's Library that the app runs itself; none for any other game.
 */
export function tableGame(id: string): TableGame | undefined {
	const ownId = id.startsWith(OWN_GAME) ? id.slice(OWN_GAME.length) : undefined;
	const bundled = ownId === undefined ? BY_ID.get(id) : undefined;
	if (bundled) return bundled;
	const own = ownTable(ownId ?? id);
	if (!own) return undefined;
	return isElectionFile(own)
		? election(own.id, () => electionPage(own.id))
		: oneNight(tableFileRules(own), () => nightPage(own.id));
}
