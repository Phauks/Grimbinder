/**
 * The tests of a one night game (`format.ts`), kept beside its file as a board game's are
 * (M100): what can happen in one, what a check may ask, and how a test plays it, for a night of
 * cards (Before Sunup) or of dice (The Pie Thief). The cast is the roles the seats are dealt, in
 * order. A seat is its place or a role ("robber", or "@robber" in a free-form value), the first
 * one dealt it; a centre card is "centre-0", "centre-1" and so on. Answers name seats by place,
 * and the centre cards by the places after them, as the game itself does.
 *
 * A step's move is made by the seat it names, as from their own device, so the game refuses one
 * the role doesn't have. `learn` and `day` move the table on, whoever had not chosen choosing
 * nothing, so a test only writes the moves it is about.
 */
import { isObject } from '#lib/core/data/validate.ts';
import {
	mostOf,
	roleAtDawn,
	setupProblem as cardsProblem,
	startCards,
	type CardGame
} from '#lib/core/one-night/cards.ts';
import {
	deckFor,
	followersAt,
	setupProblem as diceProblem,
	startDice,
	twoDice,
	type DiceGame
} from '#lib/core/one-night/dice.ts';
import { nightParty } from '#lib/core/one-night/party.ts';
import { cardsOf, type NightRules } from '#lib/core/one-night/rules.ts';
import type { Actor } from '#lib/core/party/types.ts';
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
	rules: NightRules;
	game: CardGame | DiceGame;
}

interface NightStep {
	about: string;
	/** A problem with the value, or nothing when the step can run with it. */
	check(value: unknown, seats: number): string | undefined;
	run(at: Table, value: never): Table;
}

interface NightProbe {
	about: string;
	/** True when it asks about a game in play, so its test needs a cast. */
	game: boolean;
	args: Record<string, ArgSpec>;
	run(rules: NightRules, at: Table | undefined, args: Record<string, unknown>): unknown;
}

const CENTRE = /^centre-(\d+)$/;

/** The roles the seats were dealt. */
const rolesOf = ({ game }: Table): string[] =>
	'dealt' in game ? game.dealt.slice(0, game.players.length).map((card) => card.role) : game.roles;

const seatOf = (at: Table, ref: SeatRef): number => castSeat(rolesOf(at), ref);

/** The place of a seat, or of a centre card. */
function placeOf(at: Table, ref: SeatRef): number {
	const centre = typeof ref === 'string' ? CENTRE.exec(ref) : null;
	if (!centre) return seatOf(at, ref);
	const index = Number(centre[1]);
	if (index >= cardsOf(at.rules).centre) throw new Error(`no centre card "${ref}"`);
	return at.game.players.length + index;
}

/** `by` makes `action`; a refusal fails the test, saying why. */
function does(at: Table, by: Actor, action: unknown): Table {
	const game: Table['game'] | string = nightParty(at.rules).act(at.game, by, action, seeded(), 0);
	if (typeof game === 'string') throw new Error(`refused: ${game}`);
	return { ...at, game };
}

function cardGame(at: Table): CardGame {
	if (!('dealt' in at.game)) throw new Error('not a game of cards');
	return at.game;
}

function diceGame(at: Table): DiceGame {
	if (!('dice' in at.game)) throw new Error('not a game of dice');
	return at.game;
}

/** The table moves on to `phase`; whoever had not chosen chose nothing. */
function passesTo(at: Table, phase: 'learn' | 'day'): Table {
	if (at.game.phase !== 'night' && at.game.phase !== 'learn') throw new Error('refused: phase');
	const done = at.game.done.map(() => false);
	return { ...at, game: { ...at.game, done, phase } };
}

/** A move by one seat: `{ "by": seat, [key]: ... }`. */
const moveProblem =
	(key: string, problem: (value: unknown, seats: number) => string | undefined) =>
	(value: unknown, seats: number): string | undefined => {
		if (!isObject(value) || Object.keys(value).some((k) => k !== 'by' && k !== key))
			return `{ "by": a seat, "${key}": ... }`;
		const by = seatProblem(value.by, seats);
		const rest = problem(value[key], seats);
		return by ? `by: ${by}` : rest && `${key}: ${rest}`;
	};

