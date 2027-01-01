/**
 * A secret word game of questions (`ask.ts`) as moves a seat makes, each player on their own
 * device (Trevor, 2026-12-18: "Design for multiple options"; core/party). The room server keeps
 * the word, the roles and the clock, and sends each device only its own card. The questions are
 * asked aloud, round the table or on a call; whoever answers them gives each counted answer on
 * their device, for every device to show, and says when the word is found. Then everyone who
 * votes does so from their own device.
 */
import {
	clockView,
	fairVote,
	seatNames,
	topVoted,
	type ClockView
} from '../one-night/table-votes.ts';
import type { Actor, PartyRules } from '../party/types.ts';
import type { AskRules } from './ask-rules.ts';
import {
	allLooked,
	answered,
	ASK_FORMAT,
	askCard,
	askProblem,
	askTimeUp,
	askWinner,
	canAnswer,
	canFind,
	canName,
	finderCounts,
	finderJudged,
	foundWord,
	namers,
	nameSeat,
	nameSeats,
	nextAsk,
	runClock,
	searchOf,
	startAsk,
	type Answer,
	type AnswersLeft,
	type AskCard,
	type AskGame,
	type AskOutcome,
	type AskPhase,
	type AskSetup
} from './ask.ts';
import { castCount, isOut, yesCount } from './party-clock.ts';
import { anyPlayers, isSeconds, readSource } from './party-setup.ts';
import type { Random } from './table.ts';

export type AskTableSetup = Omit<AskSetup, 'players'>;

export interface AskTable {
	game: AskGame;
	/** Which seats have looked at their card. */
	seen: boolean[];
	/** The last counted answer. */
	last?: Answer;
	/** The vote on whoever found the word: is it them? */
	judged: (boolean | null)[];
	/** Whom each names. */
	votes: (number | null)[];
	/** Those the vote tied, for whoever found the word to decide between. */
	tied?: number[];
}

export type AskAction =
	| { type: 'seen' }
	/** From the one who answers. */
	| { type: 'answer'; answer: Answer }
	/** From the one who answers: the word is found, by this seat where that counts. */
	| { type: 'found'; seat?: number }
	| { type: 'judge'; yes: boolean }
	/** Whom this seat names; from whoever found the word once it is tied, who it is. */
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
export const freshAsk = (game: AskGame): AskTable => ({
	game,
	seen: game.players.map((_, seat) => seat < game.round.dealt),
	judged: game.players.map(() => null),
	votes: game.players.map(() => null)
});

/** The vote on whoever found the word is in; a tie is not most. */
const judgedNow = (table: AskTable): AskTable => ({
	...table,
	game: finderJudged(table.game, yesCount(table.judged) * 2 > castCount(table.judged))
});

/** The vote is in: whoever has the most, a tie being the finder's to decide, or naming them all. */
function votedNow(table: AskTable): AskTable {
	const { game } = table;
	const top = topVoted(table.votes);
	if (game.round.finder === undefined || top.length === 1)
		return { ...table, game: nameSeats(game, top) };
	return { ...table, tied: top.length ? top : canName(game) };
}

/** Everyone has looked, so the clock runs. */
const begun = (game: AskGame, now: number): AskGame => runClock(allLooked(game), true, now);

/** On without whoever is holding the table up. */
function skipped(table: AskTable, now: number): AskTable | string {
	const { game, tied } = table;
	switch (game.round.phase) {
		case 'deal':
			return { ...table, game: begun(game, now) };
		case 'finder':
			return judgedNow(table);
		case 'name':
			// Whoever found the word has left a tie undecided: the first tied, round the table.
			return tied ? { ...table, game: nameSeat(game, tied[0]) } : votedNow(table);
		default:
			return 'phase';
	}
}

