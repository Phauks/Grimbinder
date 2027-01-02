/**
 * A trick-taking card game (`game.ts`) as moves a seat makes, each player on their own device
 * (core/party). The room server deals and holds every hand: a device is sent its own player's
 * cards and no one else's, a card played face down only once it is turned over, and which cards
 * have been won only as points, once the round is counted.
 */
import { seatNames } from '../one-night/table-votes.ts';
import { pick, type Random } from '../word-games/table.ts';
import type { Actor, PartyRules } from '../party/types.ts';
import type { TrickRules } from '../data/ruleset/read-trick.ts';
import {
	collected,
	kept,
	mayPlay,
	nextRound,
	gave,
	played,
	playRules,
	powered,
	powerOf,
	powerCards,
	powerPlays,
	powerReady,
	reachable,
	sendsNow,
	startTricks,
	taskOf,
	totalsOf,
	traded,
	tradesFor,
	TRICK_FORMAT,
	turnOf,
	twistOf,
	winnersOf,
	handSize,
	type Held,
	type PowerUse,
	type Send,
	type TrickGame,
	type TrickPhase
} from './game.ts';
import { suitLed } from './trick.ts';

/** Nothing to choose: who plays, and the file, say it all. */
export type TrickSetup = Record<string, never>;

/** `at` says which moment a device means (`momentOf`), so a late press never plays the next one. */
export type TrickAction =
	/** Keeps one of the powers dealt. */
	| { type: 'keep'; power: string }
	/** The cards this player was asked to choose: to pass, set aside, show, or for a power. */
	| { type: 'pass'; at: number; cards: string[] }
	/** `power`: with the player's power, where it is used on a card. */
	| { type: 'play'; at: number; card: string; power?: true }
	| ({ type: 'power'; at: number } & PowerUse)
	/** Whoever took the trick swaps `card` for `wanted`, one of its cards. */
	| { type: 'trade'; at: number; card: string; wanted: string }
	/** On from a trick or a round on show. */
	| { type: 'next'; at: number }
	/** From the host: plays for whoever everyone waits for (a player who left). */
	| { type: 'skip'; at: number };

const PHASES: readonly TrickPhase[] = [
	'choose',
	'pass',
	'aside',
	'show',
	'pot',
	'power',
	'play',
	'trick',
	'round',
	'done'
];

/** Goes up with every trick and card, and starts over with no round. */
export const momentOf = ({ round, tricks, trick, phase }: TrickGame): number =>
	round * 100_000 + tricks * 1000 + trick.plays.length * 10 + PHASES.indexOf(phase);

/** Who everyone waits for. */
export function waitingFor(game: TrickGame): number[] {
	const { phase, powers, players } = game;
	if (phase === 'choose') return powers.flatMap((p, seat) => (p.length > 1 ? [seat] : []));
	if (phase === 'play') return [turnOf(game)];
	return players.flatMap((_, seat) => (taskOf(game, seat) ? [seat] : []));
}

/** What a seat does when the host goes on without its player: a card it may play, at random. */
function playedFor(game: TrickGame, seat: number, random: Random): TrickGame {
	const any = <V>(from: readonly V[]): V => from[pick(from.length, random)];
	if (game.phase === 'choose') return kept(game, seat, any(game.powers[seat]));
	const task = taskOf(game, seat);
	if (task) return gave(game, seat, task.cards.slice(0, task.count));
	return played(game, seat, any(mayPlay(game, seat)));
}

