/**
 * The tests of a game of elections (`format.ts`), kept beside its file as a board game's are
 * (M100): what can happen in one, what a check may ask, and how a test plays it. The cast is the
 * seats' roles in order; seat 0 leads the first round. A seat is its place or a role ("merlin",
 * or "@merlin" in a free-form value), the first one cast with it, and answers name seats by
 * place, as the game itself does.
 */
import { isObject } from '#lib/core/data/validate.ts';
import {
	act,
	seatView,
	startGame,
	startProblem,
	tableView,
	waitingOn,
	type Action,
	type ElectionGame,
	type Random
} from '#lib/core/elections/game.ts';
import { parseAction } from '#lib/core/elections/party.ts';
import { cardsOf, questsAt, trackPowers, type ElectionRules } from '#lib/core/elections/rules.ts';
import type { ArgSpec, ItemTestsFile, TestKit } from './format.ts';
import { runTests, type TestEngine, type TestResult } from './run.ts';
import { SEAT_NAMES } from './table.ts';

/** The game so far, with what its deck is shuffled by. */
interface Table {
	game: ElectionGame;
	random: Random;
}

type SeatRef = number | string;

interface ElectionStep {
	about: string;
	/** A problem with the value, or nothing when the step can run with it. */
	check(value: unknown, seats: number): string | undefined;
	run(at: Table, value: never): Table;
}

interface ElectionProbe {
	about: string;
	/** True when it asks about a game in play, so its test needs a cast. */
	game: boolean;
	args: Record<string, ArgSpec>;
	run(rules: ElectionRules, at: Table | undefined, args: Record<string, unknown>): unknown;
}

const isText = (value: unknown): value is string => typeof value === 'string' && value !== '';

const seatProblem = (value: unknown, seats: number): string | undefined =>
	isText(value) || (Number.isInteger(value) && (value as number) >= 0 && (value as number) < seats)
		? undefined
		: 'a seat: its place in the cast (0 is the first) or a role in the cast';

const seatsProblem = (value: unknown, seats: number): string | undefined =>
	Array.isArray(value) ? value.map((v) => seatProblem(v, seats)).find(Boolean) : 'a list of seats';

const cardProblem = (value: unknown) => (isText(value) ? undefined : 'a card id');
const cardsProblem = (value: unknown) =>
	Array.isArray(value) && value.length > 0 && value.every(isText)
		? undefined
		: 'a list of card ids';
const flagProblem = (value: unknown) => (value === true ? undefined : 'true');

function seatOf({ game }: Table, ref: SeatRef): number {
	const seat = typeof ref === 'number' ? ref : game.roles.indexOf(ref);
	if (seat < 0 || seat >= game.roles.length) throw new Error(`no seat "${ref}" in the cast`);
	return seat;
}

/** Seat `by` acts; a refusal fails the test, saying why. */
function does(at: Table, by: number, action: Action): Table {
	const game = act(at.game, by, action, at.random);
	if (typeof game === 'string') throw new Error(`refused: ${game}`);
	return { ...at, game };
}

/** The one seat the game waits on takes `action`. */
function actorDoes(at: Table, action: Action): Table {
	const [by] = waitingOn(at.game);
	if (by === undefined) throw new Error('the game is over');
	return does(at, by, action);
}

const nominate = (at: Table, refs: SeatRef[]): Table =>
	actorDoes(at, { kind: 'nominate', seats: refs.map((ref) => seatOf(at, ref)) });

/** Every seat that may vote votes, and only then is the vote counted. */
function votes(at: Table, yes: (seat: number) => boolean): Table {
	if (at.game.phase !== 'vote') throw new Error('refused: not-now');
	return waitingOn(at.game).reduce(
		(now, seat) => does(now, seat, { kind: 'vote', yes: yes(seat) }),
		at
	);
}

function inHand(at: Table, card: string): number {
	const index = at.game.hand.indexOf(card);
	if (index < 0) throw new Error(`no "${card}" in hand: ${at.game.hand.join(', ') || 'none'}`);
	return index;
}

/** The deck without `cards`, each of which it must hold. */
function without(deck: readonly string[], cards: readonly string[]): string[] {
	const left = [...deck];
	for (const card of cards) {
		const i = left.indexOf(card);
		if (i < 0) throw new Error(`the deck has no more "${card}"`);
		left.splice(i, 1);
	}
	return left;
}

