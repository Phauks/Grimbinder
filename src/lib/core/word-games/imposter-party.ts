/**
 * Imposter as moves a seat makes, each player on their own device (Trevor, 2026-12-18: "Design
 * for multiple options"; core/party). The room server keeps the word and who the Imposter is,
 * and sends each device only its own card. The clues are said aloud, round the table or on a
 * call, and whoever's turn it is passes it on; everyone votes from their own device, and a
 * caught Imposter types their one last guess, or taps it on the word grid. The rules are
 * imposter.ts's.
 */
import { fairVote, seatNames, typed, votedFor } from '../one-night/table-votes.ts';
import type { Actor, PartyRules } from '../party/types.ts';
import {
	allSeen,
	cardOf,
	CLUE_ROUND_CHOICES,
	clueGiven,
	clueTurn,
	lastGuess,
	nextRound,
	roundPoints,
	setupProblem,
	startImposter,
	voted,
	type ImposterGame,
	type ImposterOutcome,
	type ImposterPhase,
	type ImposterSetup
} from './imposter.ts';
import { anyPlayers, readSource } from './party-setup.ts';
import { MAX_PLAYERS, MIN_PLAYERS, sameWord, type Random } from './table.ts';

export type ImposterTableSetup = Omit<ImposterSetup, 'players'>;

export interface ImposterTable {
	game: ImposterGame;
	/** Which seats have looked at their card. */
	seen: boolean[];
	votes: (number | null)[];
	/** What a caught Imposter guessed, until someone has marked it. */
	guess?: string;
}

export type ImposterAction =
	| { type: 'seen' }
	/** This seat has said its clue. */
	| { type: 'said' }
	| { type: 'vote'; seat: number }
	| { type: 'guess'; word: string }
	/** Whether the guess was right, when it isn't the word letter for letter. */
	| { type: 'mark'; right: boolean }
	/** From the host: go on without whoever the table is waiting for. */
	| { type: 'skip' }
	/** From the host: the next round. */
	| { type: 'next' };

/** A round no device has touched yet; one phone passed round shows its game through this. */
export const freshImposter = (game: ImposterGame): ImposterTable => ({
	game,
	seen: game.players.map((_, seat) => seat < game.round.dealt),
	votes: game.players.map(() => null)
});

const counted = (table: ImposterTable): ImposterTable => ({
	...table,
	game: voted(table.game, votedFor(table.votes))
});

/** On without whoever is holding the table up. */
function skipped(table: ImposterTable): ImposterTable | string {
	const { game } = table;
	switch (game.round.phase) {
		case 'deal':
			return { ...table, game: allSeen(game) };
		case 'clues':
			return { ...table, game: clueGiven(game) };
		case 'vote':
			return counted(table);
		case 'guess':
			return { ...table, game: lastGuess(game, false) };
		case 'done':
			return 'phase';
	}
}

/** The guess: right letter for letter, wrong when it is another of the grid's words, else marked. */
function guessed(table: ImposterTable, guess: string): ImposterTable {
	const { game } = table;
	const { word, grid } = game.round;
	if (sameWord(guess, word)) return { ...table, guess, game: lastGuess(game, true) };
	if (grid?.some((other) => sameWord(guess, other)))
		return { ...table, guess, game: lastGuess(game, false) };
	return { ...table, guess };
}

export function imposterAct(
	table: ImposterTable,
	by: Actor,
	action: ImposterAction,
	random: Random
): ImposterTable | string {
	const { game } = table;
	const { round } = game;
	if (action.type === 'skip') return by === 'host' ? skipped(table) : 'host';
	if (action.type === 'next') {
		if (by !== 'host') return 'host';
		return round.phase === 'done' ? freshImposter(nextRound(game, random)) : 'phase';
	}
	if (by === 'host') return 'seat';
	switch (action.type) {
		case 'seen': {
			if (round.phase !== 'deal') return 'phase';
			const seen = table.seen.with(by, true);
			return { ...table, seen, game: seen.every(Boolean) ? allSeen(game) : game };
		}
		case 'said':
			return clueTurn(game)?.seat === by ? { ...table, game: clueGiven(game) } : 'turn';
		case 'vote': {
			if (round.phase !== 'vote') return 'phase';
			if (!fairVote(game.players.length, by, action.seat)) return 'vote';
			const next = { ...table, votes: table.votes.with(by, action.seat) };
			return next.votes.every((v) => v !== null) ? counted(next) : next;
		}
		case 'guess':
			if (round.phase !== 'guess' || table.guess !== undefined) return 'phase';
			return by === round.imposter ? guessed(table, action.word) : 'seat';
		case 'mark':
			if (round.phase !== 'guess' || table.guess === undefined) return 'phase';
			return by === round.imposter ? 'seat' : { ...table, game: lastGuess(game, action.right) };
	}
}

