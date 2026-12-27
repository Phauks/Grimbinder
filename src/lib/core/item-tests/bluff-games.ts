/**
 * The tests of a game of made-up answers (`format.ts`), kept beside its file as a board game's
 * are (M100): what can happen in one, what a check may ask, and how a test plays it. The cast is
 * the roles the seats are dealt, in order, with "guesser" for the one guessing. A seat is its
 * place or one of those ("guesser", or "@guesser" in a free-form value), the first one it fits;
 * answers name seats by place, as the game itself does.
 *
 * Every turn asks the same question, whose true answer is "The truth". A step's move is made by
 * the seat it names, as from their own device, so the game refuses one that isn't theirs to make.
 */
import type { Actor } from '#lib/core/party/types.ts';
import { bluffParty, type BluffAction } from '#lib/core/word-games/bluff-party.ts';
import {
	bluffingRole,
	honestRole,
	usualTurns,
	type BluffRules
} from '#lib/core/word-games/bluff-rules.ts';
import {
	answering,
	bluffProblem,
	bluffRoleAt,
	winners,
	type BluffGame
} from '#lib/core/word-games/bluff.ts';
import { ALL_KINDS } from '#lib/core/word-games/questions.ts';
import type { ArgSpec, ItemTestsFile, TestKit } from './format.ts';
import { runTests, type TestEngine, type TestResult } from './run.ts';
import { SEAT_NAMES } from './table.ts';
import {
	castSeat,
	flagProblem,
	plain,
	seatProblem,
	seeded,
	withPlaces,
	type SeatRef
} from './table-seats.ts';

interface Table {
	rules: BluffRules;
	game: BluffGame;
}

interface BluffStep {
	about: string;
	/** A problem with the value, or nothing when the step can run with it. */
	check(value: unknown, seats: number): string | undefined;
	run(at: Table, value: never): Table;
}

interface BluffProbe {
	about: string;
	/** True when it asks about a game in play, so its test needs a cast. */
	game: boolean;
	args: Record<string, ArgSpec>;
	run(rules: BluffRules, at: Table | undefined, args: Record<string, unknown>): unknown;
}

/** The cast's word for the one guessing. */
export const GUESSER = 'guesser';
const QUESTION = { question: 'What is it?', answer: 'The truth', item: 'Q1', article: 'Truth' };
/** What a test's game asks from: the app has no questions of its own, and each turn needs one. */
const PACKS = [
	{
		id: 'test',
		name: 'Test',
		questions: Array.from({ length: 40 }, (_, i) => ({
			question: `Question ${i + 1}?`,
			answer: `Answer ${i + 1}`
		}))
	}
];

const seatOf = ({ game }: Table, ref: SeatRef): number =>
	castSeat(
		game.players.map((_, seat) => bluffRoleAt(game, seat)?.id ?? GUESSER),
		ref
	);

/** `by` makes `action`; a refusal fails the test, saying why. */
function does(at: Table, by: Actor, action: BluffAction): Table {
	const game = bluffParty(at.rules).act(at.game, by, action, seeded(), 0);
	if (typeof game === 'string') throw new Error(`refused: ${game}`);
	return { ...at, game };
}

const answers = (at: Table, seat: number, text: string): Table =>
	does(at, seat, { type: 'answer', at: at.game.at, text });

/** The turn with the question every turn asks, the true answer in `honest`'s hands. */
const asked = (at: Table, honest: number): Table => ({
	...at,
	game: { ...at.game, turn: { ...at.game.turn, question: QUESTION, honest } }
});

const BLUFF_STEPS = {
	answers: {
		about: 'This seat ("seat") answers this ("text").',
		check(value, seats) {
			const { seat, text } = (value ?? {}) as { seat?: unknown; text?: unknown };
			return seatProblem(seat, seats) ?? (typeof text === 'string' ? undefined : 'a text');
		},
		run: (at, { seat, text }: { seat: SeatRef; text: string }) =>
			answers(at, seatOf(at, seat), text)
	},
	allAnswer: {
		about: 'Everyone still to answer does, those making one up with "Made up 1" and so on by seat.',
		check: flagProblem,
		run: (at) => answering(at.game).reduce((now, seat) => answers(now, seat, `Made up ${seat}`), at)
	},
	picks: {
		about: 'Whoever is guessing picks out this seat’s answer as made up.',
		check: seatProblem,
		run: (at, ref: SeatRef) =>
			does(at, at.game.turn.guesser, { type: 'call', seat: seatOf(at, ref) })
	},
	stops: {
		about: 'Whoever is guessing stops, and keeps what they have.',
		check: flagProblem,
		run: (at) => does(at, at.game.turn.guesser, { type: 'stop' })
	},
	nextTurn: {
		about: 'The next player guesses, and this seat has the true answer.',
		check: seatProblem,
		run(at, ref: SeatRef) {
			const next = does(at, 0, { type: 'next', at: at.game.at });
			const seat = seatOf(next, ref);
			if (seat === next.game.turn.guesser) throw new Error('the one guessing has no answer');
			return asked(next, seat);
		}
	},
	goesOn: {
		about: 'The host goes on without whoever has yet to answer, or guess.',
		check: flagProblem,
		run: (at) => does(at, 'host', { type: 'skip' })
	}
} satisfies Record<string, BluffStep>;

