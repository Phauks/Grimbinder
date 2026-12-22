/**
 * The games played on their own screen, with no board or script (History's table games): the
 * secret word games, the election games, One Night and Cheese Thief, and Two Rooms. One entry
 * each says everything the rest of the app asks of such a game: its name, which family New game
 * lists it under, its teams as History counts them, its own screen, and how a game of it left in
 * play is cleared. A new game of this kind is an entry here and nowhere else (code-health review
 * C2, 2026-12-19: the same games were listed by name in six files).
 *
 * Election games are data (core/elections), so their names and teams come from their files; only
 * their screens are named here.
 */
import { teamTone, type TeamTone } from '#lib/core/data/character-type.ts';
import { resolve } from '$app/paths';
import { electionRules, type ElectionRules } from '#lib/core/elections/rules.ts';
import { electionFileRules } from '#lib/core/modes/index.ts';
import type { PlainMessageKey } from '#lib/i18n/catalog.ts';
import type { PlayedOnGame } from '#lib/features/one-night/played-on.svelte.ts';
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

/** The parts of an entry written by hand; `make` adds the name and teams. */
interface Written extends Omit<TableGame, 'name' | 'teams'> {
	name: PlainMessageKey;
	teams?: readonly TeamOf[];
}

function make({ name, teams = [], ...rest }: Written): TableGame {
	return {
		...rest,
		get name() {
			return t(name);
		},
		get teams() {
			return teams.map(([id, key, side]) => ({ id, name: t(key), ...(side ? { side } : {}) }));
		}
	};
}

/** The rules of an election game this device can start: a bundled one, or one in its Library. */
export function electionGame(id: string): ElectionRules | undefined {
	const own = customGames.elections.find((game) => game.id === id);
	return electionRules(id) ?? (own && electionFileRules(own));
}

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
			return (game?.alignments ?? []).map(({ id, name }) => ({
				id,
				name,
				side: teamTone(id, game!)
			}));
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
const ownDevices = (game: PlayedOnGame) => async () =>
	(await import('#lib/features/one-night/played-on.svelte.ts')).playedOn.set(game, 'devices');

/** Every game played on its own screen, in New game's order within each family. */
export const TABLE_GAMES: readonly TableGame[] = [
	make({
		id: 'imposter',
		family: 'word',
		name: 'word-games.imposter',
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
		name: 'word-games.undercover',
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
		name: 'word-games.spyfall',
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
		name: 'word-games.insider',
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
		name: 'word-games.werewords',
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
		name: 'word-games.fake-artist',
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
		name: 'word-games.heads-up',
		// Everyone plays for themselves, so there is one team and no side to win.
		teams: [['players', 'history.team.players']],
		screen: () => resolve('/heads-up'),
		...stored(() => import('#lib/features/word-games/heads-up-game.svelte.ts'), 'headsUp'),
		onOwnDevices: ownDevices('heads-up')
	}),
	make({
		id: 'sounds-fishy',
		family: 'word',
		name: 'word-games.sounds-fishy',
		teams: [['players', 'history.team.players']],
		screen: () => resolve('/sounds-fishy'),
		...stored(() => import('#lib/features/word-games/sounds-fishy-game.svelte.ts'), 'soundsFishy'),
		onOwnDevices: ownDevices('sounds-fishy')
	}),
	election('secret-hitler', () => resolve('/secret-hitler')),
	election('avalon', () => resolve('/avalon')),
	make({
		id: 'one-night',
		family: 'one-night',
		name: 'one-night.oneNight',
		teams: [
			['village', 'history.team.village', 'good'],
			['werewolf', 'history.team.werewolves', 'evil'],
			['tanner', 'history.team.tanner']
		],
		deaths: true,
		nobody: true,
		screen: () => resolve('/one-night'),
		...stored(() => import('#lib/features/one-night/one-night-game.svelte.ts'), 'oneNight'),
		onOwnDevices: ownDevices('one-night')
	}),
	make({
		id: 'cheese-thief',
		family: 'one-night',
		name: 'one-night.cheeseThief',
		teams: [
			['sleepyheads', 'history.team.sleepyheads', 'good'],
			['thief', 'history.team.thief', 'evil'],
			['fallmouse', 'history.team.fallMouse']
		],
		screen: () => resolve('/cheese-thief'),
		...stored(() => import('#lib/features/one-night/cheese-game.svelte.ts'), 'cheeseThief'),
		onOwnDevices: ownDevices('cheese-thief')
	}),
	// Two Rooms keeps no game on this device (the room server holds it), so there is none to clear.
	make({
		id: 'two-rooms',
		family: 'party',
		name: 'two-rooms.name',
		screen: () => resolve('/two-rooms')
	})
];

const BY_ID = new Map(TABLE_GAMES.map((game) => [game.id, game]));

/** Where a game of elections the app doesn't bring is played. */
export const electionPage = (id: string): string => resolve('/elections/[game]', { game: id });

/**
 * The game played on its own screen with this id, or this New game value (`own:<id>`): one of
 * the app's, else a game of elections in this device's Library; none for any other game.
 */
export function tableGame(id: string): TableGame | undefined {
	const ownId = id.startsWith(OWN_GAME) ? id.slice(OWN_GAME.length) : undefined;
	const bundled = ownId === undefined ? BY_ID.get(id) : undefined;
	if (bundled) return bundled;
	const own = customGames.elections.find((game) => game.id === (ownId ?? id));
	return own && election(own.id, () => electionPage(own.id));
}
