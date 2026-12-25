/**
 * The tests of a game of two rooms (`format.ts`), kept beside its file as a board game's are
 * (M100): what can happen in one, what a check may ask, and how a test plays it. The cast is the
 * card each seat holds, in order. A seat is its place or a card, the first seat cast with it,
 * written "@2" or "@dynamiter" in a free-form value; answers name seats by place, as the game does.
 *
 * The first half of the cast starts in Room 1 and the rest in Room 2, unless `inRoom1` says who.
 * A step's move is made by the seat it belongs to, as from their own device.
 */
import type { Actor } from '#lib/core/party/types.ts';
import { cardOf, planFrom, planOf, type RoomsRules } from '#lib/core/two-rooms/rules.ts';
import {
	clockLeft,
	deck,
	hostagePlan,
	inRoom,
	results,
	roomsParty,
	setupProblem,
	type RoomIndex,
	type TwoRoomsAction,
	type TwoRoomsState
} from '#lib/core/two-rooms/two-rooms.ts';
import type { ArgSpec, ItemTestsFile, TestKit } from './format.ts';
import { runTests, type TestEngine, type TestResult } from './run.ts';
import { SEAT_NAMES } from './table.ts';
import {
	castSeat,
	flagProblem,
	isText,
	plain,
	seatProblem,
	seatsProblem,
	seeded,
	withPlaces,
	type SeatRef
} from './table-seats.ts';

interface Table {
	rules: RoomsRules;
	game: TwoRoomsState;
	/** The time, in milliseconds since the game began. */
	now: number;
}

interface RoomsStep {
	about: string;
	/** A problem with the value, or nothing when the step can run with it. */
	check(value: unknown, seats: number): string | undefined;
	run(at: Table, value: never): Table;
}

interface RoomsProbe {
	about: string;
	/** True when it asks about a game in play, so its test needs a cast. */
	game: boolean;
	args: Record<string, ArgSpec>;
	run(rules: RoomsRules, at: Table | undefined, args: Record<string, unknown>): unknown;
}

const ROOMS: readonly RoomIndex[] = [0, 1];
const seatOf = ({ game }: Table, ref: SeatRef): number => castSeat(game.cards, ref);

/** `by` makes `action`; a refusal fails the test, saying why. */
function does(at: Table, by: Actor, action: TwoRoomsAction): Table {
	const game = roomsParty(at.rules).act(at.game, by, action, seeded(), at.now);
	if (typeof game === 'string') throw new Error(`refused: ${game}`);
	return { ...at, game };
}

/** Each room's leader makes `action`; a room with none fails the test. */
const leadersDo = (at: Table, action: TwoRoomsAction): Table =>
	ROOMS.reduce((now, room) => does(now, leaderOf(now, room), action), at);

function leaderOf({ game }: Table, room: RoomIndex): number {
	const leader = game.leaders[room];
	if (leader === null) throw new Error(`Room ${room + 1} has no leader`);
	return leader;
}

/** What each seat ref in `value` names, for a step of a seat and another thing. */
const pair = (value: unknown) => (value ?? {}) as Record<string, unknown>;

