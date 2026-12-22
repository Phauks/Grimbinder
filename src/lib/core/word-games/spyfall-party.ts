/**
 * Spyfall as moves a seat makes, each player on their own device (Trevor, 2026-12-18: "Design
 * for multiple options"; core/party). The room server keeps the place, the roles and the clock
 * and sends each device only its own card. The questions are asked aloud, round the table or on
 * a call; whoever asks taps who answered. An accusation stops the clock and everyone but the
 * accused says yes or no, the accuser's own counted as a yes; the clock runs on when it fails.
 * The Spy says so to name the place, and then may not take it back. The rules are spyfall.ts's.
 */
import { clockView, fairVote, seatNames, typed, type ClockView } from '../one-night/table-votes.ts';
import type { Actor, PartyRules } from '../party/types.ts';
import { castCount, isOut, yesCount } from './party-clock.ts';
import { anyPlayers, isSeconds } from './party-setup.ts';
import {
	accusationVote,
	accuse,
	allSeen,
	answered,
	canAsk,
	cardOf,
	finalAccusation,
	guessPlace,
	nextRound,
	roundPoints,
	setupProblem,
	spyGuesses,
	SPYFALL_MAX_PLAYERS,
	SPYFALL_PLACES,
	startClock,
	startSpyfall,
	stopClock,
	timeUp,
	type SpyfallGame,
	type SpyfallOutcome,
	type SpyfallPhase,
	type SpyfallSetup
} from './spyfall.ts';
import { MIN_PLAYERS, type Random } from './table.ts';

export type SpyfallTableSetup = Omit<SpyfallSetup, 'players'>;

/** An accusation the table is voting on; `votes` holds no one's for the accused. */
export interface Accusing {
	by: number;
	seat: number;
	votes: (boolean | null)[];
}

export interface SpyfallTable {
	game: SpyfallGame;
	/** Which seats have looked at their card. */
	seen: boolean[];
	accusing?: Accusing;
}

export type SpyfallAction =
	| { type: 'seen' }
	/** From whoever asks: this seat answered, and asks next. */
	| { type: 'answered'; seat: number }
	| { type: 'accuse'; seat: number }
	/** A yes or no to the accusation of `seat`. */
	| { type: 'vote'; seat: number; yes: boolean }
	/** Once time is up, from the seat whose turn it is: accuse no one. */
	| { type: 'pass' }
	/** From the Spy: stop the clock to name the place. */
	| { type: 'know' }
	| { type: 'guess'; place: string }
	/** A device saw the clock run out. */
	| { type: 'time' }
	/** From the host: run or pause the clock. */
	| { type: 'clock'; run: boolean }
	/** From the host: go on without whoever the table is waiting for. */
	| { type: 'skip' }
	/** From the host: the next round, with a new place. */
	| { type: 'next' };

/** A round no device has touched yet; one phone passed round shows its game through this. */
export const freshSpyfall = (game: SpyfallGame): SpyfallTable => ({
	game,
	seen: game.players.map((_, seat) => seat < game.round.dealt)
});

const accusing = (game: SpyfallGame, by: number, seat: number): Accusing => ({
	by,
	seat,
	votes: game.players.map((_, voter) => (voter === by ? true : null))
});

/** The vote is in: most of the table but the accused ends the round, else play goes on. */
function counted({ game, seen }: SpyfallTable, vote: Accusing, now: number): SpyfallTable {
	const carried = yesCount(vote.votes) * 2 > game.players.length - 1;
	if (game.round.phase === 'final')
		return { seen, game: finalAccusation(game, vote.seat, carried) };
	const next = accusationVote(game, vote.by, vote.seat, carried);
	return { seen, game: carried ? next : startClock(next, now) };
}

