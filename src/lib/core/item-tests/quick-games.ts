/**
 * The tests of a quick guessing game (`format.ts`), kept beside its file as a board game's are
 * (M100): what can happen in one, what a check may ask, and how a test plays it. No one has a
 * role, so the cast is "player" for each seat, and a seat is its place.
 *
 * The words are "Word 1", "Word 2" and so on, shown in that order, and the first seat guesses
 * first. A step's move is made by the guesser or, where only the others may, by the next seat,
 * as from their own device. No time passes between steps.
 */
import type { Actor } from '#lib/core/party/types.ts';
import { quickParty, type QuickAction } from '#lib/core/word-games/quick-party.ts';
import type { QuickRules } from '#lib/core/data/ruleset/read-quick.ts';
import { quickProblem, type QuickGame } from '#lib/core/word-games/quick.ts';
import { OWN_WORDS } from '#lib/core/word-games/table.ts';
import type { ArgSpec, ItemTestsFile, TestKit } from './format.ts';
import { runTests, type TestEngine, type TestResult } from './run.ts';
import { SEAT_NAMES } from './table.ts';
import { castSeat, flagProblem, plain, withPlaces } from './table-seats.ts';

interface Table {
	rules: QuickRules;
	game: QuickGame;
}

interface QuickStep {
	about: string;
	/** A problem with the value, or nothing when the step can run with it. */
	check(value: unknown, seats: number): string | undefined;
	run(at: Table, value: never): Table;
}

interface QuickProbe {
	about: string;
	/** True when it asks about a game in play, so its test needs a cast. */
	game: boolean;
	args: Record<string, ArgSpec>;
	run(rules: QuickRules, at: Table | undefined, args: Record<string, unknown>): unknown;
}

/** The cast's word for every seat. */
export const PLAYER = 'player';
/** Always the first word left, so they show in order. */
const first = () => 0;
const ownWords = Array.from({ length: 40 }, (_, i) => `Word ${i + 1}`);

/** `by` makes `action`; a refusal fails the test, saying why. */
function does(at: Table, by: Actor, action: QuickAction, now = 0): Table {
	const game = quickParty(at.rules).act(at.game, by, action, first, now);
	if (typeof game === 'string') throw new Error(`refused: ${game}`);
	return { ...at, game };
}

const guesserOf = ({ game }: Table): number => game.turn.seat;
/** Someone who sees the word: the seat after the guesser's. */
const otherOf = (at: Table): number => (guesserOf(at) + 1) % at.game.players.length;

const wordAt = ({ game }: Table) => game.turn.words.length;

const QUICK_STEPS = {
	ready: {
		about: 'The guesser is ready: the clock starts, and everyone else sees the first word.',
		check: flagProblem,
		run: (at) => does(at, guesserOf(at), { type: 'start' })
	},
	got: {
		about: 'The guesser says the word, and someone who sees it marks it.',
		check: flagProblem,
		run: (at) => does(at, otherOf(at), { type: 'mark', at: wordAt(at), got: true })
	},
	passes: {
		about: 'The guesser passes the word.',
		check: flagProblem,
		run: (at) => does(at, guesserOf(at), { type: 'mark', at: wordAt(at), got: false })
	},
	timeUp: {
		about: 'The clock on the turn runs out.',
		check: flagProblem,
		run: (at) => does(at, otherOf(at), { type: 'time' }, at.game.seconds * 1000)
	},
	marks: {
		about: 'Once the turn is over, one of its words (the first is 0) is marked the other way.',
		check: (value) => (Number.isInteger(value) && (value as number) >= 0 ? undefined : 'a place'),
		run: (at, word: number) => does(at, otherOf(at), { type: 'remark', at: word })
	},
	nextTurn: {
		about: 'On to the next guesser, or to the end of the round.',
		check: flagProblem,
		run: (at) => does(at, otherOf(at), { type: 'next', turn: guesserOf(at) })
	},
	goesOn: {
		about: 'The host goes on without the guesser, or ends the turn early.',
		check: flagProblem,
		run: (at) => does(at, 'host', { type: 'skip' })
	},
	nextRound: {
		about: 'The host starts another round, the points kept.',
		check: flagProblem,
		run: (at) => does(at, 'host', { type: 'round' })
	}
} satisfies Record<string, QuickStep>;

const inPlay = (at: Table | undefined): Table => {
	if (!at) throw new Error('this probe needs a cast');
	return at;
};

const setupOf = ({ turns }: QuickRules, players: string[]) => ({
	players,
	seconds: turns.seconds,
	list: OWN_WORDS,
	ownWords
});

const QUICK_PROBES = {
	'quick.starts': {
		about: 'Whether a table of this size can play.',
		game: false,
		args: { players: { kind: 'players' } },
		run(rules, _at, args) {
			const names = Array.from({ length: args.players as number }, (_, i) => `Player ${i + 1}`);
			return !quickProblem(rules, setupOf(rules, names));
		}
	},
	'quick.table': {
		about: 'What everyone at the table sees: whose turn it is, the clock and the points.',
		game: true,
		args: {},
		run: (rules, at) => quickParty(rules).tableView(inPlay(at).game, 0)
	},
	'quick.seat': {
		about: 'What one seat sees: the word, unless it is guessing.',
		game: true,
		args: { seat: { kind: 'seat' } },
		run: (rules, at, { seat }) => quickParty(rules).seatView(inPlay(at).game, seat as number, 0)
	},
	'quick.refused': {
		about: 'Why the game refuses a seat’s action ({ "type": ..., ... }); null when it allows it.',
		game: true,
		args: { seat: { kind: 'seat' }, action: { kind: 'any' } },
		run(rules, at, { seat, action: raw }) {
			const party = quickParty(rules);
			const action = party.parseAction(raw);
			if (!action) throw new Error('not an action of this game');
			const after = party.act(inPlay(at).game, seat as number, action, first, 0);
			return typeof after === 'string' ? after : null;
		}
	}
} satisfies Record<string, QuickProbe>;

export type QuickStepId = keyof typeof QUICK_STEPS;
type QuickProbeId = keyof typeof QUICK_PROBES;

/** What `parseItemTests` reads the tests of a quick guessing game with. */
export const QUICK_KIT: TestKit<QuickStepId, QuickProbeId> = {
	steps: QUICK_STEPS,
	probes: QUICK_PROBES,
	scripts: false
};

/** Every test of `tests`, on the game `rules` describes. */
export const runQuickTests = (
	rules: QuickRules,
	tests: ItemTestsFile<QuickStepId, QuickProbeId>
): TestResult[] => runTests(tests, () => quickEngine(rules));

function quickEngine(rules: QuickRules): TestEngine<Table, QuickStepId, QuickProbeId> {
	return {
		seat(cast) {
			const unknown = cast.find((id) => id !== PLAYER);
			if (unknown !== undefined) throw new Error(`no role ${unknown}`);
			const names = SEAT_NAMES.slice(0, cast.length);
			return { rules, game: quickParty(rules).start(setupOf(rules, names), names, first, 0) };
		},
		step: (at, { step, value }) => QUICK_STEPS[step].run(at, value as never),
		ask: (at, { probe, args }) => plain(QUICK_PROBES[probe].run(rules, at, args)),
		expected: (value, at) =>
			withPlaces(
				value,
				at &&
					((ref) =>
						castSeat(
							at.game.players.map(() => PLAYER),
							ref
						))
			)
	};
}