const inPlay = (at: Table | undefined): Table => {
	if (!at) throw new Error('this probe needs a cast');
	return at;
};

const setupOf = (rules: BluffRules, players: string[]) => ({
	players,
	turns: usualTurns(rules, players.length),
	kind: ALL_KINDS,
	packs: PACKS
});

const BLUFF_PROBES = {
	'bluff.starts': {
		about: 'Whether a table of this size can play.',
		game: false,
		args: { players: { kind: 'players' } },
		run(rules, _at, args) {
			const names = Array.from({ length: args.players as number }, (_, i) => `Player ${i + 1}`);
			return !bluffProblem(rules, setupOf(rules, names));
		}
	},
	'bluff.turns': {
		about: 'How many times each player guesses at a table of this size, unless the host says.',
		game: false,
		args: { players: { kind: 'players' } },
		run: (rules, _at, args) => usualTurns(rules, args.players as number)
	},
	'bluff.table': {
		about: 'What everyone at the table sees, and once the turn is over, how it ended.',
		game: true,
		args: {},
		run: (rules, at) => bluffParty(rules).tableView(inPlay(at).game, 0)
	},
	'bluff.seat': {
		about: 'What one seat sees: the true answer, if it may, and what it answered.',
		game: true,
		args: { seat: { kind: 'seat' } },
		run: (rules, at, { seat }) =>
			bluffParty(rules).seatView(inPlay(at).game, seatOf(inPlay(at), seat as SeatRef), 0)
	},
	'bluff.winners': {
		about: 'The seats that won, once everyone has guessed as often as they do.',
		game: true,
		args: {},
		run: (_rules, at) => winners(inPlay(at).game)
	},
	'bluff.refused': {
		about: 'Why the game refuses a seat’s action ({ "type": ..., ... }); null when it allows it.',
		game: true,
		args: { seat: { kind: 'seat' }, action: { kind: 'any' } },
		run(rules, table, args) {
			const at = inPlay(table);
			const party = bluffParty(rules);
			const action = party.parseAction(withPlaces(args.action, placesIn(at)));
			if (!action) throw new Error('not an action of this game');
			const after = party.act(at.game, seatOf(at, args.seat as SeatRef), action, seeded(), 0);
			return typeof after === 'string' ? after : null;
		}
	}
} satisfies Record<string, BluffProbe>;

export type BluffStepId = keyof typeof BLUFF_STEPS;
type BluffProbeId = keyof typeof BLUFF_PROBES;

/** What `parseItemTests` reads the tests of a game of made-up answers with. */
export const BLUFF_KIT: TestKit<BluffStepId, BluffProbeId> = {
	steps: BLUFF_STEPS,
	probes: BLUFF_PROBES,
	scripts: false
};

/** Every test of `tests`, on the game `rules` describes. */
export const runBluffTests = (
	rules: BluffRules,
	tests: ItemTestsFile<BluffStepId, BluffProbeId>
): TestResult[] => runTests(tests, () => bluffEngine(rules));

const placesIn = (at: Table) => (ref: SeatRef) => seatOf(at, ref);

function bluffEngine(rules: BluffRules): TestEngine<Table, BluffStepId, BluffProbeId> {
	return {
		seat: (cast) => castTable(rules, cast),
		step: (at, { step, value }) => BLUFF_STEPS[step].run(at, value as never),
		ask: (at, { probe, args }) => plain(BLUFF_PROBES[probe].run(rules, at, args)),
		expected: (value, at) => withPlaces(value, at && placesIn(at))
	};
}

/** The turn of the cast's guesser, with the cast's roles as dealt. */
function castTable(rules: BluffRules, cast: readonly string[]): Table {
	const honest = honestRole(rules).id;
	const known = [GUESSER, honest, bluffingRole(rules).id];
	const unknown = cast.find((id) => !known.includes(id));
	if (unknown !== undefined) throw new Error(`no role ${unknown}`);
	for (const one of [GUESSER, honest])
		if (cast.filter((id) => id === one).length !== 1) throw new Error(`a turn has 1 "${one}"`);
	const players = SEAT_NAMES.slice(0, cast.length);
	const game = bluffParty(rules).start(setupOf(rules, players), players, seeded(), 0);
	const guesser = cast.indexOf(GUESSER);
	const order = cast.flatMap((_, seat) => (seat === guesser ? [] : [seat]));
	const dealt = { ...game, turn: { ...game.turn, guesser, order } };
	return asked({ rules, game: dealt }, cast.indexOf(honest));
}