const ROOMS_STEPS = {
	inRoom1: {
		about: 'Before the first round: these seats are in Room 1, and everyone else in Room 2.',
		check: seatsProblem,
		run(at, refs: SeatRef[]) {
			if (at.game.phase !== 'ready') throw new Error('the first round has begun');
			const first = refs.map((ref) => seatOf(at, ref));
			const rooms = at.game.rooms.map((_, seat): RoomIndex => (first.includes(seat) ? 0 : 1));
			return { ...at, game: { ...at.game, rooms } };
		}
	},
	begins: {
		about: 'The host starts the first round.',
		check: flagProblem,
		run: (at) => does(at, 'host', { type: 'begin' })
	},
	leads: {
		about: 'Someone in this seat’s room names it as their first leader.',
		check: seatProblem,
		run(at, ref: SeatRef) {
			const seat = seatOf(at, ref);
			const by = inRoom(at.game, at.game.rooms[seat]).find((other) => other !== seat);
			if (by === undefined) throw new Error('no one else is in the room');
			return does(at, by, { type: 'appoint', seat });
		}
	},
	points: {
		about: 'This seat ("seat") points at another ("at") as who should lead their room instead.',
		check: (value, seats) =>
			seatProblem(pair(value).seat, seats) ?? seatProblem(pair(value).at, seats),
		run: (table, { seat, at }: { seat: SeatRef; at: SeatRef }) =>
			does(table, seatOf(table, seat), { type: 'point', seat: seatOf(table, at) })
	},
	timeUp: {
		about: 'The clock on the round runs out.',
		check: flagProblem,
		run(at) {
			const ends = { ...at, now: at.now + clockLeft(at.game.clock, at.now) };
			return does(ends, 'host', { type: 'time-up' });
		}
	},
	hostages: {
		about: 'The leader of these seats’ room picks them to go to the other one.',
		check: (value, seats) =>
			Array.isArray(value) && value.length ? seatsProblem(value, seats) : 'one seat or more',
		run(at, refs: SeatRef[]) {
			const seats = refs.map((ref) => seatOf(at, ref));
			return does(at, leaderOf(at, at.game.rooms[seats[0]]), { type: 'hostages', seats });
		}
	},
	swaps: {
		about: 'Both leaders send their hostages over, and the next round starts, or the game ends.',
		check: flagProblem,
		run: (at) => leadersDo(at, { type: 'send' })
	},
	predicts: {
		about: 'This seat ("seat") says which side ("side") won, or "none" for neither.',
		check: (value, seats) =>
			seatProblem(pair(value).seat, seats) ??
			(isText(pair(value).side) ? undefined : 'a side’s id, or none'),
		run: (at, { seat, side }: { seat: SeatRef; side: string }) =>
			does(at, seatOf(at, seat), { type: 'predict', team: side })
	},
	ends: {
		about: 'The last round is over, with everyone in the room they are in now.',
		check: flagProblem,
		run(at) {
			const { game } = at;
			const leaders: TwoRoomsState['leaders'] = [
				inRoom(game, 0)[0] ?? null,
				inRoom(game, 1)[0] ?? null
			];
			const last = {
				...game,
				leaders,
				round: game.seconds.length - 1,
				phase: 'swap' as const,
				picks: [[], []] as TwoRoomsState['picks'],
				sent: [false, false] as TwoRoomsState['sent']
			};
			return leadersDo({ ...at, game: last }, { type: 'send' });
		}
	}
} satisfies Record<string, RoomsStep>;

const inPlay = (at: Table | undefined): Table => {
	if (!at) throw new Error('this probe needs a cast');
	return at;
};

const setupOf = (rules: RoomsRules, rounds: number, extras: readonly string[] = []) => ({
	rounds,
	extras: [...extras],
	seconds: [...(planOf(rules, rounds)?.seconds ?? [])]
});
/** The rounds setup starts with. */
const firstRounds = ({ rooms }: RoomsRules): number => rooms.plans[0].seconds.length;

