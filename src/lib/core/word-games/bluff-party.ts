/**
 * A game of made-up answers (`bluff.ts`) as moves a seat makes, each player on their own device
 * (core/party). The room server knows the real answer and who gives it: the player guessing is
 * sent neither, nor any answer until every player has given one, and what the whole table sees
 * has them only once the turn is over.
 */
import { seatNames } from '../one-night/table-votes.ts';
import type { Actor, PartyRules } from '../party/types.ts';
import type { Question } from './questions.ts';
import {
	answered,
	answering,
	answerProblem,
	called,
	closedAnswers,
	nextTurn,
	BLUFF_FORMAT,
	bluffProblem,
	isOver,
	skipped,
	startBluff,
	stopped,
	turnPoints,
	winners,
	type BluffGame,
	type BluffOutcome,
	type BluffPhase,
	type BluffSetup
} from './bluff.ts';
import { readQuestionKinds } from './data-pack.ts';
import type { BluffRules } from './bluff-rules.ts';
import { anyPlayers } from './party-setup.ts';
import type { Random } from './table.ts';

export type BluffTableSetup = Omit<BluffSetup, 'players'>;

/** `at` says which turn a device means, so two taps at once start one new turn, not two. */
export type BluffAction =
	| { type: 'answer'; at: number; text: string }
	/** The guesser calls a seat's answer a fake. */
	| { type: 'call'; seat: number }
	/** The guesser keeps what they have. */
	| { type: 'stop' }
	| { type: 'next'; at: number }
	/** From the host: another question for the same guesser. */
	| { type: 'swap' }
	/** From the host: on without whoever left. */
	| { type: 'skip' };

export function bluffAct(
	game: BluffGame,
	by: Actor,
	action: BluffAction,
	random: Random
): BluffGame | string {
	const { turn } = game;
	switch (action.type) {
		case 'answer':
			if (turn.phase !== 'answer' || action.at !== game.at) return 'phase';
			if (by === 'host' || !answering(game).includes(by)) return 'seat';
			if (by !== turn.honest) {
				const problem = answerProblem(game, action.text);
				if (problem) return problem;
			}
			return answered(game, by, action.text);
		case 'call':
			if (turn.phase !== 'guess') return 'phase';
			if (by !== turn.guesser) return 'seat';
			if (!turn.order.includes(action.seat) || turn.flipped.includes(action.seat)) return 'answer';
			return called(game, action.seat);
		case 'stop':
			if (turn.phase !== 'guess') return 'phase';
			return by === turn.guesser ? stopped(game) : 'seat';
		case 'next':
			if (turn.phase !== 'done' || action.at !== game.at) return 'phase';
			return nextTurn(game, random);
		case 'swap':
			if (by !== 'host') return 'host';
			return turn.phase === 'answer' ? skipped(game, random) : 'phase';
		case 'skip': {
			if (by !== 'host') return 'host';
			if (turn.phase === 'guess') return stopped(game);
			if (turn.phase !== 'answer') return 'phase';
			const next = closedAnswers(game);
			return next === game ? 'answers' : next;
		}
	}
}

/** What one seat may see beyond the table: the real answer, unless they are the guesser. */
export interface BluffSeatView {
	seat: number;
	/** The real answer, for everyone who may know it. */
	real?: string;
	/** Theirs is the real answer. */
	honest?: true;
	/** What they answered. */
	answer?: string;
}

export function bluffSeatView({ turn }: BluffGame, seat: number): BluffSeatView {
	if (seat === turn.guesser) return { seat };
	const answer = turn.answers[seat];
	return {
		seat,
		real: turn.question.answer,
		...(seat === turn.honest ? { honest: true } : {}),
		...(answer === null ? {} : { answer })
	};
}

/** One answer as the table sees it; `fake` once it is known. */
export interface ShownAnswer {
	seat: number;
	text: string;
	fake?: boolean;
	/** The guesser called it. */
	called: boolean;
}

