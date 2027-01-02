/**
 * A secret word game (`clues.ts`) as moves a seat makes, each player on their own device
 * (Trevor, 2026-12-18: "Design for multiple options"; core/party). The room server keeps the
 * words and roles, and sends each device only its own card, which never says which word it
 * holds. Words are said aloud, round the table or on a call, and whoever's turn it is passes it
 * on; a line drawn shows on every device as it grows. Everyone votes from their own device, and
 * a player voted for types their one guess, or taps it on the word grid.
 */
import { fairVote, seatNames, typed, votedFor } from '../one-night/table-votes.ts';
import type { Actor, PartyRules } from '../party/types.ts';
import {
	allSeen,
	cardOf,
	cardSeats,
	CLUE_FORMAT,
	clueGiven,
	clueTurn,
	gameWinners,
	guessed,
	isLastClue,
	isOver,
	lineDrawn,
	nextClues,
	nextRound,
	roundPoints,
	setupProblem,
	startClues,
	stillIn,
	voted,
	wordWritten,
	type ClueCard,
	type ClueGame,
	type ClueOutcome,
	type CluePhase,
	type ClueSetup
} from './clues.ts';
import { anyPlayers, readSource } from './party-setup.ts';
import { oddRoles, roundChoices, type WordRules } from './rules.ts';
import { isLine, tidyLine, type Stroke } from './strokes.ts';
import { sameWord, type Random } from './table.ts';

export type ClueTableSetup = Omit<ClueSetup, 'players'>;

export interface ClueTable {
	game: ClueGame;
	/** Which seats have looked at their card. */
	seen: boolean[];
	/** The line being drawn, as far as it has come. */
	line: number[];
	votes: (number | null)[];
	/** What the player voted for said the word is. */
	guess?: string;
}

export type ClueAction =
	/** The category and word of the player who writes them. */
	| { type: 'word'; category: string; word: string }
	| { type: 'seen' }
	/** This seat has said its clue. */
	| { type: 'said' }
	/** The line so far, for the others to watch; empty when it is being drawn again. */
	| { type: 'drawing'; points: number[] }
	| { type: 'line'; points: number[] }
	| { type: 'vote'; seat: number }
	| { type: 'guess'; word: string }
	/** Whether the guess was right, when it isn't the word letter for letter. */
	| { type: 'mark'; right: boolean }
	/** On from a vote to the next clues; `at` is the vote just counted (`round.turn`). */
	| { type: 'on'; at: number }
	/** From the host: go on without whoever the table is waiting for. */
	| { type: 'skip' }
	/** From the host: the next round. */
	| { type: 'next' };

/** A round no device has touched yet; one phone passed round shows its game through this. */
export const freshClues = (game: ClueGame): ClueTable => ({
	game,
	seen: game.players.map((_, seat) => cardSeats(game).slice(0, game.round.dealt).includes(seat)),
	line: [],
	votes: game.players.map(() => null)
});

const counted = (table: ClueTable): ClueTable => ({
	...table,
	game: voted(table.game, votedFor(table.votes))
});

/** The next clues, their votes not cast yet. */
const onward = ({ game, seen }: ClueTable): ClueTable => ({
	...freshClues(nextClues(game)),
	seen
});

/** On without whoever is holding the table up. */
function skipped(table: ClueTable, random: Random): ClueTable | string {
	const { game } = table;
	switch (game.round.phase) {
		case 'word':
			return freshClues(nextRound(game, random));
		case 'deal':
			return { ...table, game: allSeen(game) };
		case 'clues':
			return draws(game)
				? { ...table, game: lineDrawn(game, []), line: [] }
				: { ...table, game: clueGiven(game) };
		case 'vote':
			return counted(table);
		case 'guess':
			return { ...table, game: guessed(game, false) };
		case 'out':
			return onward(table);
		case 'done':
			return 'phase';
	}
}

const draws = (game: ClueGame): boolean => game.rules.clues.by === 'draw';

/**
 * Whether others say if a guess that isn't the word letter for letter was right: only once the
 * round is over either way, since they read the word to do it.
 */
const isMarked = (game: ClueGame): boolean => game.rules.vote.until === 'once';

/** Who may mark a guess: the player who wrote the word, or anyone but the one who guessed. */
const mayMark = ({ round }: ClueGame, seat: number): boolean =>
	round.master === undefined ? seat !== round.voted : seat === round.master;

/** The guess: right letter for letter, wrong when it is another of the grid's words, else marked. */
function guess(table: ClueTable, said: string): ClueTable {
	const { game } = table;
	const { word, grid } = game.round;
	const right = sameWord(said, word);
	const judged = right || !isMarked(game) || !!grid?.some((other) => sameWord(said, other));
	return { ...table, guess: said, game: judged ? guessed(game, right) : game };
}