const hourProblem = (value: unknown) =>
	Number.isInteger(value) && (value as number) > 0 ? undefined : 'an hour, 1 or later';

const isDie = (value: unknown) => hourProblem(value) === undefined;

const NIGHT_STEPS = {
	centre: {
		about: 'The centre cards, in order.',
		check: (value) =>
			Array.isArray(value) && value.length > 0 && value.every(isText)
				? undefined
				: 'a list of roles',
		run(at, roles: string[]) {
			const game = cardGame(at);
			const cast = rolesOf(at);
			if (roles.length !== cardsOf(at.rules).centre)
				throw new Error(`the centre has ${cardsOf(at.rules).centre} cards`);
			knownRoles(at.rules, roles);
			const cards = [...cast, ...roles];
			const over = roles.find(
				(role) => cards.filter((r) => r === role).length > mostOf(at.rules, role)
			);
			if (over) throw new Error(`the game has no more "${over}" cards`);
			return { ...at, game: { ...game, dealt: cards.map((role) => ({ role })) } };
		}
	},
	dice: {
		about: 'What each seat rolled, in seat order: its hour, or a list of two with two dice.',
		check: (value, seats) =>
			Array.isArray(value) &&
			value.length === seats &&
			value.every((d) => isDie(d) || (Array.isArray(d) && d.length === 2 && d.every(isDie)))
				? undefined
				: 'one roll for each seat: an hour, or a list of two',
		run(at, rolls: (number | number[])[]) {
			const game = diceGame(at);
			const dice = rolls.map((roll) => [roll].flat());
			if (dice.some((d, seat) => d.length !== game.dice[seat].length))
				throw new Error(`each seat rolls ${game.dice[0].length === 2 ? 'two dice' : 'one die'}`);
			return { ...at, game: { ...game, dice } };
		}
	},
	copies: {
		about: '{ "by": seat, "seat": seat }: a copying role copies that seat’s card.',
		check: moveProblem('seat', seatProblem),
		run: (at, { by, seat }: { by: SeatRef; seat: SeatRef }) =>
			does(at, seatOf(at, by), { type: 'copy', seat: seatOf(at, seat) })
	},
	swaps: {
		about: '{ "by": seat, "cards": [...] }: the seat makes its role’s swap with these cards.',
		check: moveProblem('cards', seatsProblem),
		run: (at, { by, cards }: { by: SeatRef; cards: SeatRef[] }) =>
			does(at, seatOf(at, by), { type: 'move', places: cards.map((ref) => placeOf(at, ref)) })
	},
	looks: {
		about: '{ "by": seat, "cards": [...] }: the seat looks at these cards, once it learns.',
		check: moveProblem('cards', seatsProblem),
		run: (at, { by, cards }: { by: SeatRef; cards: SeatRef[] }) =>
			does(at, seatOf(at, by), { type: 'look', places: cards.map((ref) => placeOf(at, ref)) })
	},
	wakes: {
		about: '{ "by": seat, "hour": n }: a seat with two dice wakes at this one’s hour.',
		check: moveProblem('hour', hourProblem),
		run: (at, { by, hour }: { by: SeatRef; hour: number }) =>
			does(at, seatOf(at, by), { type: 'night', hour })
	},
	peeks: {
		about: '{ "by": seat, "seat": seat }: a seat awake alone peeks at that seat’s die.',
		check: moveProblem('seat', seatProblem),
		run: (at, { by, seat }: { by: SeatRef; seat: SeatRef }) =>
			does(at, seatOf(at, by), { type: 'night', peek: seatOf(at, seat) })
	},
	follows: {
		about: '{ "by": seat, "seats": [...] }: whoever takes chooses these seats to join it.',
		check: moveProblem('seats', seatsProblem),
		run: (at, { by, seats }: { by: SeatRef; seats: SeatRef[] }) =>
			does(at, seatOf(at, by), { type: 'night', followers: seats.map((ref) => seatOf(at, ref)) })
	},
	learn: {
		about: 'The choices are made, and everyone sees what they learned.',
		check: flagProblem,
		run: (at) => {
			if (at.game.phase !== 'night') throw new Error('refused: phase');
			return passesTo(at, 'learn');
		}
	},
	day: {
		about: 'The night is over.',
		check: flagProblem,
		run: (at) => passesTo(at, 'day')
	},
	votes: {
		about: 'Everyone votes at once: whom each seat points at, in seat order.',
		check: (value, seats) =>
			Array.isArray(value) && value.length === seats
				? seatsProblem(value, seats)
				: 'one seat for each seat’s vote',
		run: (at, votes: SeatRef[]) =>
			votes.reduce<Table>(
				(now, ref, by) => does(now, by, { type: 'vote', seat: seatOf(at, ref) }),
				at
			)
	},
	votedOut: {
		about: 'These seats have the most votes; none when no one has enough.',
		check: seatsProblem,
		run: (at, seats: SeatRef[]) =>
			does(at, 'host', { type: 'most', seats: seats.map((ref) => seatOf(at, ref)) })
	},
	takes: {
		about: 'Whoever takes someone with them when voted out takes this seat.',
		check: seatProblem,
		run(at, seat: SeatRef) {
			const by = at.game.takers?.[0];
			if (at.game.phase !== 'takes' || by === undefined) throw new Error('refused: phase');
			return does(at, by, { type: 'take', seat: seatOf(at, seat) });
		}
	}
} satisfies Record<string, NightStep>;

