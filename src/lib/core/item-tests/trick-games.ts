/**
 * The tests of a trick-taking card game (`format.ts`), kept beside its file as a board game's are
 * (M100): what can happen in one, what a check may ask, and how a test plays it. No one has a
 * role, so the cast is "player" for each seat, and a seat is its place.
 *
 * The last seat deals the first round, so the first leads it unless the rules say otherwise. The
 * cards are shuffled the same way every time; `deals`, before anything is passed or played, says
 * who holds what instead. A move is made by the seat it belongs to, as from its own device.
 */
import { isObject } from '#lib/core/data/validate.ts';
import type { TrickRules } from '#lib/core/data/ruleset/read-trick.ts';
import type { Actor } from '#lib/core/party/types.ts';
import {
	dealtAs,
	startTricks,
	trickProblem,
	turnOf,
	type TrickGame
} from '#lib/core/trick-games/game.ts';
import { momentOf, trickParty, type TrickAction } from '#lib/core/trick-games/party.ts';
import type { ArgSpec, ItemTestsFile, TestKit } from './format.ts';
import { PLAYER } from './quick-games.ts';
import { runTests, type TestEngine, type TestResult } from './run.ts';
import { SEAT_NAMES } from './table.ts';
import {
	castSeat,
	eachSeatProblem,
	flagProblem,
	isText,
	plain,
	seatProblem,
	withPlaces
} from './table-seats.ts';

interface Table {
	rules: TrickRules;
	game: TrickGame;
}

interface TrickStep {
	about: string;
	/** A problem with the value, or nothing when the step can run with it. */
	check(value: unknown, seats: number): string | undefined;
	run(at: Table, value: never): Table;
}

interface TrickProbe {
	about: string;
	/** True when it asks about a game in play, so its test needs a cast. */
	game: boolean;
	args: Record<string, ArgSpec>;
	run(rules: TrickRules, at: Table | undefined, args: Record<string, unknown>): unknown;
}

/** Always the last left: the last seat deals. */
const last = () => 0.999999;

type Move = TrickAction extends infer A ? (A extends TrickAction ? Omit<A, 'at'> : never) : never;

/** `by` makes a move now; a refusal fails the test, saying why. */
function does(at: Table, by: Actor, move: Move): Table {
	const action = { ...move, at: momentOf(at.game) } as TrickAction;
	const game = trickParty(at.rules).act(at.game, by, action, last, 0);
	if (typeof game === 'string') throw new Error(`refused: ${game}`);
	return { ...at, game };
}

/** On from a full trick, as the table does before the next card. */
const collected = (at: Table): Table =>
	at.game.phase === 'trick' ? does(at, 'host', { type: 'next' }) : at;

/** Whoever's turn it is plays `card`. */
function plays(at: Table, card: string, power?: true): Table {
	const now = collected(at);
	const move = { type: 'play' as const, card, ...(power ? { power } : {}) };
	return does(now, turnOf(now.game), move);
}

/** Only before a card has been passed or played does a test say what is dealt. */
function fresh(at: Table): Table {
	const { game } = at;
	const moved =
		game.tricks ||
		game.trick.plays.length ||
		game.held ||
		game.passing.some((given) => given) ||
		[...game.aside, ...game.shown].some((cards) => cards.length);
	if (moved) throw new Error('the round has begun');
	return at;
}

const cardsProblem = (value: unknown): string | undefined =>
	Array.isArray(value) && value.every(isText) ? undefined : 'a list of cards, such as "hearts-12"';
const isDeckCard = (rules: TrickRules) => {
	const ids = new Set(rules.deck.suits.map(({ id }) => id));
	return (card: string) => ids.has(card.slice(0, card.lastIndexOf('-')));
};

