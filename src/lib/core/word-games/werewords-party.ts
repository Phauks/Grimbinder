/**
 * Werewords as moves a seat makes, each player on their own device (Trevor, 2026-12-18: "Design
 * for multiple options"; core/party). The room server keeps the word, the roles and the clock
 * and sends each device only its own card. The questions are asked aloud, round the table or on
 * a call, and the Mayor's device is the answer board, each answer shown on every device. Once
 * the word is found the werewolves show themselves and each names the Seer; if it isn't,
 * everyone points at a werewolf. A tie names everyone tied, as
 * https://gamerules.com/rules/werewords/ gives it. The rules are werewords.ts's.
 */
import {
	clockView,
	fairVote,
	seatNames,
	topVoted,
	type ClockView
} from '../one-night/table-votes.ts';
import type { Actor, PartyRules } from '../party/types.ts';
import { isOut } from './party-clock.ts';
import { anyPlayers, isSeconds, readSource } from './party-setup.ts';
import type { Random } from './table.ts';
import {
	allSeen,
	answered,
	canAnswer,
	canName,
	cardOf,
	correct,
	namedSeer,
	nextRound,
	noOneNamed,
	pointedAt,
	setupProblem,
	startClock,
	startWerewords,
	stopClock,
	timeUp,
	WEREWORDS_MAX_PLAYERS,
	WEREWORDS_MIN_PLAYERS,
	type Answer,
	type AnswersLeft,
	type WerewordsGame,
	type WerewordsOutcome,
	type WerewordsPhase,
	type WerewordsSetup
} from './werewords.ts';

export type WerewordsTableSetup = Omit<WerewordsSetup, 'players'>;

export interface WerewordsTable {
	game: WerewordsGame;
	/** Which seats have looked at their card. */
	seen: boolean[];
	/** The Mayor's last answer. */
	last?: Answer;
	/** Whom each werewolf names as the Seer, or each player points at as a werewolf. */
	votes: (number | null)[];
}

export type WerewordsAction =
	| { type: 'seen' }
	/** From the Mayor. */
	| { type: 'answer'; answer: Answer }
	/** From the Mayor: someone said the word. */
	| { type: 'correct' }
	| { type: 'vote'; seat: number }
	/** A device saw the clock run out. */
	| { type: 'time' }
	/** From the host: run or pause the clock. */
	| { type: 'clock'; run: boolean }
	/** From the host: go on without whoever the table is waiting for. */
	| { type: 'skip' }
	/** From the host: the next round, with a new word. */
	| { type: 'next' };

/** A round no device has touched yet; one phone passed round shows its game through this. */
export const freshWerewords = (game: WerewordsGame): WerewordsTable => ({
	game,
	seen: game.players.map((_, seat) => seat < game.round.dealt),
	votes: game.players.map(() => null)
});

/** Who votes now: the werewolves once the word is found, everyone when it wasn't. */
function votersOf({ round, players }: WerewordsGame): number[] {
	if (round.phase === 'seer') return round.werewolves;
	return round.phase === 'werewolf' ? players.map((_, seat) => seat) : [];
}

/** Whom they may vote for: never the Mayor or a werewolf as the Seer, anyone as a werewolf. */
function offeredNow(game: WerewordsGame): number[] {
	const { phase, werewolves } = game.round;
	if (phase === 'seer') return canName(game).filter((seat) => !werewolves.includes(seat));
	return phase === 'werewolf' ? game.players.map((_, seat) => seat) : [];
}

/** The vote is in: all those tied show their card, so any one of them being right is enough. */
function counted(table: WerewordsTable): WerewordsTable {
	const { game, votes } = table;
	const { phase, seer, werewolves } = game.round;
	const top = topVoted(votes);
	if (!top.length) return { ...table, game: noOneNamed(game) };
	const right = top.find((seat) => (phase === 'seer' ? seat === seer : werewolves.includes(seat)));
	return { ...table, game: (phase === 'seer' ? namedSeer : pointedAt)(game, right ?? top[0]) };
}

export function werewordsAct(
	table: WerewordsTable,
	by: Actor,
	action: WerewordsAction,
	random: Random,
	now: number
): WerewordsTable | string {
	const { game } = table;
	const { round } = game;
	const { phase } = round;
	switch (action.type) {
		case 'skip':
			if (by !== 'host') return 'host';
			if (phase === 'deal') return { ...table, game: startClock(allSeen(game), now) };
			return phase === 'seer' || phase === 'werewolf' ? counted(table) : 'phase';
		case 'next':
			if (by !== 'host') return 'host';
			return phase === 'done' ? freshWerewords(nextRound(game, random)) : 'phase';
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
		case 'answer':
			if (phase !== 'ask') return 'phase';
			if (by !== round.mayor) return 'seat';
			if (!canAnswer(game, action.answer)) return 'answer';
			return { ...table, last: action.answer, game: answered(game, action.answer, now) };
		case 'correct':
			if (phase !== 'ask') return 'phase';
			return by === round.mayor ? { ...table, game: correct(game, now) } : 'seat';
		case 'vote': {
			const voters = votersOf(game);
			if (!voters.length) return 'phase';
			if (!voters.includes(by)) return 'seat';
			if (
				!fairVote(game.players.length, by, action.seat) ||
				!offeredNow(game).includes(action.seat)
			)
				return 'vote';
			const next = { ...table, votes: table.votes.with(by, action.seat) };
			return voters.every((seat) => next.votes[seat] !== null) ? counted(next) : next;
		}
	}
}