const inPlay = (at: Table | undefined): Table => {
	if (!at) throw new Error('this probe needs a cast');
	return at;
};

const names = (players: unknown) =>
	Array.from({ length: players as number }, (_, i) => `Player ${i + 1}`);

const NIGHT_PROBES = {
	'night.deal': {
		about: 'How many of each role a table of this size is dealt; null for one it can’t seat.',
		game: false,
		args: { players: { kind: 'players' }, optional: { kind: 'characters', optional: true } },
		run(rules, _at, { players, optional = [] }) {
			const setup = { players: names(players), optional: optional as string[] };
			if (diceProblem(rules, setup)) return null;
			const dealt = Object.entries(deckFor(rules, players as number, setup.optional) ?? {});
			return Object.fromEntries(dealt.filter(([, count]) => count > 0));
		}
	},
	'night.cards': {
		about: 'Why these cards ({ role: how many }) can’t be dealt to this many; null when they can.',
		game: false,
		args: { players: { kind: 'players' }, cards: { kind: 'any' } },
		run(rules, _at, { players, cards }) {
			if (!isObject(cards)) throw new Error('cards: { role: how many }');
			knownRoles(rules, Object.keys(cards));
			const counts = cards as Record<string, number>;
			return cardsProblem(rules, { players: names(players), cards: counts }) ?? null;
		}
	},
	'night.dice': {
		about: 'How many dice each seat rolls at this table size, and who joins the taker (or null).',
		game: false,
		args: { players: { kind: 'players' } },
		run: (rules, _at, { players }) => ({
			each: twoDice(rules, players as number) ? 2 : 1,
			followers: followersAt(rules, players as number) ?? null
		})
	},
	'night.table': {
		about: 'What everyone at the table sees, and once it is over, who died and who won.',
		game: true,
		args: {},
		run: (rules, at) => nightParty(rules).tableView(inPlay(at).game, 0)
	},
	'night.seat': {
		about: 'What one seat sees: its role, its choices and what it learned.',
		game: true,
		args: { seat: { kind: 'seat' } },
		run: (rules, at, { seat }) =>
			nightParty(rules).seatView(inPlay(at).game, seatOf(inPlay(at), seat as SeatRef), 0)
	},
	'night.dawn': {
		about: 'The role on each card at the end of the night, in seat order, then the centre’s.',
		game: true,
		args: {},
		run(_rules, at) {
			const game = cardGame(inPlay(at));
			return game.dealt.map((_, place) => roleAtDawn(game)(place));
		}
	},
	'night.refused': {
		about: 'Why the game refuses a seat’s action ({ "type": ..., ... }); null when it allows it.',
		game: true,
		args: { seat: { kind: 'seat' }, action: { kind: 'any' } },
		run(rules, table, args) {
			const at = inPlay(table);
			const party = nightParty(rules);
			const action: unknown = party.parseAction(withPlaces(args.action, placesIn(at)));
			if (!action) throw new Error('not an action of this game');
			const by = seatOf(at, args.seat as SeatRef);
			const after: unknown = party.act(at.game, by, action, seeded(), 0);
			return typeof after === 'string' ? after : null;
		}
	}
} satisfies Record<string, NightProbe>;