/** What one seat may see: their card, and what they have done this round. */
export interface ImposterSeatView {
	seat: number;
	/** The Imposter's card says so; everyone else's says the word. */
	card: { imposter: boolean; category?: string; word?: string };
	seen: boolean;
	vote?: number;
	/** This seat says whether the guess was right. */
	marks: boolean;
}

export function imposterSeatView(table: ImposterTable, seat: number): ImposterSeatView {
	const { round } = table.game;
	const view: ImposterSeatView = {
		seat,
		card: cardOf(table.game, seat),
		seen: table.seen[seat] ?? false,
		marks: round.phase === 'guess' && table.guess !== undefined && seat !== round.imposter
	};
	const vote = table.votes[seat];
	if (vote !== null && vote !== undefined) view.vote = vote;
	return view;
}

export interface ImposterTableView {
	players: string[];
	phase: ImposterPhase;
	rounds: number;
	/** The list the word came from; none for the host's own words. */
	category?: string;
	/** Word grid: the words everyone sees. */
	grid?: string[];
	turn?: { seat: number; round: number };
	/** Who has given their clue this time round. */
	said: number[];
	/** Who has looked at their card. */
	seen: number[];
	voted: number;
	points: number[];
	/** Known once caught. */
	imposter?: number;
	guess?: string;
	/** Known once the guess is in, or the round is over. */
	word?: string;
	/** The round's end: how, and the points it added. */
	end?: { outcome: ImposterOutcome; added: number[] };
}

/** The seats marked true. */
const marked = (seats: readonly boolean[]) => seats.flatMap((on, seat) => (on ? [seat] : []));

export function imposterTableView(table: ImposterTable): ImposterTableView {
	const { game, guess } = table;
	const { round, players } = game;
	const turn = clueTurn(game);
	const inTurn = turn ? round.clues % players.length : 0;
	const view: ImposterTableView = {
		players,
		phase: round.phase,
		rounds: game.rounds,
		said: Array.from({ length: inTurn }, (_, i) => (round.first + i) % players.length),
		seen: marked(table.seen),
		voted: table.votes.filter((v) => v !== null).length,
		points: game.points
	};
	if (round.category) view.category = round.category;
	if (round.grid) view.grid = round.grid;
	if (turn) view.turn = turn;
	if (round.phase === 'guess' || round.phase === 'done') view.imposter = round.imposter;
	if (guess !== undefined) view.guess = guess;
	if (guess !== undefined || round.phase === 'done') view.word = round.word;
	if (round.phase === 'done' && round.outcome)
		view.end = { outcome: round.outcome, added: roundPoints(game) };
	return view;
}

export function imposterWaitingOn({ game, seen, votes, guess }: ImposterTable): number[] {
	const { round } = game;
	switch (round.phase) {
		case 'deal':
			return marked(seen.map((s) => !s));
		case 'clues':
			return [clueTurn(game)?.seat ?? round.first];
		case 'vote':
			return marked(votes.map((v) => v === null));
		case 'guess':
			return marked(
				game.players.map((_, seat) => (seat === round.imposter) === (guess === undefined))
			);
		case 'done':
			return [];
	}
}

export function parseImposterAction(raw: unknown): ImposterAction | null {
	if (typeof raw !== 'object' || raw === null) return null;
	const a = raw as Record<string, unknown>;
	switch (a.type) {
		case 'seen':
		case 'said':
		case 'skip':
		case 'next':
			return { type: a.type };
		case 'vote':
			return Number.isInteger(a.seat) ? { type: 'vote', seat: a.seat as number } : null;
		case 'guess': {
			const word = typed(a.word);
			return word ? { type: 'guess', word } : null;
		}
		case 'mark':
			return typeof a.right === 'boolean' ? { type: 'mark', right: a.right } : null;
		default:
			return null;
	}
}

export function parseImposterSetup(raw: unknown, seats: number): ImposterTableSetup | null {
	const source = readSource(raw);
	if (!source) return null;
	const { raw: sent, ...words } = source;
	if (!(CLUE_ROUND_CHOICES as readonly unknown[]).includes(sent.rounds)) return null;
	const setup: ImposterTableSetup = {
		...words,
		rounds: sent.rounds as number,
		grid: sent.grid === true
	};
	return setupProblem({ ...setup, players: anyPlayers(seats) }) ? null : setup;
}

/** Imposter as a party game, for the room server and the registry. */
export const IMPOSTER_PARTY: PartyRules<
	ImposterTableSetup,
	ImposterTable,
	ImposterAction,
	ImposterSeatView,
	ImposterTableView
> = {
	kind: 'imposter',
	minPlayers: MIN_PLAYERS,
	maxPlayers: MAX_PLAYERS,
	parseSetup: parseImposterSetup,
	start: (setup, names, random) =>
		freshImposter(startImposter({ ...setup, players: seatNames(names) }, random)),
	parseAction: parseImposterAction,
	act: (table, by, action, random) => imposterAct(table, by, action, random),
	seatView: (table, seat) => imposterSeatView(table, seat),
	tableView: (table) => imposterTableView(table),
	waitingOn: (table) => imposterWaitingOn(table)
};