const ELECTION_STEPS = {
	leader: {
		about: 'The seat leads this round.',
		check: seatProblem,
		run: (at, seat: SeatRef) => ({ ...at, game: { ...at.game, leader: seatOf(at, seat) } })
	},
	deck: {
		about: 'These cards are on top of the deck, the next drawn first.',
		check: cardsProblem,
		run: (at, cards: string[]) => ({
			...at,
			game: { ...at.game, deck: [...cards, ...without(at.game.deck, cards)] }
		})
	},
	enacted: {
		about: '{ card: how many }: these cards are already on their tracks.',
		check: (value) =>
			isObject(value) && Object.values(value).every((n) => Number.isInteger(n) && Number(n) >= 0)
				? undefined
				: '{ card id: how many }',
		run: (at, counts: Record<string, number>) => {
			const cards = Object.entries(counts).flatMap(([card, n]) => Array<string>(n).fill(card));
			const known = new Set(Object.keys(at.game.enacted));
			const unknown = cards.find((card) => !known.has(card));
			if (unknown) throw new Error(`no card "${unknown}" in this game`);
			// A game of quests has no deck to take them from.
			const deck = at.game.deck.length ? without(at.game.deck, cards) : at.game.deck;
			return { ...at, game: { ...at.game, deck, enacted: { ...at.game.enacted, ...counts } } };
		}
	},
	nominate: {
		about: 'The leader nominates these seats.',
		check: seatsProblem,
		run: nominate
	},
	votes: {
		about: 'Everyone votes, these seats yes and the rest no.',
		check: seatsProblem,
		run: (at, yes: SeatRef[]) => {
			const seats = new Set(yes.map((ref) => seatOf(at, ref)));
			return votes(at, (seat) => seats.has(seat));
		}
	},
	elect: {
		about: 'The leader nominates these seats and everyone votes yes.',
		check: seatsProblem,
		run: (at, seats: SeatRef[]) => votes(nominate(at, seats), () => true)
	},
	discard: {
		about: 'The leader discards this card.',
		check: cardProblem,
		run: (at, card: string) => actorDoes(at, { kind: 'discard', index: inHand(at, card) })
	},
	enact: {
		about: 'The partner enacts this card.',
		check: cardProblem,
		run: (at, card: string) => actorDoes(at, { kind: 'enact', index: inHand(at, card) })
	},
	veto: {
		about: 'The partner asks to veto.',
		check: flagProblem,
		run: (at) => actorDoes(at, { kind: 'veto' })
	},
	vetoAnswer: {
		about: 'The leader agrees to the veto, or refuses it.',
		check: (value) => (typeof value === 'boolean' ? undefined : 'true or false'),
		run: (at, agree: boolean) => actorDoes(at, { kind: 'veto-answer', agree })
	},
	power: {
		about: 'The leader uses the power on this seat, or true for a power with no target.',
		check: (value, seats) => (value === true ? undefined : seatProblem(value, seats)),
		run: (at, seat: SeatRef | true) =>
			actorDoes(at, { kind: 'power', ...(seat === true ? {} : { seat: seatOf(at, seat) }) })
	},
	plays: {
		about: 'Each seat on the quest plays its card, in the order they were nominated.',
		check: cardsProblem,
		run: (at, cards: string[]) => {
			const team = at.game.nominated;
			if (at.game.phase !== 'quest') throw new Error('refused: not-now');
			if (cards.length !== team.length) throw new Error(`the team has ${team.length} seats`);
			return cards.reduce((now, card, i) => does(now, team[i]!, { kind: 'play', card }), at);
		}
	},
	name: {
		about: 'The seat with the last chance names this seat.',
		check: seatProblem,
		run: (at, seat: SeatRef) => actorDoes(at, { kind: 'name', seat: seatOf(at, seat) })
	}
} satisfies Record<string, ElectionStep>;

const inPlay = (at: Table | undefined): Table => {
	if (!at) throw new Error('this probe needs a cast');
	return at;
};