/** On without whoever is holding the table up. */
function skipped(table: SpyfallTable, now: number): SpyfallTable | string {
	const { game } = table;
	if (table.accusing) return counted(table, table.accusing, now);
	switch (game.round.phase) {
		case 'deal':
			return { ...table, game: startClock(allSeen(game), now) };
		case 'ask':
			return { ...table, game: answered(game, canAsk(game)[0]) };
		case 'guess':
			return { ...table, game: guessPlace(game, '') };
		case 'final':
			return { ...table, game: finalAccusation(game, null, false) };
		default:
			return 'phase';
	}
}

export function spyfallAct(
	table: SpyfallTable,
	by: Actor,
	action: SpyfallAction,
	random: Random,
	now: number
): SpyfallTable | string {
	const { game } = table;
	const { round } = game;
	const { phase } = round;
	switch (action.type) {
		case 'skip':
			return by === 'host' ? skipped(table, now) : 'host';
		case 'next':
			if (by !== 'host') return 'host';
			return phase === 'done' ? freshSpyfall(nextRound(game, random)) : 'phase';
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
		case 'answered':
			if (phase !== 'ask') return 'phase';
			if (by !== round.asking) return 'turn';
			return canAsk(game).includes(action.seat)
				? { ...table, game: answered(game, action.seat) }
				: 'seat';
		case 'accuse': {
			if (table.accusing) return 'phase';
			if (!fairVote(game.players.length, by, action.seat)) return 'vote';
			const vote = accusing(game, by, action.seat);
			if (phase === 'final') return by === round.finalTurn ? { ...table, accusing: vote } : 'turn';
			if (phase !== 'ask') return 'phase';
			// Each player may stop the clock to accuse once a round.
			return round.accusers.includes(by)
				? 'used'
				: { ...table, game: accuse(game, now), accusing: vote };
		}
		case 'vote': {
			const current = table.accusing;
			if (!current || current.seat !== action.seat) return 'phase';
			if (by === current.seat || by === current.by) return 'seat';
			const vote = { ...current, votes: current.votes.with(by, action.yes) };
			return castCount(vote.votes) === game.players.length - 1
				? counted(table, vote, now)
				: { ...table, accusing: vote };
		}
		case 'pass':
			if (phase !== 'final' || table.accusing) return 'phase';
			return by === round.finalTurn
				? { ...table, game: finalAccusation(game, null, false) }
				: 'turn';
		case 'know':
			if (phase !== 'ask') return 'phase';
			return by === round.spy ? { ...table, game: spyGuesses(game, now) } : 'seat';
		case 'guess':
			if (phase !== 'guess') return 'phase';
			if (by !== round.spy) return 'seat';
			return SPYFALL_PLACES.some((p) => p.name === action.place)
				? { ...table, game: guessPlace(game, action.place) }
				: 'place';
	}
}

/** What one seat may see: their card, and what they have done. */
export interface SpyfallSeatView {
	seat: number;
	card: ReturnType<typeof cardOf>;
	seen: boolean;
	/** Their yes or no to the accusation on now. */
	vote?: boolean;
}

export function spyfallSeatView(table: SpyfallTable, seat: number): SpyfallSeatView {
	const vote = table.accusing?.votes[seat];
	return {
		seat,
		card: cardOf(table.game, seat),
		seen: table.seen[seat] ?? false,
		...(typeof vote === 'boolean' ? { vote } : {})
	};
}

export interface SpyfallTableView {
	players: string[];
	phase: SpyfallPhase;
	clock: ClockView;
	/** Who has looked at their card. */
	seen: number[];
	/** During the questions: who asks, and whom they may ask. */
	asking?: number;
	mayAsk: number[];
	/** Who has stopped the clock to accuse this round, which each may do once. */
	accusers: number[];
	/** Once time is up: whose turn it is to accuse. */
	finalTurn?: number;
	/** The accusation the table is voting on, and how many of `voters` have said. */
	accusing?: { by: number; seat: number; cast: number; voters: number };
	points: number[];
	/** Who the Spy is, once they stop the clock to name the place, or the round is over. */
	spy?: number;
	/** The round's end. */
	end?: {
		outcome: SpyfallOutcome;
		place: string;
		accused?: number;
		guess?: string;
		added: number[];
	};
}