export function askAct(
	table: AskTable,
	by: Actor,
	action: AskAction,
	random: Random,
	now: number
): AskTable | string {
	const { game } = table;
	const { round } = game;
	const { phase } = round;
	switch (action.type) {
		case 'skip':
			return by === 'host' ? skipped(table, now) : 'host';
		case 'next':
			if (by !== 'host') return 'host';
			return phase === 'done' ? freshAsk(nextAsk(game, random)) : 'phase';
		case 'clock':
			if (by !== 'host') return 'host';
			return phase === 'ask' ? { ...table, game: runClock(game, action.run, now) } : 'phase';
		case 'time':
			if (phase !== 'ask') return 'phase';
			return isOut(round.clock, now) ? { ...table, game: askTimeUp(game, now) } : 'time';
	}
	if (by === 'host') return 'seat';
	switch (action.type) {
		case 'seen': {
			if (phase !== 'deal') return 'phase';
			const seen = table.seen.with(by, true);
			return { ...table, seen, game: seen.every(Boolean) ? begun(game, now) : game };
		}
		case 'answer':
			if (phase !== 'ask') return 'phase';
			if (by !== round.answerer) return 'seat';
			if (!canAnswer(game, action.answer)) return 'answer';
			return { ...table, last: action.answer, game: answered(game, action.answer, now) };
		case 'found':
			if (phase !== 'ask') return 'phase';
			if (by !== round.answerer) return 'seat';
			if (!finderCounts(game)) return { ...table, game: foundWord(game, now) };
			if (action.seat === undefined || !canFind(game).includes(action.seat)) return 'seat';
			return { ...table, game: foundWord(game, now, action.seat) };
		case 'judge': {
			if (phase !== 'finder') return 'phase';
			if (by === round.finder) return 'seat';
			const next = { ...table, judged: table.judged.with(by, action.yes) };
			return castCount(next.judged) === game.players.length - 1 ? judgedNow(next) : next;
		}
		case 'vote':
			return phase === 'name' ? named(table, by, action.seat) : 'phase';
	}
}

/** A seat names someone, or whoever found the word decides a tie. */
function named(table: AskTable, by: number, seat: number): AskTable | string {
	const { game, tied } = table;
	if (tied) {
		if (by !== game.round.finder) return 'seat';
		return tied.includes(seat) ? { ...table, game: nameSeat(game, seat) } : 'vote';
	}
	const voters = namers(game);
	if (!voters.includes(by)) return 'seat';
	if (!fairVote(game.players.length, by, seat) || !canName(game).includes(seat)) return 'vote';
	const next = { ...table, votes: table.votes.with(by, seat) };
	return voters.every((voter) => next.votes[voter] !== null) ? votedNow(next) : next;
}

/** What one seat may see: their card, and what they have done. */
export interface AskSeatView {
	seat: number;
	card: AskCard;
	seen: boolean;
	judged?: boolean;
	vote?: number;
}

export function askSeatView(table: AskTable, seat: number): AskSeatView {
	const judged = table.judged[seat];
	const vote = table.votes[seat];
	return {
		seat,
		card: askCard(table.game, seat),
		seen: table.seen[seat] ?? false,
		...(typeof judged === 'boolean' ? { judged } : {}),
		...(typeof vote === 'number' ? { vote } : {})
	};
}

export interface AskTableView {
	players: string[];
	phase: AskPhase;
	category?: string;
	clock: ClockView;
	/** The clock of the role that talks over whom to name. */
	talk?: ClockView;
	/** Who has looked at their card. */
	seen: number[];
	answerer: number;
	answers?: AnswersLeft;
	/** The last counted answer. */
	last?: Answer;
	/** Why the word was not found. */
	ranOut?: 'time' | 'answers';
	/** Who found the word, where that counts. */
	finder?: number;
	/** The role looked for, and the one that names it where that isn't everyone. */
	search?: { seek: string; by?: string };
	/** Who names them now: a role's seats once it has shown itself, or everyone. */
	namers: number[];
	/** Whom a tap may pick now: who found the word, or whom to name. */
	offered: number[];
	/** The vote tied: whoever found the word decides between those offered. */
	tied: boolean;
	/** How many have voted, of how many who vote. */
	cast: number;
	voters: number;
	/** The word, once it is found or the round is over. */
	word?: string;
	/** The round's end: how, the side that won, whom the vote named, and every seat's role. */
	end?: {
		outcome: AskOutcome;
		winner?: string;
		named?: number;
		roles: (string | null)[];
	};
}

function offeredNow({ game, tied }: AskTable): number[] {
	if (game.round.phase === 'ask') return finderCounts(game) ? canFind(game) : [];
	return tied ?? canName(game);
}

