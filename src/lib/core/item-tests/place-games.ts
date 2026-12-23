/**
 * The tests of a secret word game of places (`format.ts`), kept beside its file as a board
 * game's are (M100): what can happen in one, what a check may ask, and how a test plays it. The
 * cast is the roles the seats are dealt, in order. A seat is its place or a role ("spy", or
 * "@spy" in a free-form value), the first one dealt it; answers name seats by place, as the game
 * itself does.
 *
 * The round is at the file's first place, whose roles are dealt round the table in order, and the
 * first seat asks first. A step's move is made by the seat it names, as from their own device, so
 * the game refuses one that isn't theirs to make. No time passes between steps.
 */
import type { Actor } from '#lib/core/party/types.ts';
import { placeParty, type PlaceAction, type PlaceTable } from '#lib/core/word-games/place-party.ts';
import { outsideRole, type PlaceRules } from '#lib/core/word-games/place-rules.ts';
import {
	allSeen,
	placeProblem,
	placeRoleAt,
	placeWinner,
	type PlaceRound
} from '#lib/core/word-games/place.ts';
import type { ArgSpec, ItemTestsFile, TestKit } from './format.ts';
import { runTests, type TestEngine, type TestResult } from './run.ts';
import { SEAT_NAMES } from './table.ts';
import {
	castSeat,
	flagProblem,
	plain,
	seatProblem,
	seatsProblem,
	seeded,
	withPlaces,
	type SeatRef
} from './table-seats.ts';

interface Table {
	rules: PlaceRules;
	table: PlaceTable;
}

interface PlaceStep {
	about: string;
	/** A problem with the value, or nothing when the step can run with it. */
	check(value: unknown, seats: number): string | undefined;
	run(at: Table, value: never): Table;
}

interface PlaceProbe {
	about: string;
	/** True when it asks about a game in play, so its test needs a cast. */
	game: boolean;
	args: Record<string, ArgSpec>;
	run(rules: PlaceRules, at: Table | undefined, args: Record<string, unknown>): unknown;
}

const seatOf = ({ table: { game } }: Table, ref: SeatRef): number =>
	castSeat(
		game.players.map((_, seat) => placeRoleAt(game, seat).id),
		ref
	);

/** `by` makes `action`; a refusal fails the test, saying why. */
function does(at: Table, by: Actor, action: PlaceAction, now = 0): Table {
	const table = placeParty(at.rules).act(at.table, by, action, seeded(), now);
	if (typeof table === 'string') throw new Error(`refused: ${table}`);
	return { ...at, table };
}

const withRound = (at: Table, round: Partial<PlaceRound>): Table => ({
	...at,
	table: { ...at.table, game: { ...at.table.game, round: { ...at.table.game.round, ...round } } }
});

const PLACE_STEPS = {
	looked: {
		about: 'Everyone has looked at their card, so the questions begin.',
		check: flagProblem,
		run(at) {
			if (at.table.game.round.phase !== 'deal') throw new Error('refused: phase');
			return { ...at, table: { ...at.table, game: allSeen(at.table.game) } };
		}
	},
	answered: {
		about: 'Whoever asks says this seat answered, and so asks next.',
		check: seatProblem,
		run: (at, ref: SeatRef) =>
			does(at, at.table.game.round.asking, { type: 'answered', seat: seatOf(at, ref) })
	},
	accuses: {
		about: 'The first of these two seats accuses the second.',
		check: (value, seats) =>
			Array.isArray(value) && value.length === 2 ? seatsProblem(value, seats) : 'two seats',
		run: (at, [by, seat]: [SeatRef, SeatRef]) =>
			does(at, seatOf(at, by), { type: 'accuse', seat: seatOf(at, seat) })
	},
	votes: {
		about: 'Everyone but those two says whether they agree, true or false in seat order.',
		check: (value) =>
			Array.isArray(value) && value.every((v) => typeof v === 'boolean')
				? undefined
				: 'a list of true or false',
		run(at, votes: boolean[]) {
			const { accusing, game } = at.table;
			if (!accusing) throw new Error('refused: no one is accused');
			const voters = game.players.flatMap((_, seat) =>
				seat === accusing.by || seat === accusing.seat ? [] : [seat]
			);
			if (votes.length !== voters.length) throw new Error(`${voters.length} seats vote`);
			return voters.reduce(
				(now, by, i) => does(now, by, { type: 'vote', seat: accusing.seat, yes: votes[i] }),
				at
			);
		}
	},
	names: {
		about: 'The one who doesn’t know the place stops the clock and names this one.',
		check: (value) => (typeof value === 'string' && value ? undefined : 'the name of a place'),
		run(at, place: string) {
			const { odd } = at.table.game.round;
			return does(does(at, odd, { type: 'know' }), odd, { type: 'guess', place });
		}
	},
	timeUp: {
		about: 'The clock on the questions runs out.',
		check: flagProblem,
		run(at) {
			const { left } = at.table.game.round.clock;
			return does(withRound(at, { clock: { left, since: 0 } }), 0, { type: 'time' }, left);
		}
	},
	passes: {
		about: 'Once time is up, whoever’s turn it is accuses no one.',
		check: flagProblem,
		run: (at) => does(at, at.table.game.round.finalTurn ?? 0, { type: 'pass' })
	},
	nextRound: {
		about: 'The host starts the next round, at a new place.',
		check: flagProblem,
		run: (at) => does(at, 'host', { type: 'next' })
	}
} satisfies Record<string, PlaceStep>;