export function spyfallTableView(
	{ game, seen, accusing: vote }: SpyfallTable,
	now: number
): SpyfallTableView {
	const { round } = game;
	const { phase } = round;
	const view: SpyfallTableView = {
		players: game.players,
		phase,
		clock: clockView(round.clock, now)!,
		seen: seen.flatMap((on, seat) => (on ? [seat] : [])),
		mayAsk: phase === 'ask' ? canAsk(game) : [],
		accusers: round.accusers,
		points: game.points
	};
	if (phase === 'ask') view.asking = round.asking;
	if (phase === 'final') view.finalTurn = round.finalTurn;
	if (vote)
		view.accusing = {
			by: vote.by,
			seat: vote.seat,
			cast: castCount(vote.votes),
			voters: game.players.length - 1
		};
	if (phase === 'guess' || phase === 'done') view.spy = round.spy;
	if (phase === 'done' && round.outcome)
		view.end = {
			outcome: round.outcome,
			place: round.place,
			...(round.accused === undefined ? {} : { accused: round.accused }),
			...(round.guess ? { guess: round.guess } : {}),
			added: roundPoints(game)
		};
	return view;
}

export function spyfallWaitingOn({ game, seen, accusing: vote }: SpyfallTable): number[] {
	const { round } = game;
	if (vote)
		return vote.votes.flatMap((v, seat) => (v === null && seat !== vote.seat ? [seat] : []));
	switch (round.phase) {
		case 'deal':
			return seen.flatMap((on, seat) => (on ? [] : [seat]));
		case 'ask':
			return [round.asking];
		case 'guess':
			return [round.spy];
		case 'final':
			return round.finalTurn === undefined ? [] : [round.finalTurn];
		default:
			return [];
	}
}

export function parseSpyfallAction(raw: unknown): SpyfallAction | null {
	if (typeof raw !== 'object' || raw === null) return null;
	const a = raw as Record<string, unknown>;
	const seat = Number.isInteger(a.seat) ? (a.seat as number) : undefined;
	switch (a.type) {
		case 'seen':
		case 'pass':
		case 'know':
		case 'time':
		case 'skip':
		case 'next':
			return { type: a.type };
		case 'answered':
		case 'accuse':
			return seat === undefined ? null : { type: a.type, seat };
		case 'vote':
			return seat === undefined || typeof a.yes !== 'boolean'
				? null
				: { type: 'vote', seat, yes: a.yes };
		case 'clock':
			return typeof a.run === 'boolean' ? { type: 'clock', run: a.run } : null;
		case 'guess': {
			const place = typed(a.place, 60);
			return place ? { type: 'guess', place } : null;
		}
		default:
			return null;
	}
}

export function parseSpyfallSetup(raw: unknown, seats: number): SpyfallTableSetup | null {
	if (typeof raw !== 'object' || raw === null) return null;
	const { seconds } = raw as Record<string, unknown>;
	if (!isSeconds(seconds)) return null;
	return setupProblem({ seconds, players: anyPlayers(seats) }) ? null : { seconds };
}

/** Spyfall as a party game, for the room server and the registry. */
export const SPYFALL_PARTY: PartyRules<
	SpyfallTableSetup,
	SpyfallTable,
	SpyfallAction,
	SpyfallSeatView,
	SpyfallTableView
> = {
	kind: 'spyfall',
	minPlayers: MIN_PLAYERS,
	maxPlayers: SPYFALL_MAX_PLAYERS,
	parseSetup: parseSpyfallSetup,
	start: (setup, names, random) =>
		freshSpyfall(startSpyfall({ ...setup, players: seatNames(names) }, random)),
	parseAction: parseSpyfallAction,
	act: spyfallAct,
	seatView: (table, seat) => spyfallSeatView(table, seat),
	tableView: spyfallTableView,
	waitingOn: (table) => spyfallWaitingOn(table)
};
