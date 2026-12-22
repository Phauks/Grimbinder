/**
 * Insider as moves a seat makes, each player on their own device (Trevor, 2026-12-18: "Design
 * for multiple options"; core/party). The room server keeps the word, the roles and the clock
 * and sends each device only its own card. The questions are asked aloud, round the table or on
 * a call, and the Master says who found the word. Then the two votes, as
 * https://rulespal.com/insider/rulebook gives them: everyone but the finder says whether it was
 * them, then everyone points, the finder deciding a tie. The rules are insider.ts's.
 */
import { clockView, seatNames, topVoted, type ClockView } from '../one-night/table-votes.ts';
import type { Actor, PartyRules } from '../party/types.ts';
import {
	allSeen,
	canGuess,
	canPoint,
	cardOf,
	found,
	guesserVote,
	INSIDER_MIN_PLAYERS,
	nextRound,
	pointed,
	setupProblem,
	startClock,
	startInsider,
	stopClock,
	timeUp,
	type InsiderGame,
	type InsiderOutcome,
	type InsiderPhase,
	type InsiderSetup
} from './insider.ts';
import { castCount, isOut, yesCount } from './party-clock.ts';
import { anyPlayers, isSeconds, readSource } from './party-setup.ts';
import { MAX_PLAYERS, type Random } from './table.ts';

export type InsiderTableSetup = Omit<InsiderSetup, 'players'>;

export interface InsiderTable {
	game: InsiderGame;
	/** Which seats have looked at their card. */
	seen: boolean[];
	/** The first vote: is the finder the Insider? */
	judged: (boolean | null)[];
	/** The second vote: whom each points at. */
	points: (number | null)[];
	/** Those the second vote tied, for the finder to decide between. */
	tied?: number[];
}

export type InsiderAction =
	| { type: 'seen' }
	/** From the Master: this seat found the word. */
	| { type: 'found'; seat: number }
	| { type: 'judge'; yes: boolean }
	/** Whom this seat points at; from the finder once it is tied, who it is. */
	| { type: 'point'; seat: number }
	/** A device saw the clock run out. */
	| { type: 'time' }
	/** From the host: run or pause the clock. */
	| { type: 'clock'; run: boolean }
	/** From the host: go on without whoever the table is waiting for. */
	| { type: 'skip' }
	/** From the host: the next round, with a new word. */
	| { type: 'next' };

/** A round no device has touched yet; one phone passed round shows its game through this. */
export const freshInsider = (game: InsiderGame): InsiderTable => ({
	game,
	seen: game.players.map((_, seat) => seat < game.round.dealt),
	judged: game.players.map(() => null),
	points: game.players.map(() => null)
});

/** The first vote is in; a tie is not most. */
const judgedNow = (table: InsiderTable): InsiderTable => ({
	...table,
	game: guesserVote(table.game, yesCount(table.judged) * 2 > castCount(table.judged))
});

/** The second vote is in: whoever has the most, or the finder decides between those tied. */
function pointedNow(table: InsiderTable): InsiderTable {
	const top = topVoted(table.points);
	return top.length === 1
		? { ...table, game: pointed(table.game, top[0]) }
		: { ...table, tied: top.length ? top : canPoint(table.game) };
}

/** On without whoever is holding the table up. */
function skipped(table: InsiderTable, now: number): InsiderTable | string {
	const { game, tied } = table;
	switch (game.round.phase) {
		case 'deal':
			return { ...table, game: startClock(allSeen(game), now) };
		case 'guesser':
			return judgedNow(table);
		case 'point':
			// The finder has left a tie undecided: the first of those tied, round the table.
			return tied ? { ...table, game: pointed(game, tied[0]) } : pointedNow(table);
		default:
			return 'phase';
	}
}

export function insiderAct(
	table: InsiderTable,
	by: Actor,
	action: InsiderAction,
	random: Random,
	now: number
): InsiderTable | string {
	const { game } = table;
	const { round } = game;
	const { phase } = round;
	switch (action.type) {
		case 'skip':
			return by === 'host' ? skipped(table, now) : 'host';
		case 'next':
			if (by !== 'host') return 'host';
			return phase === 'done' ? freshInsider(nextRound(game, random)) : 'phase';
		case 'clock':
			if (by !== 'host') return 'host';
			if (phase !== 'ask') return 'phase';
			return { ...table, game: action.run ? startClock(game, now) : stopClock(game, now) };
		case 'time':
			if (phase !== 'ask') return 'phase';
			return isOut(round.clock, now) ? { ...table, game: timeUp(game) } : 'time';
	}
	if (by === 'host') return 'seat';
	switch (action.type) {
		case 'seen': {
			if (phase !== 'deal') return 'phase';
			const seen = table.seen.with(by, true);
			return { ...table, seen, game: seen.every(Boolean) ? startClock(allSeen(game), now) : game };
		}
		case 'found':
			if (phase !== 'ask') return 'phase';
			if (by !== round.master || !canGuess(game).includes(action.seat)) return 'seat';
			return { ...table, game: found(game, action.seat, now) };
		case 'judge': {
			if (phase !== 'guesser') return 'phase';
			if (by === round.guesser) return 'seat';
			const next = { ...table, judged: table.judged.with(by, action.yes) };
			return castCount(next.judged) === game.players.length - 1 ? judgedNow(next) : next;
		}
		case 'point': {
			if (phase !== 'point') return 'phase';
			if (table.tied) {
				if (by !== round.guesser || !table.tied.includes(action.seat)) return 'seat';
				return { ...table, game: pointed(game, action.seat) };
			}
			if (by === action.seat || !canPoint(game).includes(action.seat)) return 'seat';
			const next = { ...table, points: table.points.with(by, action.seat) };
			return next.points.every((p) => p !== null) ? pointedNow(next) : next;
		}
	}
}

