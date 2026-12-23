/**
 * The tests of a secret word game (`format.ts`), kept beside its file as a board game's are
 * (M100): what can happen in one, what a check may ask, and how a test plays it. The cast is the
 * roles the seats are dealt, in order, with "master" for the player who writes the word. A seat
 * is its place or a role ("undercover", or "@undercover" in a free-form value), the first one
 * dealt it; answers name seats by place, as the game itself does.
 *
 * The first seat that may gives the first clue, and the word is "apple" and the near word "pear",
 * unless a test says otherwise. A step's move is made by the seat it names, as from their own
 * device, so the game refuses one that isn't theirs to make.
 */
import { isObject } from '#lib/core/data/validate.ts';
import type { Actor } from '#lib/core/party/types.ts';
import { clueParty, type ClueAction, type ClueTable } from '#lib/core/word-games/clues-party.ts';
import {
	allSeen,
	clueTurn,
	MASTER,
	roleAt,
	roundWinners,
	setupProblem,
	stillIn,
	voted,
	type ClueRound,
	type ClueSetup
} from '#lib/core/word-games/clues.ts';
import {
	oddRoles,
	restOf,
	roleOf,
	roundChoices,
	type WordRules
} from '#lib/core/word-games/rules.ts';
import { OWN_WORDS } from '#lib/core/word-games/table.ts';
import type { ArgSpec, ItemTestsFile, TestKit } from './format.ts';
import { runTests, type TestEngine, type TestResult } from './run.ts';
import { SEAT_NAMES } from './table.ts';
import {
	castSeat,
	flagProblem,
	isText,
	plain,
	seatProblem,
	seeded,
	withPlaces,
	type SeatRef
} from './table-seats.ts';

interface Table {
	rules: WordRules;
	table: ClueTable;
}

interface WordStep {
	about: string;
	/** A problem with the value, or nothing when the step can run with it. */
	check(value: unknown, seats: number): string | undefined;
	run(at: Table, value: never): Table;
}

interface WordProbe {
	about: string;
	/** True when it asks about a game in play, so its test needs a cast. */
	game: boolean;
	args: Record<string, ArgSpec>;
	run(rules: WordRules, at: Table | undefined, args: Record<string, unknown>): unknown;
}

const WORD = 'apple';
const NEAR = 'pear';
/** A line across the drawing, for a clue whose shape the test doesn't care about. */
const LINE = [0, 0, 0.5, 1, 1, 0.5];

const seatOf = ({ table }: Table, ref: SeatRef): number =>
	castSeat(
		table.game.round.roles.map((role) => role ?? MASTER),
		ref
	);

/** `by` makes `action`; a refusal fails the test, saying why. */
function does(at: Table, by: Actor, action: ClueAction): Table {
	const table = clueParty(at.rules).act(at.table, by, action, seeded(), 0);
	if (typeof table === 'string') throw new Error(`refused: ${table}`);
	return { ...at, table };
}

const withGame = (at: Table, game: ClueTable['game']): Table => ({
	...at,
	table: { ...at.table, game }
});

const withRound = (at: Table, round: Partial<ClueRound>): Table =>
	withGame(at, { ...at.table.game, round: { ...at.table.game.round, ...round } });

const phaseIs = (at: Table, phase: ClueRound['phase']) => {
	if (at.table.game.round.phase !== phase) throw new Error('refused: phase');
};

const textProblem = (value: unknown) => (isText(value) ? undefined : 'a word');