const inPlay = (at: Table | undefined): Table => {
	if (!at) throw new Error('this probe needs a cast');
	return at;
};

const setupOf = ({ questions }: PlaceRules, players: string[]) => ({
	players,
	seconds: questions.seconds
});

const PLACE_PROBES = {
	'place.starts': {
		about: 'Whether a table of this size can play.',
		game: false,
		args: { players: { kind: 'players' } },
		run(rules, _at, args) {
			const names = Array.from({ length: args.players as number }, (_, i) => `Player ${i + 1}`);
			return !placeProblem(rules, setupOf(rules, names));
		}
	},
	'place.table': {
		about: 'What everyone at the table sees, and once the round is over, how it ended.',
		game: true,
		args: {},
		run: (rules, at) => placeParty(rules).tableView(inPlay(at).table, 0)
	},
	'place.seat': {
		about: 'What one seat sees: its card, and what it has done.',
		game: true,
		args: { seat: { kind: 'seat' } },
		run: (rules, at, { seat }) =>
			placeParty(rules).seatView(inPlay(at).table, seatOf(inPlay(at), seat as SeatRef), 0)
	},
	'place.winners': {
		about: 'The seats that won the round, once it is over.',
		game: true,
		args: {},
		run(_rules, at) {
			const { game } = inPlay(at).table;
			const winner = placeWinner(game);
			return game.players.flatMap((_, seat) =>
				placeRoleAt(game, seat).alignment === winner ? [seat] : []
			);
		}
	},
	'place.refused': {
		about: 'Why the game refuses a seat’s action ({ "type": ..., ... }); null when it allows it.',
		game: true,
		args: { seat: { kind: 'seat' }, action: { kind: 'any' } },
		run(rules, table, args) {
			const at = inPlay(table);
			const party = placeParty(rules);
			const action = party.parseAction(withPlaces(args.action, placesIn(at)));
			if (!action) throw new Error('not an action of this game');
			const after = party.act(at.table, seatOf(at, args.seat as SeatRef), action, seeded(), 0);
			return typeof after === 'string' ? after : null;
		}
	}
} satisfies Record<string, PlaceProbe>;

type PlaceStepId = keyof typeof PLACE_STEPS;
type PlaceProbeId = keyof typeof PLACE_PROBES;

/** What `parseItemTests` reads the tests of a game of places with. */
export const PLACE_KIT: TestKit<PlaceStepId, PlaceProbeId> = {
	steps: PLACE_STEPS,
	probes: PLACE_PROBES,
	scripts: false
};

/** Every test of `tests`, on the game `rules` describes. */
export const runPlaceTests = (
	rules: PlaceRules,
	tests: ItemTestsFile<PlaceStepId, PlaceProbeId>
): TestResult[] => runTests(tests, () => placeEngine(rules));

const placesIn = (at: Table) => (ref: SeatRef) => seatOf(at, ref);

function placeEngine(rules: PlaceRules): TestEngine<Table, PlaceStepId, PlaceProbeId> {
	return {
		seat: (cast) => ({ rules, table: castTable(rules, cast) }),
		step: (at, { step, value }) => PLACE_STEPS[step].run(at, value as never),
		ask: (at, { probe, args }) => plain(PLACE_PROBES[probe].run(rules, at, args)),
		expected: (value, at) => withPlaces(value, at && placesIn(at))
	};
}

/** A round at the file's first place, with the cast's roles as dealt. */
function castTable(rules: PlaceRules, cast: readonly string[]): PlaceTable {
	const outside = outsideRole(rules).id;
	const unknown = cast.find((id) => !rules.types.some((type) => type.id === id));
	if (unknown !== undefined) throw new Error(`no role ${unknown}`);
	if (cast.filter((id) => id === outside).length !== 1)
		throw new Error(`a table is dealt 1 "${outside}"`);
	const players = SEAT_NAMES.slice(0, cast.length);
	const table = placeParty(rules).start(setupOf(rules, players), players, seeded(), 0);
	const { game } = table;
	const [place] = rules.places;
	let next = 0;
	const role = () => place.roles?.[next++ % place.roles.length] ?? null;
	const roles = cast.map((id) => (id === outside ? null : role()));
	const dealt = { place: place.name, roles, odd: cast.indexOf(outside), asking: 0 };
	return { ...table, game: { ...game, used: [place.name], round: { ...game.round, ...dealt } } };
}