export function trickAct(
	game: TrickGame,
	by: Actor,
	action: TrickAction,
	random: Random
): TrickGame | string {
	if (action.type !== 'keep' && action.at !== momentOf(game)) return 'phase';
	if (action.type === 'skip') {
		if (by !== 'host') return 'host';
		const waiting = waitingFor(game);
		return waiting.length
			? waiting.reduce((next, seat) => playedFor(next, seat, random), game)
			: 'phase';
	}
	if (action.type === 'next') {
		if (game.phase === 'trick') return collected(game);
		return game.phase === 'round' ? nextRound(game, random) : 'phase';
	}
	if (by === 'host') return 'seat';
	switch (action.type) {
		case 'keep':
			if (game.phase !== 'choose') return 'phase';
			if (game.powers[by].length < 2) return 'seat';
			return game.powers[by].includes(action.power) ? kept(game, by, action.power) : 'power';
		case 'pass': {
			if (['choose', 'play', 'trick', 'round', 'done'].includes(game.phase)) return 'phase';
			const task = taskOf(game, by);
			if (!task) return 'seat';
			const cards = new Set(action.cards);
			const fits =
				cards.size === action.cards.length &&
				cards.size === task.count &&
				action.cards.every((card) => task.cards.includes(card));
			return fits ? gave(game, by, action.cards) : 'cards';
		}
		case 'play': {
			if (game.phase !== 'play') return 'phase';
			if (turnOf(game) !== by) return 'seat';
			const may = action.power ? powerPlays(game, by) : mayPlay(game, by);
			return may.includes(action.card) ? played(game, by, action.card, action.power) : 'card';
		}
		case 'trade':
			if (!tradesFor(game, by).includes(action.wanted)) return 'card';
			return game.hands[by].includes(action.card)
				? traded(game, by, action.card, action.wanted)
				: 'card';
		case 'power':
			return powered(game, by, action, random);
	}
}

/** What one seat may see beyond the table: its own cards, and what it may do with them. */
export interface TrickSeatView {
	seat: number;
	hand: string[];
	/** The cards it may play now; none when it isn't its turn. */
	may: string[];
	/** Whether it may use its power now. */
	canUse: boolean;
	/** The cards it may use its power with now: to play one, or to swap it for its own. */
	withPower: string[];
	/** The cards it is asked to choose from, and how many. */
	task?: { cards: string[]; count: number };
	/** The cards it has chosen, while others still do. */
	passing?: string[];
	/** The cards in the trick it may have for one of its own. */
	trades: string[];
	/** The powers to keep one of. */
	offered?: string[];
	/** Its own card in the trick while it is face down to everyone else. */
	down?: string;
}

/** Whether a card in the trick is still face down. */
const isDown = (game: TrickGame, at: number): boolean =>
	at > 0 && game.phase === 'play' && !!playRules(game).hidden;

export function trickSeatView(game: TrickGame, seat: number): TrickSeatView {
	const { hands, passing, phase, powers, trick } = game;
	const given = passing[seat];
	const task = taskOf(game, seat);
	const down = trick.plays.findLastIndex((p, at) => p.seat === seat && isDown(game, at));
	return {
		seat,
		hand: hands[seat],
		may: phase === 'play' && turnOf(game) === seat ? mayPlay(game, seat) : [],
		canUse: powerReady(game, seat),
		withPower: powerCards(game, seat),
		...(task ? { task } : {}),
		...(given ? { passing: given } : {}),
		trades: tradesFor(game, seat),
		...(phase === 'choose' && powers[seat].length > 1 ? { offered: powers[seat] } : {}),
		...(down < 0 ? {} : { down: trick.plays[down].card })
	};
}

/** A card in the trick as the table sees it: none of it while it is face down. */
export interface ShownPlay {
	seat: number;
	card?: string;
	zero?: true;
}

export interface TrickTableView {
	players: string[];
	phase: TrickPhase;
	at: number;
	round: number;
	/** How many rounds there are, when the file says. */
	rounds?: number;
	/** This round's card, by id. */
	twist?: string;
	/** Each player's power, by id, once all have kept one, and who has used theirs. */
	powers: (string | undefined)[];
	spent: boolean[];
	/** What is being passed, while it is. */
	sends: readonly Send[];
	waiting: number[];
	/** How many cards each player holds. */
	held: number[];
	/** Tricks each player has taken this round. */
	taken: number[];
	leader: number;
	trick: ShownPlay[];
	/** The suit to follow, led or named. */
	suit?: string;
	reversed?: true;
	above?: number;
	/** Suits a power named that the leader has none of. */
	lacks: readonly string[];
	/** Who must play a card a power chose for them. */
	must?: number;
	/** The power waiting for its player, or for everyone, to choose, and whose cards it is on. */
	using?: Pick<Held, 'kind' | 'by' | 'from'>;
	/** Whose cards a power that takes or looks at them may reach now. */
	reach: number[];
	/** Whoever took the trick may still swap a card for one in it. */
	trading: boolean;
	/** The cards each player holds that they have shown everyone. */
	shown: string[][];
	/** How many cards whoever takes the trick gets from the pot. */
	pot: number;
	/** How many cards each player was dealt. */
	dealt: number;
	/** Closed suits that may now be led. */
	broken: string[];
	/** Who takes the trick on show. */
	taker?: number;
	points: number[];
	/** What the round just counted added to them. */
	added: number[];
	/** The game's end: who won. */
	winners: number[];
}