const WORD_STEPS = {
	rounds: {
		about: 'How many times round the table the clues go before a vote.',
		check: (value) => (Number.isInteger(value) ? undefined : 'a number'),
		run(at, rounds: number) {
			if (!roundChoices(at.rules).includes(rounds)) throw new Error('not a choice of this game');
			return withGame(at, { ...at.table.game, rounds });
		}
	},
	grid: {
		about: 'Everyone sees these words, the secret one ("apple") among them.',
		check: (value) =>
			Array.isArray(value) && value.length > 1 && value.every(isText)
				? undefined
				: 'a list of words',
		run(at, grid: string[]) {
			if (!at.rules.word.grid) throw new Error('this game has no word grid');
			return withRound(at, { grid });
		}
	},
	opens: {
		about: 'This seat gives the first clue.',
		check: seatProblem,
		run(at, ref: SeatRef) {
			const first = seatOf(at, ref);
			const role = roleAt(at.table.game, first);
			if (!role || role.notFirst) throw new Error('this seat never gives the first clue');
			return withRound(at, { first });
		}
	},
	points: {
		about: 'The points each seat has from earlier rounds, in seat order.',
		check: (value, seats) =>
			Array.isArray(value) && value.length === seats && value.every(Number.isInteger)
				? undefined
				: 'one number for each seat',
		run: (at, points: number[]) => withGame(at, { ...at.table.game, points })
	},
	writes: {
		about: 'The player who writes the word writes this one.',
		check: textProblem,
		run: (at, word: string) =>
			does(at, seatOf(at, MASTER), { type: 'word', category: 'Things', word })
	},
	looked: {
		about: 'Everyone has looked at their card, so the clues begin.',
		check: flagProblem,
		run(at) {
			phaseIs(at, 'deal');
			return withGame(at, allSeen(at.table.game));
		}
	},
	clues: {
		about: 'The next clues are given, this many, or "all" until the vote.',
		check: (value) =>
			value === 'all' || (Number.isInteger(value) && (value as number) > 0)
				? undefined
				: 'a number above 0, or "all"',
		run(at, count: number | 'all') {
			phaseIs(at, 'clues');
			const clue: ClueAction =
				at.rules.clues.by === 'draw' ? { type: 'line', points: LINE } : { type: 'said' };
			let next = at;
			for (let given = 0; given !== count; given++) {
				const turn = clueTurn(next.table.game);
				if (!turn && count === 'all') break;
				if (!turn) throw new Error(`refused: only ${given} clues before the vote`);
				next = does(next, turn.seat, clue);
			}
			return next;
		}
	},
	votes: {
		about:
			'Everyone votes at once: whom each votes for, in seat order, null for a seat with no vote (out, or writing the word).',
		check: (value, seats) =>
			Array.isArray(value) && value.length === seats
				? value.map((v) => (v === null ? undefined : seatProblem(v, seats))).find(Boolean)
				: 'a seat or null for each seat',
		run(at, votes: (SeatRef | null)[]) {
			const voters = stillIn(at.table.game);
			const wrong = votes.findIndex((vote, seat) => (vote !== null) !== voters.includes(seat));
			if (wrong >= 0)
				throw new Error(`seat ${wrong} ${votes[wrong] === null ? 'has a vote' : 'has no vote'}`);
			return votes.reduce<Table>(
				(now, vote, by) =>
					vote === null ? now : does(now, by, { type: 'vote', seat: seatOf(at, vote) }),
				at
			);
		}
	},
	votedFor: {
		about: 'The seat the table votes for, or null when it ties.',
		check: (value, seats) => (value === null ? undefined : seatProblem(value, seats)),
		run(at, ref: SeatRef | null) {
			phaseIs(at, 'vote');
			const seat = ref === null ? null : seatOf(at, ref);
			if (seat !== null && !stillIn(at.table.game).includes(seat)) throw new Error('refused: vote');
			return withGame(at, voted(at.table.game, seat));
		}
	},
	guesses: {
		about: 'The player voted for guesses this is the word.',
		check: textProblem,
		run: (at, word: string) => does(at, votedSeat(at), { type: 'guess', word })
	},
	marked: {
		about: 'Whether the others say a guess, not the word letter for letter, was right.',
		check: (value) => (typeof value === 'boolean' ? undefined : 'true or false'),
		run(at, right: boolean) {
			const { round } = at.table.game;
			const other = stillIn(at.table.game).find((seat) => seat !== round.voted)!;
			return does(at, round.master ?? other, { type: 'mark', right });
		}
	},
	goesOn: {
		about: 'On from a vote that ended nothing, to the next clues.',
		check: flagProblem,
		run: (at) => does(at, 'host', { type: 'on', at: at.table.game.round.turn })
	},
	nextRound: {
		about: 'The host starts the next round, with new words and roles.',
		check: flagProblem,
		run: (at) => does(at, 'host', { type: 'next' })
	}
} satisfies Record<string, WordStep>;

function votedSeat(at: Table): number {
	const { voted: seat } = at.table.game.round;
	if (typeof seat !== 'number') throw new Error('refused: phase');
	return seat;
}

const inPlay = (at: Table | undefined): Table => {
	if (!at) throw new Error('this probe needs a cast');
	return at;
};

const names = (players: number) => Array.from({ length: players }, (_, i) => `Player ${i + 1}`);

const setupOf = (
	rules: WordRules,
	players: string[],
	counts: ClueSetup['counts'],
	list: string
) => ({
	players,
	rounds: rules.clues.rounds?.first ?? 1,
	counts,
	list,
	ownWords: [WORD, NEAR]
});

