/**
 * The tests of a secret word game of questions (`format.ts`), kept beside its file as a board
 * game's are (M100): what can happen in one, what a check may ask, and how a test plays it. The
 * cast is the roles the seats are dealt, in order, with "answerer" for the player who answers
 * where they have no role; elsewhere the first seat that may answers, unless a step says who. A
 * seat is its place or a role ("seer", or "@seer" in a free-form value), the first one dealt it;
 * answers name seats by place, as the game itself does.
 *
 * The word is "apple". A step's move is made by the seat it names, as from their own device, so
 * the game refuses one that isn't theirs to make. No time passes between steps.
 */
import type { Actor } from '#lib/core/party/types.ts';
import { askParty, type AskAction, type AskTable } from '#lib/core/word-games/ask-party.ts';
import {
	askRest,
	askRole,
	dealtOf,
	type AskRole,
	type AskRules
} from '#lib/core/word-games/ask-rules.ts';
import {
	allLooked,
	askProblem,
	askWinner,
	namers,
	sideAt,
	type Answer,
	type AskRound
} from '#lib/core/word-games/ask.ts';
import { OWN_WORDS } from '#lib/core/word-games/table.ts';
import type { ArgSpec, ItemTestsFile, TestKit } from './format.ts';
import { runTests, type TestEngine, type TestResult } from './run.ts';
import { SEAT_NAMES } from './table.ts';
import {
	castSeat,
	eachSeatProblem,
	flagProblem,
	givenBy,
	plain,
	seatProblem,
	seeded,
	withPlaces,
	yesNoProblem,
	type SeatRef
} from './table-seats.ts';

interface Table {
	rules: AskRules;
	table: AskTable;
}

interface AskStep {
	about: string;
	/** A problem with the value, or nothing when the step can run with it. */
	check(value: unknown, seats: number): string | undefined;
	run(at: Table, value: never): Table;
}

interface AskProbe {
	about: string;
	/** True when it asks about a game in play, so its test needs a cast. */
	game: boolean;
	args: Record<string, ArgSpec>;
	run(rules: AskRules, at: Table | undefined, args: Record<string, unknown>): unknown;
}

const WORD = 'apple';
/** The cast's word for a player who answers and has no role. */
export const ANSWERER = 'answerer';
export const ANSWERS = ['yes', 'no', 'maybe', 'soClose'] as const satisfies Answer[];

const seatOf = ({ table }: Table, ref: SeatRef): number =>
	castSeat(
		table.game.round.roles.map((role) => role ?? ANSWERER),
		ref
	);

/** `by` makes `action`; a refusal fails the test, saying why. */
function does(at: Table, by: Actor, action: AskAction, now = 0): Table {
	const table = askParty(at.rules).act(at.table, by, action, seeded(), now);
	if (typeof table === 'string') throw new Error(`refused: ${table}`);
	return { ...at, table };
}

const withRound = (at: Table, round: Partial<AskRound>): Table => ({
	...at,
	table: { ...at.table, game: { ...at.table.game, round: { ...at.table.game.round, ...round } } }
});

const phaseIs = (at: Table, phase: AskRound['phase']) => {
	if (at.table.game.round.phase !== phase) throw new Error('refused: phase');
};

/** Whether this seat may be the one who answers, where that player has a role too. */
const mayAnswer = (rules: AskRules, role: string): boolean => !askRole(rules, role).neverAnswers;

/** Each of `seats` in turn makes its own move, from a list for every seat. */
const each = <T>(
	at: Table,
	seats: readonly number[],
	list: readonly (T | null)[],
	action: (value: T) => AskAction
): Table => givenBy(list, seats).reduce((now, [by, one]) => does(now, by, action(one)), at);