export function clueAct(
	table: ClueTable,
	by: Actor,
	action: ClueAction,
	random: Random
): ClueTable | string {
	const { game } = table;
	const { round } = game;
	if (action.type === 'skip') return by === 'host' ? skipped(table, random) : 'host';
	if (action.type === 'next') {
		if (by !== 'host') return 'host';
		if (round.phase !== 'done' || gameWinners(game).length) return 'phase';
		return freshClues(nextRound(game, random));
	}
	if (action.type === 'on')
		return round.phase === 'out' && action.at === round.turn ? onward(table) : 'phase';
	if (by === 'host') return 'seat';
	const left = stillIn(game);
	const myTurn = clueTurn(game)?.seat === by;
	switch (action.type) {
		case 'word':
			if (round.phase !== 'word') return 'phase';
			if (by !== round.master) return 'seat';
			return { ...table, game: wordWritten(game, action.category, action.word) };
		case 'seen': {
			if (round.phase !== 'deal') return 'phase';
			if (!left.includes(by)) return 'seat';
			const seen = table.seen.with(by, true);
			return { ...table, seen, game: left.every((seat) => seen[seat]) ? allSeen(game) : game };
		}
		case 'said':
			return myTurn && !draws(game) ? { ...table, game: clueGiven(game) } : 'turn';
		case 'drawing':
			if (!myTurn || !draws(game)) return 'turn';
			return { ...table, line: tidyLine(action.points) };
		case 'line':
			if (!myTurn || !draws(game)) return 'turn';
			if (!action.points.length) return 'line';
			return { ...table, game: lineDrawn(game, action.points), line: [] };
		case 'vote': {
			if (round.phase !== 'vote') return 'phase';
			if (!left.includes(by)) return 'seat';
			if (!fairVote(game.players.length, by, action.seat) || !left.includes(action.seat))
				return 'vote';
			const next = { ...table, votes: table.votes.with(by, action.seat) };
			return left.every((seat) => next.votes[seat] !== null) ? counted(next) : next;
		}
		case 'guess':
			if (round.phase !== 'guess' || table.guess !== undefined) return 'phase';
			return by === round.voted ? guess(table, action.word) : 'seat';
		case 'mark':
			if (round.phase !== 'guess' || table.guess === undefined) return 'phase';
			return mayMark(game, by) ? { ...table, game: guessed(game, action.right) } : 'seat';
	}
}

/** What one seat may see: their card, and what they have done this round. */
export interface ClueSeatView {
	seat: number;
	/** None for the player who writes the word, nor before it is written. */
	card?: ClueCard;
	seen: boolean;
	vote?: number;
	/** This seat says whether the guess was right. */
	marks: boolean;
}

export function clueSeatView(table: ClueTable, seat: number): ClueSeatView {
	const { game } = table;
	const { round } = game;
	const view: ClueSeatView = {
		seat,
		seen: table.seen[seat] ?? false,
		marks: round.phase === 'guess' && table.guess !== undefined && mayMark(game, seat)
	};
	const card = round.phase === 'word' ? undefined : cardOf(game, seat);
	if (card) view.card = card;
	const vote = table.votes[seat];
	if (vote !== null && vote !== undefined) view.vote = vote;
	return view;
}

export interface ClueTableView {
	players: string[];
	phase: CluePhase;
	/** Times round the table before a vote. */
	rounds: number;
	/** Which time round the table it is, from 1; the last, once the clues are over. */
	round: number;
	/** How many votes the clues have led up to, this one too. */
	turn: number;
	/** The list the word came from, or what its writer called it; none for the host's own words. */
	category?: string;
	/** The seat that writes the word. */
	master?: number;
	/** The word grid: the words everyone sees. */
	grid?: string[];
	/** The seats still in, in clue order. */
	left: number[];
	/** Whose clue is now, and whether it is the last before the vote. */
	now?: { seat: number; last: boolean };
	/** Who has given their clue this time round the table. */
	said: number[];
	strokes: Stroke[];
	/** The line being drawn. */
	line: number[];
	/** Who has looked at their card. */
	seen: number[];
	/** How many have voted. */
	voted: number;
	/** The last vote: whom it named and their role, or null when it tied. */
	out?: { seat: number; role: string } | null;
	/** What they guessed, once they have. */
	guess?: string;
	/** The word, once no one has it left to guess. */
	word?: string;
	points: number[];
	/** The round's end: how, every seat's role, the near word, the points added, the game's winners. */
	end?: {
		outcome: ClueOutcome;
		roles: (string | null)[];
		near?: string;
		added: number[];
		winners: number[];
	};
}

/** The seats marked true. */
const marked = (seats: readonly boolean[]) => seats.flatMap((on, seat) => (on ? [seat] : []));