const WORD_PROBES = {
	'word.deal': {
		about:
			'How many of each role a table of this size is dealt, with these counts ({ role: how many }) and maybe a player who writes the word; null for one that can’t start.',
		game: false,
		args: {
			players: { kind: 'players' },
			counts: { kind: 'any', optional: true },
			writer: { kind: 'boolean', optional: true }
		},
		run(rules, _at, { players, counts = {}, writer = false }) {
			if (!isObject(counts)) throw new Error('counts: { role: how many }');
			knownRoles(rules, Object.keys(counts));
			const chosen = counts as Record<string, number>;
			const list = writer ? MASTER : OWN_WORDS;
			if (setupProblem(rules, setupOf(rules, names(players as number), chosen, list))) return null;
			const odd = oddRoles(rules).map(({ id, count }): [string, number] => [
				id,
				count ? (chosen[id] ?? count.first) : 1
			]);
			const others = odd.reduce((sum, [, count]) => sum + count, writer ? 1 : 0);
			const dealt: [string, number][] = [[restOf(rules).id, (players as number) - others], ...odd];
			return Object.fromEntries(dealt.filter(([, count]) => count > 0));
		}
	},
	'word.table': {
		about: 'What everyone at the table sees, and once the round is over, who won.',
		game: true,
		args: {},
		run: (rules, at) => clueParty(rules).tableView(inPlay(at).table, 0)
	},
	'word.seat': {
		about: 'What one seat sees: its card, and what it has done.',
		game: true,
		args: { seat: { kind: 'seat' } },
		run: (rules, at, { seat }) =>
			clueParty(rules).seatView(inPlay(at).table, seatOf(inPlay(at), seat as SeatRef), 0)
	},
	'word.winners': {
		about: 'The seats that won the round, once it is over.',
		game: true,
		args: {},
		run: (_rules, at) => roundWinners(inPlay(at).table.game)
	},
	'word.refused': {
		about: 'Why the game refuses a seat’s action ({ "type": ..., ... }); null when it allows it.',
		game: true,
		args: { seat: { kind: 'seat' }, action: { kind: 'any' } },
		run(rules, table, args) {
			const at = inPlay(table);
			const party = clueParty(rules);
			const action = party.parseAction(withPlaces(args.action, placesIn(at)));
			if (!action) throw new Error('not an action of this game');
			const after = party.act(at.table, seatOf(at, args.seat as SeatRef), action, seeded(), 0);
			return typeof after === 'string' ? after : null;
		}
	}
} satisfies Record<string, WordProbe>;

export type WordStepId = keyof typeof WORD_STEPS;
type WordProbeId = keyof typeof WORD_PROBES;

/** What `parseItemTests` reads a secret word game's tests with. */
export const WORD_KIT: TestKit<WordStepId, WordProbeId> = {
	steps: WORD_STEPS,
	probes: WORD_PROBES,
	scripts: false
};

/** Every test of `tests`, on the game `rules` describes. */
export const runWordTests = (
	rules: WordRules,
	tests: ItemTestsFile<WordStepId, WordProbeId>
): TestResult[] => runTests(tests, () => wordEngine(rules));

const placesIn = (at: Table) => (ref: SeatRef) => seatOf(at, ref);

function wordEngine(rules: WordRules): TestEngine<Table, WordStepId, WordProbeId> {
	return {
		seat: (cast) => ({ rules, table: castTable(rules, cast) }),
		step: (at, { step, value }) => WORD_STEPS[step].run(at, value as never),
		ask: (at, { probe, args }) => plain(WORD_PROBES[probe].run(rules, at, args)),
		expected: (value, at) => withPlaces(value, at && placesIn(at))
	};
}

function knownRoles(rules: WordRules, roles: readonly string[]) {
	const unknown = roles.find((role) => !rules.types.some((type) => type.id === role));
	if (unknown) throw new Error(`no role "${unknown}" in this game`);
}

/** A round with the cast's roles as dealt, which must be ones the host may deal. */
function castTable(rules: WordRules, cast: readonly string[]): ClueTable {
	const master = cast.indexOf(MASTER);
	const roles = cast.map((role) => (role === MASTER ? null : role));
	const played = roles.filter((role) => role !== null);
	knownRoles(rules, played);
	if (cast.length - played.length > 1) throw new Error('one player writes the word');
	const of = (id: string) => played.filter((role) => role === id).length;
	const odd = oddRoles(rules);
	const wrong = odd.find(({ id, count }) => !count && of(id) !== 1);
	if (wrong) throw new Error(`the game deals one "${wrong.id}"`);
	const counts = Object.fromEntries(odd.filter((r) => r.count).map(({ id }) => [id, of(id)]));
	const list = master < 0 ? OWN_WORDS : MASTER;
	const players = SEAT_NAMES.slice(0, cast.length);
	const table = clueParty(rules).start(setupOf(rules, players, counts, list), players, seeded(), 0);
	const { round, ...game } = table.game;
	const near = odd.some(({ id, card }) => card === 'near' && of(id) > 0);
	return {
		...table,
		game: {
			...game,
			round: {
				...round,
				roles,
				...(master < 0 ? { word: WORD, ...(near ? { near: NEAR } : {}) } : { master }),
				first: roles.findIndex((role) => role !== null && !roleOf(rules, role).notFirst)
			}
		}
	};
}