const ASK_STEPS = {
	answerer: {
		about: 'This seat is the one who answers, where that player has a role too.',
		check: seatProblem,
		run(at, ref: SeatRef) {
			phaseIs(at, 'deal');
			const answerer = seatOf(at, ref);
			const role = at.table.game.round.roles[answerer];
			if (!at.rules.questions.answerer.hasRole) throw new Error('the cast says who answers');
			if (!role || !mayAnswer(at.rules, role)) throw new Error('this seat never answers');
			return withRound(at, { answerer });
		}
	},
	looked: {
		about: 'Everyone has looked at their card, so the questions begin.',
		check: flagProblem,
		run(at) {
			phaseIs(at, 'deal');
			return { ...at, table: { ...at.table, game: allLooked(at.table.game) } };
		}
	},
	left: {
		about: 'How many Yes and No answers are left.',
		check: (value) =>
			Number.isInteger(value) && (value as number) > 0 ? undefined : 'a number above 0',
		run(at, yesNo: number) {
			const { answers } = at.table.game.round;
			if (!answers) throw new Error('this game doesn’t count its answers');
			return withRound(at, { answers: { ...answers, yesNo } });
		}
	},
	answers: {
		about: 'The counted answers given, in turn: "yes", "no", "maybe" or "soClose".',
		check: (value) =>
			Array.isArray(value) && value.length > 0 && value.every((v: Answer) => ANSWERS.includes(v))
				? undefined
				: 'a list of "yes", "no", "maybe" or "soClose"',
		run: (at, answers: Answer[]) =>
			answers.reduce(
				(now, answer) => does(now, now.table.game.round.answerer, { type: 'answer', answer }),
				at
			)
	},
	found: {
		about: 'The word is found: by this seat where that counts, else true.',
		check: (value, seats) => (value === true ? undefined : seatProblem(value, seats)),
		run: (at, ref: SeatRef | true) =>
			does(at, at.table.game.round.answerer, {
				type: 'found',
				...(ref === true ? {} : { seat: seatOf(at, ref) })
			})
	},
	timeUp: {
		about: 'The clock on the questions runs out.',
		check: flagProblem,
		run(at) {
			const { clock } = at.table.game.round;
			const running = withRound(at, { clock: { left: clock.left, since: 0 } });
			return does(running, 0, { type: 'time' }, clock.left);
		}
	},
	judged: {
		about:
			'Everyone but whoever found the word says whether it is them: true or false in seat order, null for the finder.',
		check: (value, seats) => eachSeatProblem(value, seats, yesNoProblem),
		run(at, votes: (boolean | null)[]) {
			phaseIs(at, 'finder');
			const { round, players } = at.table.game;
			const seats = players.flatMap((_, seat) => (seat === round.finder ? [] : [seat]));
			return each(at, seats, votes, (yes) => ({ type: 'judge', yes }));
		}
	},
	votes: {
		about:
			'Everyone who names someone does, at once: whom each names, in seat order, null for a seat that names no one.',
		check: (value, seats) => eachSeatProblem(value, seats, (v) => seatProblem(v, seats)),
		run(at, votes: (SeatRef | null)[]) {
			phaseIs(at, 'name');
			return each(at, namers(at.table.game), votes, (ref) => ({
				type: 'vote',
				seat: seatOf(at, ref)
			}));
		}
	},
	decides: {
		about: 'Whoever found the word decides a tie, for this seat.',
		check: seatProblem,
		run(at, ref: SeatRef) {
			if (!at.table.tied) throw new Error('refused: no tie');
			return does(at, at.table.game.round.finder!, { type: 'vote', seat: seatOf(at, ref) });
		}
	},
	nextRound: {
		about: 'The host starts the next round, with a new word and roles.',
		check: flagProblem,
		run: (at) => does(at, 'host', { type: 'next' })
	}
} satisfies Record<string, AskStep>;

const inPlay = (at: Table | undefined): Table => {
	if (!at) throw new Error('this probe needs a cast');
	return at;
};

const setupOf = (rules: AskRules, players: string[]) => ({
	players,
	list: OWN_WORDS,
	ownWords: [WORD],
	seconds: rules.questions.seconds
});