const ELECTION_PROBES = {
	'election.deal': {
		about: 'How many of each role a table of this size is dealt; null for a size it can’t seat.',
		game: false,
		args: { players: { kind: 'players' } },
		run(rules, _at, { players }) {
			const names = Array.from({ length: players as number }, (_, i) => `Player ${i + 1}`);
			if (startProblem(rules, names)) return null;
			const dealt: Record<string, number> = {};
			for (const role of startGame(rules, names, seeded()).roles)
				dealt[role] = (dealt[role] ?? 0) + 1;
			return dealt;
		}
	},
	'election.quests': {
		about: 'Each quest’s team size and the fail cards that sink it, at this table size.',
		game: false,
		args: { players: { kind: 'players' } },
		run: (rules, _at, { players }) => questsAt(rules, players as number)
	},
	'election.powers': {
		about: 'The power each space of a card’s track gives at this table size; null for none.',
		game: false,
		args: { card: { kind: 'text' }, players: { kind: 'players' } },
		run: (rules, _at, { card, players }) => {
			if (!cardsOf(rules).some((c) => c.id === card)) throw new Error(`no card "${String(card)}"`);
			return trackPowers(rules, card as string, players as number);
		}
	},
	'election.table': {
		about: 'What everyone at the table sees: the leader, the tracks, the log, the winner.',
		game: true,
		args: {},
		run: (_rules, at) => tableView(inPlay(at).game)
	},
	'election.seat': {
		about: 'What one seat sees: its role, who it knows, its hand and what it learned.',
		game: true,
		args: { seat: { kind: 'seat' } },
		run: (_rules, at, { seat }) => seatView(inPlay(at).game, seatOf(inPlay(at), seat as SeatRef))
	},
	'election.refused': {
		about: 'Why the game refuses a seat’s action ({ "kind": ..., ... }); null when it allows it.',
		game: true,
		args: { seat: { kind: 'seat' }, action: { kind: 'any' } },
		run(_rules, table, args) {
			const at = inPlay(table);
			const action = parseAction(withPlaces(args.action, at));
			if (!action) throw new Error('not an action of this game');
			const after = act(at.game, seatOf(at, args.seat as SeatRef), action, at.random);
			return typeof after === 'string' ? after : null;
		}
	}
} satisfies Record<string, ElectionProbe>;

export type ElectionStepId = keyof typeof ELECTION_STEPS;
type ElectionProbeId = keyof typeof ELECTION_PROBES;

/** What `parseItemTests` reads a game of elections' tests with. */
export const ELECTION_KIT: TestKit<ElectionStepId, ElectionProbeId> = {
	steps: ELECTION_STEPS,
	probes: ELECTION_PROBES,
	scripts: false
};

/** Every test of `tests`, on the game `rules` describes. */
export const runElectionTests = (
	rules: ElectionRules,
	tests: ItemTestsFile<ElectionStepId, ElectionProbeId>
): TestResult[] => runTests(tests, () => electionEngine(rules));

function electionEngine(rules: ElectionRules): TestEngine<Table, ElectionStepId, ElectionProbeId> {
	return {
		seat(cast) {
			const unknown = cast.find((role) => !rules.types.some((type) => type.id === role));
			if (unknown) throw new Error(`no role "${unknown}" in this game`);
			const random = seeded();
			const game = startGame(rules, SEAT_NAMES.slice(0, cast.length), random);
			return { game: { ...game, roles: [...cast], leader: 0 }, random };
		},
		step: (at, { step, value }) => ELECTION_STEPS[step].run(at, value as never),
		ask: (at, { probe, args }) => plain(ELECTION_PROBES[probe].run(rules, at, args)),
		expected: withPlaces
	};
}

/** The value with each "@merlin" or "@2" text as that seat's place. */
function withPlaces(value: unknown, at: Table | undefined): unknown {
	if (typeof value === 'string' && value.startsWith('@') && at) {
		const ref = value.slice(1);
		return seatOf(at, /^\d+$/.test(ref) ? Number(ref) : ref);
	}
	if (Array.isArray(value)) return value.map((v) => withPlaces(v, at));
	if (isObject(value))
		return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, withPlaces(v, at)]));
	return value;
}

/** An answer as JSON holds it, so a tests file can write what it expects. */
const plain = (answer: unknown): unknown => JSON.parse(JSON.stringify(answer ?? null));

/** The same shuffle every run, so a test gives the same answer each time. */
function seeded(): Random {
	let s = 1;
	return () => {
		s = (s * 16807) % 2147483647;
		return (s - 1) / 2147483646;
	};
}