/** What one seat may see: their card, and what they have done. */
export interface InsiderSeatView {
	seat: number;
	card: ReturnType<typeof cardOf>;
	seen: boolean;
	judged?: boolean;
	point?: number;
}

export function insiderSeatView(table: InsiderTable, seat: number): InsiderSeatView {
	const judged = table.judged[seat];
	const point = table.points[seat];
	return {
		seat,
		card: cardOf(table.game, seat),
		seen: table.seen[seat] ?? false,
		...(typeof judged === 'boolean' ? { judged } : {}),
		...(typeof point === 'number' ? { point } : {})
	};
}

export interface InsiderTableView {
	players: string[];
	phase: InsiderPhase;
	category?: string;
	clock: ClockView;
	/** Who has looked at their card. */
	seen: number[];
	master: number;
	/** Who found the word. */
	guesser?: number;
	/** Whom a tap may pick now: who found the word, or whom to point at. */
	offered: number[];
	/** The second vote tied: the finder decides between those offered. */
	tied: boolean;
	/** How many have voted, of how many who vote. */
	cast: number;
	voters: number;
	/** The round's end. */
	end?: { outcome: InsiderOutcome; insider: number; word: string };
}

function offeredNow({ game, tied }: InsiderTable): number[] {
	if (game.round.phase === 'ask') return canGuess(game);
	return game.round.phase === 'point' ? (tied ?? canPoint(game)) : [];
}

export function insiderTableView(table: InsiderTable, now: number): InsiderTableView {
	const { game, seen, judged, points, tied } = table;
	const { round } = game;
	const judging = round.phase === 'guesser';
	const view: InsiderTableView = {
		players: game.players,
		phase: round.phase,
		clock: clockView(round.clock, now)!,
		seen: seen.flatMap((on, seat) => (on ? [seat] : [])),
		master: round.master,
		offered: offeredNow(table),
		tied: tied !== undefined,
		cast: judging ? castCount(judged) : points.filter((p) => p !== null).length,
		voters: game.players.length - (judging ? 1 : 0)
	};
	if (round.category) view.category = round.category;
	if (round.guesser !== undefined) view.guesser = round.guesser;
	if (round.phase === 'done' && round.outcome)
		view.end = { outcome: round.outcome, insider: round.insider, word: round.word };
	return view;
}

export function insiderWaitingOn({ game, seen, judged, points, tied }: InsiderTable): number[] {
	const { phase, guesser } = game.round;
	switch (phase) {
		case 'deal':
			return seen.flatMap((on, seat) => (on ? [] : [seat]));
		case 'guesser':
			return judged.flatMap((v, seat) => (v === null && seat !== guesser ? [seat] : []));
		case 'point':
			if (tied) return guesser === undefined ? [] : [guesser];
			return points.flatMap((p, seat) => (p === null ? [seat] : []));
		default:
			return [];
	}
}

export function parseInsiderAction(raw: unknown): InsiderAction | null {
	if (typeof raw !== 'object' || raw === null) return null;
	const a = raw as Record<string, unknown>;
	switch (a.type) {
		case 'seen':
		case 'time':
		case 'skip':
		case 'next':
			return { type: a.type };
		case 'found':
		case 'point':
			return Number.isInteger(a.seat) ? { type: a.type, seat: a.seat as number } : null;
		case 'judge':
			return typeof a.yes === 'boolean' ? { type: 'judge', yes: a.yes } : null;
		case 'clock':
			return typeof a.run === 'boolean' ? { type: 'clock', run: a.run } : null;
		default:
			return null;
	}
}

export function parseInsiderSetup(raw: unknown, seats: number): InsiderTableSetup | null {
	const source = readSource(raw);
	if (!source) return null;
	const { raw: sent, ...words } = source;
	if (!isSeconds(sent.seconds)) return null;
	const setup: InsiderTableSetup = { ...words, seconds: sent.seconds };
	return setupProblem({ ...setup, players: anyPlayers(seats) }) ? null : setup;
}

/** Insider as a party game, for the room server and the registry. */
export const INSIDER_PARTY: PartyRules<
	InsiderTableSetup,
	InsiderTable,
	InsiderAction,
	InsiderSeatView,
	InsiderTableView
> = {
	kind: 'insider',
	minPlayers: INSIDER_MIN_PLAYERS,
	maxPlayers: MAX_PLAYERS,
	parseSetup: parseInsiderSetup,
	start: (setup, names, random) =>
		freshInsider(startInsider({ ...setup, players: seatNames(names) }, random)),
	parseAction: parseInsiderAction,
	act: insiderAct,
	seatView: (table, seat) => insiderSeatView(table, seat),
	tableView: insiderTableView,
	waitingOn: (table) => insiderWaitingOn(table)
};