const ASK_PROBES = {
	'ask.deal': {
		about: 'How many of each role a table of this size is dealt; null for one that can’t start.',
		game: false,
		args: { players: { kind: 'players' } },
		run(rules, _at, args) {
			const players = args.players as number;
			const names = Array.from({ length: players }, (_, i) => `Player ${i + 1}`);
			if (askProblem(rules, setupOf(rules, names))) return null;
			const dealt = dealtOf(rules, players);
			const others = dealt.reduce((sum, [, count]) => sum + count, 0);
			const rest = players - others - (rules.questions.answerer.hasRole ? 0 : 1);
			return Object.fromEntries([[askRest(rules).id, rest], ...dealt]);
		}
	},
	'ask.table': {
		about: 'What everyone at the table sees, and once the round is over, how it ended.',
		game: true,
		args: {},
		run: (rules, at) => askParty(rules).tableView(inPlay(at).table, 0)
	},
	'ask.seat': {
		about: 'What one seat sees: its card, and what it has done.',
		game: true,
		args: { seat: { kind: 'seat' } },
		run: (rules, at, { seat }) =>
			askParty(rules).seatView(inPlay(at).table, seatOf(inPlay(at), seat as SeatRef), 0)
	},
	'ask.winners': {
		about: 'The seats that won the round, once it is over.',
		game: true,
		args: {},
		run(_rules, at) {
			const { game } = inPlay(at).table;
			const winner = askWinner(game);
			return game.players.flatMap((_, seat) =>
				winner !== undefined && sideAt(game, seat) === winner ? [seat] : []
			);
		}
	},
	'ask.refused': {
		about: 'Why the game refuses a seat’s action ({ "type": ..., ... }); null when it allows it.',
		game: true,
		args: { seat: { kind: 'seat' }, action: { kind: 'any' } },
		run(rules, table, args) {
			const at = inPlay(table);
			const party = askParty(rules);
			const action = party.parseAction(withPlaces(args.action, placesIn(at)));
			if (!action) throw new Error('not an action of this game');
			const after = party.act(at.table, seatOf(at, args.seat as SeatRef), action, seeded(), 0);
			return typeof after === 'string' ? after : null;
		}
	}
} satisfies Record<string, AskProbe>;

export type AskStepId = keyof typeof ASK_STEPS;
type AskProbeId = keyof typeof ASK_PROBES;

/** What `parseItemTests` reads the tests of a game of questions with. */
export const ASK_KIT: TestKit<AskStepId, AskProbeId> = {
	steps: ASK_STEPS,
	probes: ASK_PROBES,
	scripts: false
};

/** Every test of `tests`, on the game `rules` describes. */
export const runAskTests = (
	rules: AskRules,
	tests: ItemTestsFile<AskStepId, AskProbeId>
): TestResult[] => runTests(tests, () => askEngine(rules));

const placesIn = (at: Table) => (ref: SeatRef) => seatOf(at, ref);

function askEngine(rules: AskRules): TestEngine<Table, AskStepId, AskProbeId> {
	return {
		seat: (cast) => ({ rules, table: castTable(rules, cast) }),
		step: (at, { step, value }) => ASK_STEPS[step].run(at, value as never),
		ask: (at, { probe, args }) => plain(ASK_PROBES[probe].run(rules, at, args)),
		expected: (value, at) => withPlaces(value, at && placesIn(at))
	};
}

/** A round with the cast's roles as dealt, which must be the ones a table this size is dealt. */
function castTable(rules: AskRules, cast: readonly string[]): AskTable {
	const { hasRole } = rules.questions.answerer;
	const roles = cast.map((role) => (role === ANSWERER ? null : role));
	const played = roles.flatMap((id): AskRole[] => (id === null ? [] : [askRole(rules, id)]));
	if (cast.length - played.length !== (hasRole ? 0 : 1))
		throw new Error(hasRole ? 'whoever answers has a role' : 'one player answers');
	for (const [id, count] of dealtOf(rules, cast.length)) {
		if (played.filter((role) => role.id === id).length !== count)
			throw new Error(`a table of ${cast.length} is dealt ${count} "${id}"`);
	}
	const players = SEAT_NAMES.slice(0, cast.length);
	const table = askParty(rules).start(setupOf(rules, players), players, seeded(), 0);
	const answerer = roles.findIndex((role) => role === null || (hasRole && mayAnswer(rules, role)));
	const { game } = table;
	return { ...table, game: { ...game, round: { ...game.round, roles, answerer } } };
}