export function trickTableView(game: TrickGame): TrickTableView {
	const { phase, trick, rules, scores, players, held } = game;
	const over = phase === 'round' || phase === 'done';
	const suit = suitLed(trick, playRules(game)) ?? trick.suit;
	const twist = twistOf(game)?.id;
	return {
		players,
		phase,
		at: momentOf(game),
		round: game.round,
		...(rules.end.rounds === undefined ? {} : { rounds: rules.end.rounds }),
		...(twist === undefined ? {} : { twist }),
		powers: players.map((_, seat) => powerOf(game, seat)?.id),
		spent: game.spent,
		sends: phase === 'pass' ? sendsNow(game) : [],
		waiting: waitingFor(game),
		held: game.hands.map((hand) => hand.length),
		taken: game.taken,
		leader: trick.leader,
		trick: trick.plays.map(({ seat, card, zero }, at) =>
			isDown(game, at) ? { seat } : { seat, card, ...(zero ? { zero } : {}) }
		),
		...(suit === undefined ? {} : { suit }),
		...(trick.reversed ? { reversed: true as const } : {}),
		...(trick.above ? { above: trick.above.rank } : {}),
		lacks: trick.lacks ?? [],
		...(trick.must ? { must: trick.must.seat } : {}),
		...(held
			? {
					using: {
						kind: held.kind,
						by: held.by,
						...(held.from === undefined ? {} : { from: held.from })
					}
				}
			: {}),
		shown: game.shown.map((cards, seat) => cards.filter((c) => game.hands[seat].includes(c))),
		reach: reachable(game),
		trading: game.taker !== undefined && tradesFor(game, game.taker).length > 0,
		pot: game.pot.length,
		dealt: handSize(rules, players.length),
		broken: game.broken,
		...(phase === 'trick' ? { taker: game.taker } : {}),
		points: totalsOf(game),
		added: over ? scores[scores.length - 1] : players.map(() => 0),
		winners: winnersOf(game)
	};
}

const isPlace = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0;
const isId = (v: unknown): v is string => typeof v === 'string' && v.length <= 60;
const MOST_PASSED = 60;

export function parseTrickAction(raw: unknown): TrickAction | null {
	if (typeof raw !== 'object' || raw === null) return null;
	const { type, at, power, card, cards, suit, seat, wanted } = raw as Record<string, unknown>;
	if (type === 'keep') return isId(power) ? { type, power } : null;
	if (!isPlace(at)) return null;
	switch (type) {
		case 'next':
		case 'skip':
			return { type, at };
		case 'pass':
			return Array.isArray(cards) && cards.length <= MOST_PASSED && cards.every(isId)
				? { type, at, cards }
				: null;
		case 'play':
			if (!isId(card) || (power !== undefined && power !== true)) return null;
			return { type, at, card, ...(power ? { power: true as const } : {}) };
		case 'trade':
			return isId(card) && isId(wanted) ? { type, at, card, wanted } : null;
		case 'power':
			if (suit !== undefined && !isId(suit)) return null;
			if (seat !== undefined && !isPlace(seat)) return null;
			if (card !== undefined && !isId(card)) return null;
			return {
				type,
				at,
				...(suit === undefined ? {} : { suit }),
				...(seat === undefined ? {} : { seat }),
				...(card === undefined ? {} : { card })
			};
		default:
			return null;
	}
}

export type TrickParty = PartyRules<
	TrickSetup,
	TrickGame,
	TrickAction,
	TrickSeatView,
	TrickTableView
>;

/** A trick-taking game as a party game, for the room server and the registry. */
export const trickParty = (rules: TrickRules): TrickParty => ({
	kind: rules.id,
	minPlayers: rules.setup.min,
	maxPlayers: rules.setup.max,
	parseSetup: (_, seats) => (seats >= rules.setup.min && seats <= rules.setup.max ? {} : null),
	start: (_, names, random) => startTricks(rules, seatNames(names), random),
	reads: (state) => (state as Partial<TrickGame> | undefined)?.format === TRICK_FORMAT,
	parseAction: parseTrickAction,
	act: trickAct,
	seatView: trickSeatView,
	tableView: trickTableView,
	over: (game) => game.phase === 'done',
	waitingOn: waitingFor
});
