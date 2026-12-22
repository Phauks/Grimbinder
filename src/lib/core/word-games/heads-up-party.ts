/**
 * Heads Up! as moves a seat makes, each player on their own device (Trevor, 2026-12-22: "the
 * player didn't see the word but other ppl did"; core/party). The room server keeps the word and
 * sends it to every seat but the guesser's; what the whole table sees never has it while the
 * clock runs, so a shared screen shows the guesser nothing either. The rules are heads-up.ts's.
 */
import { clockView, seatNames, type ClockView } from '../one-night/table-votes.ts';
import type { Actor, PartyRules } from '../party/types.ts';
import {
	category,
	countOf,
	endTurn,
	HEADS_UP_MIN_PLAYERS,
	leaders,
	markWord,
	nextRound,
	nextTurn,
	remarkWord,
	setupProblem,
	startHeadsUp,
	startTurn,
	type HeadsUpGame,
	type HeadsUpPhase,
	type HeadsUpSetup,
	type HeadsUpWord
} from './heads-up.ts';
import { isOut } from './party-clock.ts';
import { anyPlayers, isSeconds, readSource } from './party-setup.ts';
import { MAX_PLAYERS, type Random } from './table.ts';

export type HeadsUpTableSetup = Omit<HeadsUpSetup, 'players'>;

/**
 * `at` and `turn` say which word or turn a device means, so two players tapping at once mark
 * one word, not two.
 */
export type HeadsUpAction =
	/** The guesser is ready: the clock starts. */
	| { type: 'start' }
	| { type: 'mark'; at: number; got: boolean }
	/** A device saw the clock run out. */
	| { type: 'time' }
	| { type: 'remark'; at: number }
	/** On to the next guesser. */
	| { type: 'next'; turn: number }
	/** From the host: on without a guesser who left, or a turn ended early. */
	| { type: 'skip' }
	/** From the host: another round. */
	| { type: 'round' };

export function headsUpAct(
	game: HeadsUpGame,
	by: Actor,
	action: HeadsUpAction,
	random: Random,
	now: number
): HeadsUpGame | string {
	const { turn } = game;
	switch (action.type) {
		case 'skip':
			if (by !== 'host') return 'host';
			if (turn.phase === 'play') return endTurn(game);
			return turn.phase === 'ready' ? nextTurn(game) : 'phase';
		case 'round':
			if (by !== 'host') return 'host';
			return turn.phase === 'done' ? nextRound(game) : 'phase';
		case 'start':
			if (turn.phase !== 'ready') return 'phase';
			return by === turn.seat ? startTurn(game, now, random) : 'seat';
		case 'mark':
			if (turn.phase !== 'play') return 'phase';
			if (action.at !== turn.words.length) return 'word';
			// The guesser may pass, but only the others know a guess is right.
			if (by === 'host' || (by === turn.seat && action.got)) return 'seat';
			return markWord(game, action.got, now, random);
		case 'time':
			if (turn.phase !== 'play') return 'phase';
			return isOut(turn.clock, now) ? endTurn(game) : 'time';
		case 'remark':
			if (turn.phase !== 'review' || !turn.words[action.at]) return 'phase';
			return remarkWord(game, action.at);
		case 'next':
			return turn.phase === 'review' && action.turn === turn.seat ? nextTurn(game) : 'phase';
	}
}

/** What one seat may see beyond the table: the word, unless they are guessing it. */
export interface HeadsUpSeatView {
	seat: number;
	word?: string;
}

export function headsUpSeatView({ turn }: HeadsUpGame, seat: number): HeadsUpSeatView {
	return turn.word === undefined || seat === turn.seat ? { seat } : { seat, word: turn.word };
}

export interface HeadsUpTableView {
	players: string[];
	phase: HeadsUpPhase;
	category?: string;
	/** Whose turn it is to guess. */
	turn: number;
	got: number;
	passed: number;
	clock: ClockView;
	/** The turn's words, once it is over. */
	words?: HeadsUpWord[];
	points: number[];
	/** What this round has added to them. */
	added: number[];
	/** The round's end: who has the most points. */
	leaders?: number[];
}

export function headsUpTableView(game: HeadsUpGame, now: number): HeadsUpTableView {
	const { turn } = game;
	const name = category(game);
	return {
		players: game.players,
		phase: turn.phase,
		...(name ? { category: name } : {}),
		turn: turn.seat,
		got: countOf(turn.words, true),
		passed: countOf(turn.words, false),
		clock: clockView(turn.clock, now)!,
		...(turn.phase === 'review' ? { words: turn.words } : {}),
		points: game.points,
		added: game.added,
		...(turn.phase === 'done' ? { leaders: leaders(game) } : {})
	};
}

const isPlace = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0;

export function parseHeadsUpAction(raw: unknown): HeadsUpAction | null {
	if (typeof raw !== 'object' || raw === null) return null;
	const a = raw as Record<string, unknown>;
	switch (a.type) {
		case 'start':
		case 'time':
		case 'skip':
		case 'round':
			return { type: a.type };
		case 'mark':
			return isPlace(a.at) && typeof a.got === 'boolean'
				? { type: 'mark', at: a.at, got: a.got }
				: null;
		case 'remark':
			return isPlace(a.at) ? { type: 'remark', at: a.at } : null;
		case 'next':
			return isPlace(a.turn) ? { type: 'next', turn: a.turn } : null;
		default:
			return null;
	}
}

export function parseHeadsUpSetup(raw: unknown, seats: number): HeadsUpTableSetup | null {
	const source = readSource(raw);
	if (!source) return null;
	const { raw: sent, ...words } = source;
	if (!isSeconds(sent.seconds)) return null;
	const setup: HeadsUpTableSetup = { ...words, seconds: sent.seconds };
	return setupProblem({ ...setup, players: anyPlayers(seats) }) ? null : setup;
}

/** Heads Up! as a party game, for the room server and the registry. */
export const HEADS_UP_PARTY: PartyRules<
	HeadsUpTableSetup,
	HeadsUpGame,
	HeadsUpAction,
	HeadsUpSeatView,
	HeadsUpTableView
> = {
	kind: 'heads-up',
	minPlayers: HEADS_UP_MIN_PLAYERS,
	maxPlayers: MAX_PLAYERS,
	parseSetup: parseHeadsUpSetup,
	start: (setup, names) => startHeadsUp({ ...setup, players: seatNames(names) }),
	parseAction: parseHeadsUpAction,
	act: headsUpAct,
	seatView: headsUpSeatView,
	tableView: headsUpTableView,
	waitingOn: ({ turn }) => (turn.phase === 'ready' ? [turn.seat] : [])
};