export function clueTableView(table: ClueTable): ClueTableView {
	const { game, guess: said } = table;
	const { round } = game;
	const left = stillIn(game);
	const now = clueTurn(game);
	const done = round.phase === 'done';
	const view: ClueTableView = {
		players: game.players,
		phase: round.phase,
		rounds: game.rounds,
		round: now?.round ?? (round.phase === 'word' || round.phase === 'deal' ? 1 : game.rounds),
		turn: round.turn,
		left,
		said: now ? left.slice(0, round.clues % left.length) : [],
		strokes: round.strokes,
		line: table.line,
		seen: marked(table.seen),
		voted: table.votes.filter((v) => v !== null).length,
		points: game.points
	};
	if (round.category) view.category = round.category;
	if (round.master !== undefined) view.master = round.master;
	if (round.grid) view.grid = round.grid;
	if (now) view.now = { seat: now.seat, last: isLastClue(game) };
	if (round.voted !== undefined)
		view.out = round.voted === null ? null : { seat: round.voted, role: round.roles[round.voted]! };
	if (said !== undefined) view.guess = said;
	if (done || (said !== undefined && isMarked(game))) view.word = round.word;
	if (done && round.outcome)
		view.end = {
			outcome: round.outcome,
			roles: round.roles,
			...(round.near === undefined ? {} : { near: round.near }),
			added: roundPoints(game),
			winners: gameWinners(game)
		};
	return view;
}

export function cluesWaitingOn({ game, seen, votes, guess: said }: ClueTable): number[] {
	const { round } = game;
	switch (round.phase) {
		case 'word':
			return round.master === undefined ? [] : [round.master];
		case 'deal':
			return cardSeats(game).filter((seat) => !seen[seat]);
		case 'clues':
			return [clueTurn(game)?.seat ?? round.first];
		case 'vote':
			return cardSeats(game).filter((seat) => !round.out.includes(seat) && votes[seat] === null);
		case 'guess':
			if (said === undefined) return typeof round.voted === 'number' ? [round.voted] : [];
			return game.players.flatMap((_, seat) => (mayMark(game, seat) ? [seat] : []));
		case 'out':
		case 'done':
			return [];
	}
}

export function parseClueAction(raw: unknown): ClueAction | null {
	if (typeof raw !== 'object' || raw === null) return null;
	const a = raw as Record<string, unknown>;
	switch (a.type) {
		case 'seen':
		case 'said':
		case 'skip':
		case 'next':
			return { type: a.type };
		case 'word': {
			const word = typed(a.word);
			return word ? { type: 'word', category: typed(a.category) ?? '', word } : null;
		}
		case 'drawing':
		case 'line':
			return isLine(a.points) ? { type: a.type, points: a.points } : null;
		case 'vote':
			return Number.isInteger(a.seat) ? { type: 'vote', seat: a.seat as number } : null;
		case 'guess': {
			const word = typed(a.word);
			return word ? { type: 'guess', word } : null;
		}
		case 'mark':
			return typeof a.right === 'boolean' ? { type: 'mark', right: a.right } : null;
		case 'on':
			return Number.isInteger(a.at) ? { type: 'on', at: a.at as number } : null;
		default:
			return null;
	}
}

export function parseClueSetup(
	rules: WordRules,
	raw: unknown,
	seats: number
): ClueTableSetup | null {
	const source = readSource(raw);
	if (!source) return null;
	const { raw: sent, ...words } = source;
	if (!roundChoices(rules).includes(sent.rounds as number)) return null;
	const sentCounts = (sent.counts ?? {}) as Record<string, unknown>;
	const counts: Record<string, number> = {};
	for (const { id, count } of oddRoles(rules)) {
		if (!count) continue;
		if (!Number.isInteger(sentCounts[id])) return null;
		counts[id] = sentCounts[id] as number;
	}
	const setup: ClueTableSetup = {
		...words,
		rounds: sent.rounds as number,
		counts,
		grid: sent.grid === true
	};
	return setupProblem(rules, { ...setup, players: anyPlayers(seats) }) ? null : setup;
}

export type ClueParty = PartyRules<
	ClueTableSetup,
	ClueTable,
	ClueAction,
	ClueSeatView,
	ClueTableView
>;

/** A secret word game as a party game, for the room server and the registry. */
export const clueParty = (rules: WordRules): ClueParty => ({
	kind: rules.id,
	minPlayers: rules.setup.min,
	maxPlayers: rules.setup.max,
	parseSetup: (raw, seats) => parseClueSetup(rules, raw, seats),
	start: (setup, names, random) =>
		freshClues(startClues(rules, { ...setup, players: seatNames(names) }, random)),
	reads: (state) => (state as Partial<ClueTable> | undefined)?.game?.format === CLUE_FORMAT,
	parseAction: parseClueAction,
	act: (table, by, action, random) => clueAct(table, by, action, random),
	seatView: (table, seat) => clueSeatView(table, seat),
	tableView: (table) => clueTableView(table),
	over: ({ game }) => isOver(game),
	waitingOn: (table) => cluesWaitingOn(table)
});
