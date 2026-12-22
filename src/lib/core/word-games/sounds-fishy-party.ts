/**
 * Sounds Fishy as moves a seat makes, each player on their own device (core/party). The room
 * server knows the real answer and who the True Blue Kipper is: the Guesser is sent neither, nor
 * any answer until every player has given one, and what the whole table sees has them only once
 * the turn is over. The rules are sounds-fishy.ts's.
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
	setupProblem,
	skipped,
	SOUNDS_FISHY_MAX_PLAYERS,
	SOUNDS_FISHY_MIN_PLAYERS,
	startSoundsFishy,
	stopped,
	TURN_CHOICES,
	turnPoints,
	winners,
	type SoundsFishyGame,
	type SoundsFishyOutcome,
	type SoundsFishyPhase,
	type SoundsFishySetup
} from './sounds-fishy.ts';
import type { Random } from './table.ts';

export type SoundsFishyTableSetup = Omit<SoundsFishySetup, 'players'>;

/** `at` says which turn a device means, so two taps at once start one new turn, not two. */
export type SoundsFishyAction =
	| { type: 'answer'; at: number; text: string }
	/** The Guesser calls a seat's answer a fake. */
	| { type: 'call'; seat: number }
	/** The Guesser keeps what they have. */
	| { type: 'stop' }
	| { type: 'next'; at: number }
	/** From the host: another question for the same Guesser. */
	| { type: 'swap' }
	/** From the host: on without whoever left. */
	| { type: 'skip' };

export function soundsFishyAct(
	game: SoundsFishyGame,
	by: Actor,
	action: SoundsFishyAction,
	random: Random
): SoundsFishyGame | string {
	const { turn } = game;
	switch (action.type) {
		case 'answer':
			if (turn.phase !== 'answer' || action.at !== game.at) return 'phase';
			if (by === 'host' || !answering(game).includes(by)) return 'seat';
			if (by !== turn.kipper) {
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

/** What one seat may see beyond the table: the real answer, unless they are the Guesser. */
export interface SoundsFishySeatView {
	seat: number;
	/** The real answer, for everyone who may know it. */
	real?: string;
	/** They are the True Blue Kipper. */
	kipper?: true;
	/** What they answered. */
	answer?: string;
}

export function soundsFishySeatView({ turn }: SoundsFishyGame, seat: number): SoundsFishySeatView {
	if (seat === turn.guesser) return { seat };
	const answer = turn.answers[seat];
	return {
		seat,
		real: turn.question.answer,
		...(seat === turn.kipper ? { kipper: true } : {}),
		...(answer === null ? {} : { answer })
	};
}

/** One answer as the table sees it; `fake` once it is known. */
export interface ShownAnswer {
	seat: number;
	text: string;
	fake?: boolean;
	/** The Guesser called it. */
	called: boolean;
}

export interface SoundsFishyTableView {
	players: string[];
	phase: SoundsFishyPhase;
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
	kipper?: number;
	outcome?: SoundsFishyOutcome;
	points: number[];
	/** What this turn added to them. */
	added: number[];
	/** The game's end: who won. */
	winners: number[];
}

export function soundsFishyTableView(game: SoundsFishyGame): SoundsFishyTableView {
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
						...(done || turn.flipped.includes(seat) ? { fake: seat !== turn.kipper } : {})
					})),
		...(done ? { source: turn.question, kipper: turn.kipper, outcome: turn.outcome } : {}),
		points: game.points,
		added: done ? turnPoints(game) : game.players.map(() => 0),
		winners: winners(game)
	};
}

const isPlace = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0;

export function parseSoundsFishyAction(raw: unknown): SoundsFishyAction | null {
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

export function parseSoundsFishySetup(raw: unknown, seats: number): SoundsFishyTableSetup | null {
	if (typeof raw !== 'object' || raw === null) return null;
	const { turns, kind } = raw as Record<string, unknown>;
	if (typeof kind !== 'string' || !TURN_CHOICES.some((n) => n === turns)) return null;
	const setup = { turns: turns as number, kind };
	const players = Array.from({ length: seats }, (_, seat) => String(seat + 1));
	return setupProblem({ ...setup, players }) ? null : setup;
}

/** Sounds Fishy as a party game, for the room server and the registry. */
export const SOUNDS_FISHY_PARTY: PartyRules<
	SoundsFishyTableSetup,
	SoundsFishyGame,
	SoundsFishyAction,
	SoundsFishySeatView,
	SoundsFishyTableView
> = {
	kind: 'sounds-fishy',
	minPlayers: SOUNDS_FISHY_MIN_PLAYERS,
	maxPlayers: SOUNDS_FISHY_MAX_PLAYERS,
	parseSetup: parseSoundsFishySetup,
	start: (setup, names, random) =>
		startSoundsFishy({ ...setup, players: seatNames(names) }, random),
	parseAction: parseSoundsFishyAction,
	act: soundsFishyAct,
	seatView: soundsFishySeatView,
	tableView: soundsFishyTableView,
	waitingOn: (game) => (game.turn.phase === 'guess' ? [game.turn.guesser] : answering(game))
};