export type NightStepId = keyof typeof NIGHT_STEPS;
type NightProbeId = keyof typeof NIGHT_PROBES;

/** What `parseItemTests` reads a one night game's tests with. */
export const NIGHT_KIT: TestKit<NightStepId, NightProbeId> = {
	steps: NIGHT_STEPS,
	probes: NIGHT_PROBES,
	scripts: false
};

/** Every test of `tests`, on the game `rules` describes. */
export const runNightTests = (
	rules: NightRules,
	tests: ItemTestsFile<NightStepId, NightProbeId>
): TestResult[] => runTests(tests, () => nightEngine(rules));

const placesIn = (at: Table) => (ref: SeatRef) => placeOf(at, ref);

function nightEngine(rules: NightRules): TestEngine<Table, NightStepId, NightProbeId> {
	return {
		seat(cast) {
			knownRoles(rules, cast);
			const game = rules.night.cards ? dealCards(rules, cast) : dealDice(rules, cast);
			return { rules, game };
		},
		step: (at, { step, value }) => NIGHT_STEPS[step].run(at, value as never),
		ask: (at, { probe, args }) => plain(NIGHT_PROBES[probe].run(rules, at, args)),
		expected: (value, at) => withPlaces(value, at && placesIn(at))
	};
}

function knownRoles(rules: NightRules, roles: readonly string[]) {
	const unknown = roles.find((role) => !rules.types.some((type) => type.id === role));
	if (unknown) throw new Error(`no role "${unknown}" in this game`);
}

const countOf = (roles: readonly string[]): Record<string, number> => {
	const counts: Record<string, number> = {};
	for (const role of roles) counts[role] = (counts[role] ?? 0) + 1;
	return counts;
};

/** The cast's cards as dealt, the centre holding what the cast leaves of the last roles listed. */
function dealCards(rules: NightRules, cast: string[]): CardGame {
	const used = countOf(cast);
	const left = rules.types
		.flatMap(({ id }) => Array<string>(Math.max(0, mostOf(rules, id) - (used[id] ?? 0))).fill(id))
		.reverse();
	const dealt = [...cast, ...left.slice(0, cardsOf(rules).centre)];
	const players = SEAT_NAMES.slice(0, cast.length);
	const game = startCards(rules, { players, cards: countOf(dealt) }, seeded());
	return { ...game, dealt: dealt.map((role) => ({ role })) };
}

/** The cast's roles as dealt, which must be what a table of this size is dealt. */
function dealDice(rules: NightRules, cast: string[]): DiceGame {
	const optional = rules.types.filter((t) => t.optional && cast.includes(t.id)).map((t) => t.id);
	const game = startDice(rules, { players: SEAT_NAMES.slice(0, cast.length), optional }, seeded());
	if ([...game.roles].sort().join() !== [...cast].sort().join())
		throw new Error(`a table of ${cast.length} is dealt ${[...game.roles].sort().join(', ')}`);
	return { ...game, roles: [...cast] };
}