export function askTableView(table: AskTable, now: number): AskTableView {
	const { game, seen, last, judged, votes, tied } = table;
	const { round } = game;
	const { phase } = round;
	const search = searchOf(game);
	const judging = phase === 'finder';
	const winner = askWinner(game);
	const view: AskTableView = {
		players: game.players,
		phase,
		clock: clockView(round.clock, now)!,
		seen: seen.flatMap((on, seat) => (on ? [seat] : [])),
		answerer: round.answerer,
		namers: namers(game),
		offered: offeredNow(table),
		tied: phase === 'name' && tied !== undefined,
		cast: judging ? castCount(judged) : votes.filter((v) => v !== null).length,
		voters: judging ? game.players.length - 1 : namers(game).length
	};
	if (round.category) view.category = round.category;
	if (round.answers) view.answers = round.answers;
	if (last) view.last = last;
	if (round.ranOut) view.ranOut = round.ranOut;
	if (round.finder !== undefined) view.finder = round.finder;
	if (phase === 'name' && round.talk) view.talk = clockView(round.talk, now);
	if (search)
		view.search = { seek: search.seek, ...(search.by === undefined ? {} : { by: search.by }) };
	if (phase === 'done' || (search && !round.ranOut)) view.word = round.word;
	if (phase === 'done' && round.outcome)
		view.end = {
			outcome: round.outcome,
			...(winner === undefined ? {} : { winner }),
			...(round.named === undefined ? {} : { named: round.named }),
			roles: round.roles
		};
	return view;
}

export function askWaitingOn({ game, seen, judged, votes, tied }: AskTable): number[] {
	const { phase, finder } = game.round;
	switch (phase) {
		case 'deal':
			return seen.flatMap((on, seat) => (on ? [] : [seat]));
		case 'finder':
			return judged.flatMap((v, seat) => (v === null && seat !== finder ? [seat] : []));
		case 'name':
			if (tied) return finder === undefined ? [] : [finder];
			return namers(game).filter((seat) => votes[seat] === null);
		default:
			return [];
	}
}

const ANSWERS: readonly unknown[] = ['yes', 'no', 'maybe', 'soClose'] satisfies Answer[];
const isAnswer = (v: unknown): v is Answer => ANSWERS.includes(v);

export function parseAskAction(raw: unknown): AskAction | null {
	if (typeof raw !== 'object' || raw === null) return null;
	const a = raw as Record<string, unknown>;
	const seat = Number.isInteger(a.seat) ? (a.seat as number) : undefined;
	switch (a.type) {
		case 'seen':
		case 'time':
		case 'skip':
		case 'next':
			return { type: a.type };
		case 'answer':
			return isAnswer(a.answer) ? { type: 'answer', answer: a.answer } : null;
		case 'found':
			if (a.seat !== undefined && seat === undefined) return null;
			return { type: 'found', ...(seat === undefined ? {} : { seat }) };
		case 'vote':
			return seat === undefined ? null : { type: 'vote', seat };
		case 'judge':
			return typeof a.yes === 'boolean' ? { type: 'judge', yes: a.yes } : null;
		case 'clock':
			return typeof a.run === 'boolean' ? { type: 'clock', run: a.run } : null;
		default:
			return null;
	}
}

export function parseAskSetup(rules: AskRules, raw: unknown, seats: number): AskTableSetup | null {
	const source = readSource(raw);
	if (!source) return null;
	const { raw: sent, ...words } = source;
	if (!isSeconds(sent.seconds)) return null;
	const setup: AskTableSetup = { ...words, seconds: sent.seconds };
	return askProblem(rules, { ...setup, players: anyPlayers(seats) }) ? null : setup;
}

export type AskParty = PartyRules<AskTableSetup, AskTable, AskAction, AskSeatView, AskTableView>;

/** A secret word game of questions as a party game, for the room server and the registry. */
export const askParty = (rules: AskRules): AskParty => ({
	kind: rules.id,
	minPlayers: rules.setup.min,
	maxPlayers: rules.setup.max,
	parseSetup: (raw, seats) => parseAskSetup(rules, raw, seats),
	start: (setup, names, random) =>
		freshAsk(startAsk(rules, { ...setup, players: seatNames(names) }, random)),
	reads: (state) => (state as Partial<AskTable> | undefined)?.game?.format === ASK_FORMAT,
	parseAction: parseAskAction,
	act: askAct,
	seatView: askSeatView,
	tableView: askTableView,
	over: ({ game }) => game.round.phase === 'done',
	waitingOn: (table) => askWaitingOn(table)
});