/** What one seat may see: their card, and what they have done. */
export interface WerewordsSeatView {
	seat: number;
	card: ReturnType<typeof cardOf>;
	seen: boolean;
	vote?: number;
}

export function werewordsSeatView(table: WerewordsTable, seat: number): WerewordsSeatView {
	const vote = table.votes[seat];
	return {
		seat,
		card: cardOf(table.game, seat),
		seen: table.seen[seat] ?? false,
		...(typeof vote === 'number' ? { vote } : {})
	};
}

export interface WerewordsTableView {
	players: string[];
	phase: WerewordsPhase;
	category?: string;
	clock: ClockView;
	/** The werewolves' talk over who the Seer is, once the word is found. */
	hunt?: ClockView;
	/** Who has looked at their card. */
	seen: number[];
	mayor: number;
	answers: AnswersLeft;
	/** The Mayor's last answer. */
	last?: Answer;
	/** Why the word was not found, once the vote is on. */
	ranOut?: 'time' | 'answers';
	/** Whom a vote may name now. */
	offered: number[];
	/** How many have voted, of how many who vote. */
	cast: number;
	voters: number;
	/** Once they show themselves: when the word is found, and at the end. */
	werewolves?: number[];
	/** The word, once it is found or the round is over. */
	word?: string;
	/** The round's end. */
	end?: { outcome: WerewordsOutcome; seer: number; named?: number };
}

export function werewordsTableView(table: WerewordsTable, now: number): WerewordsTableView {
	const { game, seen, last, votes } = table;
	const { round } = game;
	const { phase } = round;
	const view: WerewordsTableView = {
		players: game.players,
		phase,
		clock: clockView(round.clock, now)!,
		seen: seen.flatMap((on, seat) => (on ? [seat] : [])),
		mayor: round.mayor,
		answers: round.answers,
		offered: offeredNow(game),
		cast: votes.filter((v) => v !== null).length,
		voters: votersOf(game).length
	};
	if (round.category) view.category = round.category;
	if (last) view.last = last;
	if (round.ranOut) view.ranOut = round.ranOut;
	if (phase === 'seer') view.hunt = clockView(round.hunt, now);
	if (phase === 'seer' || phase === 'done') {
		view.werewolves = round.werewolves;
		view.word = round.word;
	}
	if (phase === 'done' && round.outcome)
		view.end = {
			outcome: round.outcome,
			seer: round.seer,
			...(round.named === undefined ? {} : { named: round.named })
		};
	return view;
}

export function werewordsWaitingOn({ game, seen, votes }: WerewordsTable): number[] {
	if (game.round.phase === 'deal') return seen.flatMap((on, seat) => (on ? [] : [seat]));
	return votersOf(game).filter((seat) => votes[seat] === null);
}

const ANSWERS: readonly unknown[] = ['yes', 'no', 'maybe', 'soClose'] satisfies Answer[];
const isAnswer = (v: unknown): v is Answer => ANSWERS.includes(v);

export function parseWerewordsAction(raw: unknown): WerewordsAction | null {
	if (typeof raw !== 'object' || raw === null) return null;
	const a = raw as Record<string, unknown>;
	switch (a.type) {
		case 'seen':
		case 'correct':
		case 'time':
		case 'skip':
		case 'next':
			return { type: a.type };
		case 'answer':
			return isAnswer(a.answer) ? { type: 'answer', answer: a.answer } : null;
		case 'vote':
			return Number.isInteger(a.seat) ? { type: 'vote', seat: a.seat as number } : null;
		case 'clock':
			return typeof a.run === 'boolean' ? { type: 'clock', run: a.run } : null;
		default:
			return null;
	}
}

export function parseWerewordsSetup(raw: unknown, seats: number): WerewordsTableSetup | null {
	const source = readSource(raw);
	if (!source) return null;
	const { raw: sent, ...words } = source;
	if (!isSeconds(sent.seconds)) return null;
	const setup: WerewordsTableSetup = { ...words, seconds: sent.seconds };
	return setupProblem({ ...setup, players: anyPlayers(seats) }) ? null : setup;
}

/** Werewords as a party game, for the room server and the registry. */
export const WEREWORDS_PARTY: PartyRules<
	WerewordsTableSetup,
	WerewordsTable,
	WerewordsAction,
	WerewordsSeatView,
	WerewordsTableView
> = {
	kind: 'werewords',
	minPlayers: WEREWORDS_MIN_PLAYERS,
	maxPlayers: WEREWORDS_MAX_PLAYERS,
	parseSetup: parseWerewordsSetup,
	start: (setup, names, random) =>
		freshWerewords(startWerewords({ ...setup, players: seatNames(names) }, random)),
	parseAction: parseWerewordsAction,
	act: werewordsAct,
	seatView: (table, seat) => werewordsSeatView(table, seat),
	tableView: werewordsTableView,
	waitingOn: (table) => werewordsWaitingOn(table)
};