const ROOMS_PROBES = {
	'rooms.starts': {
		about:
			'Whether a table of this size can play, for this many rounds and with these cards added.',
		game: false,
		args: {
			players: { kind: 'players' },
			rounds: { kind: 'number', optional: true },
			extras: { kind: 'characters', optional: true }
		},
		run(rules, _at, { players, rounds, extras }) {
			const setup = setupOf(rules, (rounds as number) ?? firstRounds(rules), extras as string[]);
			return !setupProblem(rules, players as number, setup);
		}
	},
	'rooms.deck': {
		about: 'How many of each card a table of this size is dealt, with these cards added.',
		game: false,
		args: { players: { kind: 'players' }, extras: { kind: 'characters', optional: true } },
		run(rules, _at, { players, extras = [] }) {
			const counts: Record<string, number> = {};
			for (const id of deck(rules, players as number, extras as string[]))
				counts[id] = (counts[id] ?? 0) + 1;
			return counts;
		}
	},
	'rooms.rounds': {
		about: 'How many rounds a table of this size may play, for the host to choose.',
		game: false,
		args: { players: { kind: 'players' } },
		run: (rules, _at, { players }) =>
			rules.rooms.plans
				.filter((plan) => (players as number) >= planFrom(rules, plan))
				.map((plan) => plan.seconds.length)
	},
	'rooms.hostages': {
		about: 'How many players each room sends each round, at a table of this size.',
		game: false,
		args: { players: { kind: 'players' }, rounds: { kind: 'number' } },
		run: (rules, _at, { players, rounds }) =>
			hostagePlan(rules, players as number, rounds as number)
	},
	'rooms.table': {
		about: 'What everyone at the table sees: who is where, the leaders, and at the end, who won.',
		game: true,
		args: {},
		run: (rules, at) => roomsParty(rules).tableView(inPlay(at).game, inPlay(at).now)
	},
	'rooms.seat': {
		about: 'What one seat sees: its card, its side and its room.',
		game: true,
		args: { seat: { kind: 'seat' } },
		run: (rules, at, { seat }) =>
			roomsParty(rules).seatView(inPlay(at).game, seatOf(inPlay(at), seat as SeatRef), 0)
	},
	'rooms.winners': {
		about: 'The seats that won, once the game is over.',
		game: true,
		args: {},
		run(rules, table) {
			const { game } = inPlay(table);
			return game.phase === 'done'
				? results(rules, game).flatMap((won, seat) => (won ? [seat] : []))
				: [];
		}
	},
	'rooms.refused': {
		about: 'Why the game refuses a seat’s action ({ "type": ..., ... }); null when it allows it.',
		game: true,
		args: { seat: { kind: 'seat' }, action: { kind: 'any' } },
		run(rules, table, args) {
			const at = inPlay(table);
			const party = roomsParty(rules);
			const action = party.parseAction(withPlaces(args.action, placesIn(at)));
			if (!action) throw new Error('not an action of this game');
			const after = party.act(at.game, seatOf(at, args.seat as SeatRef), action, seeded(), at.now);
			return typeof after === 'string' ? after : null;
		}
	}
} satisfies Record<string, RoomsProbe>;

export type RoomsStepId = keyof typeof ROOMS_STEPS;
type RoomsProbeId = keyof typeof ROOMS_PROBES;

/** What `parseItemTests` reads the tests of a game of two rooms with. */
export const ROOMS_KIT: TestKit<RoomsStepId, RoomsProbeId> = {
	steps: ROOMS_STEPS,
	probes: ROOMS_PROBES,
	scripts: false
};

/** Every test of `tests`, on the game `rules` describes. */
export const runRoomsTests = (
	rules: RoomsRules,
	tests: ItemTestsFile<RoomsStepId, RoomsProbeId>
): TestResult[] => runTests(tests, () => roomsEngine(rules));

const placesIn = (at: Table) => (ref: SeatRef) => seatOf(at, ref);

function roomsEngine(rules: RoomsRules): TestEngine<Table, RoomsStepId, RoomsProbeId> {
	return {
		seat: (cast) => castTable(rules, cast),
		step: (at, { step, value }) => ROOMS_STEPS[step].run(at, value as never),
		ask: (at, { probe, args }) => plain(ROOMS_PROBES[probe].run(rules, at, args)),
		expected: (value, at) => withPlaces(value, at && placesIn(at))
	};
}

/** The game about to start, with the cast's cards as dealt and half of it in each room. */
function castTable(rules: RoomsRules, cast: readonly string[]): Table {
	const unknown = cast.find((id) => !cardOf(rules, id));
	if (unknown !== undefined) throw new Error(`no card ${unknown}`);
	for (const id of Object.values(rules.rooms.meet))
		if (cast.filter((card) => card === id).length !== 1) throw new Error(`a game has 1 "${id}"`);
	const names = SEAT_NAMES.slice(0, cast.length);
	const setup = setupOf(rules, firstRounds(rules));
	const game = roomsParty(rules).start(setup, names, seeded(), 0);
	const rooms = cast.map((_, seat): RoomIndex => (seat < cast.length / 2 ? 0 : 1));
	return { rules, game: { ...game, cards: [...cast], rooms }, now: 0 };
}