export interface BluffTableView {
	players: string[];
	phase: BluffPhase;
	guesser: number;
	question: string;
	/** Which turn this is, of how many. */
	at: number;
	turns: number;
	/** How many have answered, of how many. */
	given: number;
	of: number;
	/** Every answer, once all are in. */
	answers: ShownAnswer[];
	/** Where the answer comes from, once the turn is over. */
	source?: Question;
	honest?: number;
	outcome?: BluffOutcome;
	points: number[];
	/** What this turn added to them. */
	added: number[];
	/** The game's end: who won. */
	winners: number[];
}

export function bluffTableView(game: BluffGame): BluffTableView {
	const { turn } = game;
	const done = turn.phase === 'done';
	const others = game.players.length - 1;
	return {
		players: game.players,
		phase: turn.phase,
		guesser: turn.guesser,
		question: turn.question.question,
		at: game.at,
		turns: game.turns * game.players.length,
		given: others - answering(game).length,
		of: others,
		answers:
			turn.phase === 'answer'
				? []
				: turn.order.map((seat) => ({
						seat,
						text: turn.answers[seat] ?? '',
						called: turn.flipped.includes(seat),
						...(done || turn.flipped.includes(seat) ? { fake: seat !== turn.honest } : {})
					})),
		...(done ? { source: turn.question, honest: turn.honest, outcome: turn.outcome } : {}),
		points: game.points,
		added: done ? turnPoints(game) : game.players.map(() => 0),
		winners: winners(game)
	};
}

const isPlace = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0;

export function parseBluffAction(raw: unknown): BluffAction | null {
	if (typeof raw !== 'object' || raw === null) return null;
	const a = raw as Record<string, unknown>;
	switch (a.type) {
		case 'stop':
		case 'swap':
		case 'skip':
			return { type: a.type };
		case 'answer':
			return isPlace(a.at) && typeof a.text === 'string'
				? { type: 'answer', at: a.at, text: a.text }
				: null;
		case 'call':
			return isPlace(a.seat) ? { type: 'call', seat: a.seat } : null;
		case 'next':
			return isPlace(a.at) ? { type: 'next', at: a.at } : null;
		default:
			return null;
	}
}

export function parseBluffSetup(
	rules: BluffRules,
	raw: unknown,
	seats: number
): BluffTableSetup | null {
	if (typeof raw !== 'object' || raw === null) return null;
	const { turns, kind, packs } = raw as Record<string, unknown>;
	if (typeof kind !== 'string' || !Number.isInteger(turns)) return null;
	const sent = packs === undefined ? undefined : readQuestionKinds(packs);
	if (packs !== undefined && !sent) return null;
	const setup = { turns: turns as number, kind, ...(sent ? { packs: sent } : {}) };
	if (setup.turns < 1 || setup.turns > rules.turns.most) return null;
	return bluffProblem(rules, { ...setup, players: anyPlayers(seats) }) ? null : setup;
}

export type BluffParty = PartyRules<
	BluffTableSetup,
	BluffGame,
	BluffAction,
	BluffSeatView,
	BluffTableView
>;

/** A game of made-up answers as a party game, for the room server and the registry. */
export const bluffParty = (rules: BluffRules): BluffParty => ({
	kind: rules.id,
	minPlayers: rules.setup.min,
	maxPlayers: rules.setup.max,
	parseSetup: (raw, seats) => parseBluffSetup(rules, raw, seats),
	start: (setup, names, random) =>
		startBluff(rules, { ...setup, players: seatNames(names) }, random),
	reads: (state) => (state as Partial<BluffGame> | undefined)?.format === BLUFF_FORMAT,
	parseAction: parseBluffAction,
	act: bluffAct,
	seatView: bluffSeatView,
	tableView: bluffTableView,
	over: isOver,
	waitingOn: (game) => (game.turn.phase === 'guess' ? [game.turn.guesser] : answering(game))
});