const TRICK_STEPS = {
	roundCard: {
		about: 'The round’s card is this one, by its id.',
		check: (value) => (isText(value) ? undefined : 'a round card’s id'),
		run(at, twist: string) {
			if (!at.rules.twists.some(({ id }) => id === twist))
				throw new Error(`no round card ${twist}`);
			return { ...at, game: dealtAs(fresh(at).game, { twist }) };
		}
	},
	powers: {
		about: 'The power each seat has, by its id, in seat order.',
		check: (value, seats) =>
			eachSeatProblem(value, seats, (one) => (isText(one) ? undefined : 'a power’s id')),
		run(at, powers: string[]) {
			const missing = powers.find((id) => !at.rules.powers.cards.some((power) => power.id === id));
			if (missing !== undefined) throw new Error(`no power ${missing}`);
			return { ...at, game: dealtAs(fresh(at).game, { powers }) };
		}
	},
	deals: {
		about: 'The cards each seat is dealt, as many for each, in seat order.',
		check: (value, seats) => eachSeatProblem(value, seats, cardsProblem),
		run(at, hands: string[][]) {
			const cards = hands.flat();
			const strange = cards.find((card) => !isDeckCard(at.rules)(card));
			if (strange !== undefined) throw new Error(`no card ${strange}`);
			if (new Set(cards).size !== cards.length) throw new Error('a card is dealt twice');
			if (hands.some((hand) => !hand.length || hand.length !== hands[0].length))
				throw new Error('the hands are not the same size');
			const { by, card } = at.rules.lead;
			if (by === 'card' && !cards.includes(card!)) throw new Error(`nobody is dealt ${card}`);
			return { ...at, game: dealtAs(fresh(at).game, { hands }) };
		}
	},
	passes: {
		about:
			'Each seat chooses these cards, in seat order: to pass, to set aside, for the pot, or for a power. None for a seat not asked.',
		check: (value, seats) => eachSeatProblem(value, seats, cardsProblem),
		run: (at, given: string[][]) =>
			given.reduce(
				(now, cards, seat) => (cards.length ? does(now, seat, { type: 'pass', cards }) : now),
				collected(at)
			)
	},
	plays: {
		about: 'These cards are played, each by whoever’s turn it is. A full trick is taken first.',
		check: cardsProblem,
		run: (at, cards: string[]) => cards.reduce((now, card) => plays(now, card), at)
	},
	playsWithPower: {
		about: 'Whoever’s turn it is plays this card with their power.',
		check: (value) => (isText(value) ? undefined : 'a card'),
		run: (at, card: string) => plays(at, card, true)
	},
	usesPower: {
		about:
			'A seat uses its power: { "seat", and what it is used on: "suit", "on" (another seat) or "card" }.',
		check: (value, seats) =>
			isObject(value)
				? (seatProblem(value.seat, seats) ??
					(value.on === undefined ? undefined : seatProblem(value.on, seats)))
				: 'a seat, and what its power is used on',
		run: (
			at,
			{ seat, suit, on, card }: { seat: number; suit?: string; on?: number; card?: string }
		) =>
			does(at, seat, {
				type: 'power',
				...(suit === undefined ? {} : { suit }),
				...(on === undefined ? {} : { seat: on }),
				...(card === undefined ? {} : { card })
			})
	},
	trades: {
		about: 'Whoever took the trick swaps a card of theirs for one in it: { "card", "wanted" }.',
		check: (value) =>
			isObject(value) && isText(value.card) && isText(value.wanted)
				? undefined
				: 'a card, and the one wanted for it',
		run: (at, { card, wanted }: { card: string; wanted: string }) =>
			does(at, at.game.taker ?? 0, { type: 'trade', card, wanted })
	},
	taken: {
		about: 'The full trick is taken, and the round is counted after its last.',
		check: flagProblem,
		run: (at) => does(at, 'host', { type: 'next' })
	},
	goesOn: {
		about: 'The host goes on without whoever everyone waits for, who plays any card they may.',
		check: flagProblem,
		run: (at) => does(at, 'host', { type: 'skip' })
	},
	nextRound: {
		about: 'The next round is dealt, the rest of this one played with any cards that may be.',
		check: flagProblem,
		run(at) {
			let now = at;
			while (now.game.phase !== 'round') {
				if (now.game.phase === 'done') throw new Error('the game is over');
				now = does(now, 'host', { type: now.game.phase === 'trick' ? 'next' : 'skip' });
			}
			return does(now, 'host', { type: 'next' });
		}
	}
} satisfies Record<string, TrickStep>;

const inPlay = (at: Table | undefined): Table => {
	if (!at) throw new Error('this probe needs a cast');
	return at;
};

const TRICK_PROBES = {
	'trick.starts': {
		about: 'Whether a table of this size can play.',
		game: false,
		args: { players: { kind: 'players' } },
		run(rules, _at, args) {
			const names = Array.from({ length: args.players as number }, (_, i) => `Player ${i + 1}`);
			return !trickProblem(rules, names);
		}
	},
	'trick.table': {
		about: 'What everyone at the table sees: the trick, whose turn it is and the points.',
		game: true,
		args: {},
		run: (rules, at) => trickParty(rules).tableView(inPlay(at).game, 0)
	},
	'trick.seat': {
		about: 'What one seat sees: its cards, and the ones it may play now.',
		game: true,
		args: { seat: { kind: 'seat' } },
		run: (rules, at, { seat }) => trickParty(rules).seatView(inPlay(at).game, seat as number, 0)
	},
	'trick.refused': {
		about:
			'Why the game refuses a seat’s action now ({ "type": ..., ... }); null when it allows it.',
		game: true,
		args: { seat: { kind: 'seat' }, action: { kind: 'any' } },
		run(rules, at, { seat, action: raw }) {
			const party = trickParty(rules);
			const { game } = inPlay(at);
			const action = party.parseAction(isObject(raw) ? { at: momentOf(game), ...raw } : raw);
			if (!action) throw new Error('not an action of this game');
			const after = party.act(game, seat as number, action, last, 0);
			return typeof after === 'string' ? after : null;
		}
	}
} satisfies Record<string, TrickProbe>;

export type TrickStepId = keyof typeof TRICK_STEPS;
type TrickProbeId = keyof typeof TRICK_PROBES;

/** What `parseItemTests` reads the tests of a trick-taking game with. */
export const TRICK_KIT: TestKit<TrickStepId, TrickProbeId> = {
	steps: TRICK_STEPS,
	probes: TRICK_PROBES,
	scripts: false
};

/** Every test of `tests`, on the game `rules` describes. */
export const runTrickTests = (
	rules: TrickRules,
	tests: ItemTestsFile<TrickStepId, TrickProbeId>
): TestResult[] => runTests(tests, () => trickEngine(rules));

function trickEngine(rules: TrickRules): TestEngine<Table, TrickStepId, TrickProbeId> {
	return {
		seat(cast) {
			const unknown = cast.find((id) => id !== PLAYER);
			if (unknown !== undefined) throw new Error(`no role ${unknown}`);
			return { rules, game: startTricks(rules, SEAT_NAMES.slice(0, cast.length), last) };
		},
		step: (at, { step, value }) => TRICK_STEPS[step].run(at, value as never),
		ask: (at, { probe, args }) => plain(TRICK_PROBES[probe].run(rules, at, args)),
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
