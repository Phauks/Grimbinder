/**
 * Undercover as moves a seat makes, each player on their own device (Trevor, 2026-12-18:
 * "Design for multiple options"; core/party). The room server keeps the words and roles and
 * sends each device only its own card, which never says which word it holds. The clues are said
 * aloud, round the table or on a call; everyone still in votes from their own device. Mr. White,
 * voted out, types their guess and the room judges it, so a wrong one never shows the
 * Civilians' word to a table still playing. The rules are undercover.ts's.
 */
import { fairVote, seatNames, typed, votedFor } from '../one-night/table-votes.ts';
import type { Actor, PartyRules } from '../party/types.ts';
import { anyPlayers, readSource } from './party-setup.ts';
import { MAX_PLAYERS, MIN_PLAYERS, sameWord, type Random } from './table.ts';
import {
	allSeen,
	cardOf,
	clueGiven,
	clueTurn,
	mrWhiteGuessed,
	nextClueRound,
	nextRound,
	setupProblem,
	startUndercover,
	stillIn,
	voted,
	type UndercoverGame,
	type UndercoverPhase,
	type UndercoverRole,
	type UndercoverSetup,
	type UndercoverWinner
} from './undercover.ts';

export type UndercoverTableSetup = Omit<UndercoverSetup, 'players'>;

export interface UndercoverTable {
	game: UndercoverGame;
	/** Which seats have looked at their card. */
	seen: boolean[];
	votes: (number | null)[];
	/** What Mr. White said the Civilians' word is. */
	guess?: string;
}

export type UndercoverAction =
	| { type: 'seen' }
	/** This seat has said its clue. */
	| { type: 'said' }
	| { type: 'vote'; seat: number }
	| { type: 'guess'; word: string }
	/** On from a vote to the next clue round; `at` is the clue round just played. */
	| { type: 'on'; at: number }
	/** From the host: go on without whoever the table is waiting for. */
	| { type: 'skip' }
	/** From the host: the next round, with new words. */
	| { type: 'next' };

/** A round no device has touched yet; one phone passed round shows its game through this. */
export const freshUndercover = (game: UndercoverGame): UndercoverTable => ({
	game,
	seen: game.players.map((_, seat) => seat < game.round.dealt),
	votes: game.players.map(() => null)
});

const counted = (table: UndercoverTable): UndercoverTable => ({
	...table,
	game: voted(table.game, votedFor(table.votes))
});

/** The next clue round, its votes not cast yet. */
const onward = (table: UndercoverTable): UndercoverTable => ({
	game: nextClueRound(table.game),
	seen: table.seen,
	votes: table.votes.map(() => null)
});

/** On without whoever is holding the table up. */
function skipped(table: UndercoverTable): UndercoverTable | string {
	const { game } = table;
	switch (game.round.phase) {
		case 'deal':
			return { ...table, game: allSeen(game) };
		case 'clues':
			return { ...table, game: clueGiven(game) };
		case 'vote':
			return counted(table);
		case 'guess':
			return { ...table, game: mrWhiteGuessed(game, false) };
		case 'out':
			return onward(table);
		case 'done':
			return 'phase';
	}
}

export function undercoverAct(
	table: UndercoverTable,
	by: Actor,
	action: UndercoverAction,
	random: Random
): UndercoverTable | string {
	const { game } = table;
	const { round } = game;
	if (action.type === 'skip') return by === 'host' ? skipped(table) : 'host';
	if (action.type === 'next') {
		if (by !== 'host') return 'host';
		return round.phase === 'done' ? freshUndercover(nextRound(game, random)) : 'phase';
	}
	if (action.type === 'on')
		return round.phase === 'out' && action.at === round.clueRound ? onward(table) : 'phase';
	if (by === 'host') return 'seat';
	const left = stillIn(game);
	switch (action.type) {
		case 'seen': {
			if (round.phase !== 'deal') return 'phase';
			const seen = table.seen.with(by, true);
			return { ...table, seen, game: seen.every(Boolean) ? allSeen(game) : game };
		}
		case 'said':
			return clueTurn(game) === by ? { ...table, game: clueGiven(game) } : 'turn';
		case 'vote': {
			if (round.phase !== 'vote') return 'phase';
			if (!left.includes(by)) return 'seat';
			if (!fairVote(game.players.length, by, action.seat) || !left.includes(action.seat))
				return 'vote';
			const next = { ...table, votes: table.votes.with(by, action.seat) };
			return left.every((seat) => next.votes[seat] !== null) ? counted(next) : next;
		}
		case 'guess':
			if (round.phase !== 'guess') return 'phase';
			if (by !== round.voted) return 'seat';
			return {
				...table,
				guess: action.word,
				game: mrWhiteGuessed(game, sameWord(action.word, round.civilianWord))
			};
	}
}

/** What one seat may see: their word (none for Mr. White), and what they have done. */
export interface UndercoverSeatView {
	seat: number;
	card: { word?: string };
	seen: boolean;
	vote?: number;
}

export function undercoverSeatView(table: UndercoverTable, seat: number): UndercoverSeatView {
	const view: UndercoverSeatView = {
		seat,
		card: cardOf(table.game, seat),
		seen: table.seen[seat] ?? false
	};
	const vote = table.votes[seat];
	if (vote !== null && vote !== undefined) view.vote = vote;
	return view;
}

export interface UndercoverTableView {
	players: string[];
	phase: UndercoverPhase;
	category?: string;
	clueRound: number;
	/** The seats still in, in clue order. */
	left: number[];
	/** Whose clue is now. */
	turn?: number;
	/** Who has given their clue this clue round. */
	said: number[];
	/** Who has looked at their card. */
	seen: number[];
	/** How many have voted. */
	voted: number;
	/** The last vote: who it put out and their role, or null when it tied. */
	out?: { seat: number; role: UndercoverRole } | null;
	/** What Mr. White guessed, once they have. */
	guess?: string;
	/** The round's end: who won, everyone's role, and both words. */
	end?: {
		winner: UndercoverWinner;
		roles: UndercoverRole[];
		civilian: string;
		undercover: string;
	};
}

const marked = (seats: readonly boolean[]) => seats.flatMap((on, seat) => (on ? [seat] : []));

export function undercoverTableView(table: UndercoverTable): UndercoverTableView {
	const { game, guess } = table;
	const { round } = game;
	const left = stillIn(game);
	const turn = clueTurn(game);
	const view: UndercoverTableView = {
		players: game.players,
		phase: round.phase,
		clueRound: round.clueRound,
		left,
		said: round.phase === 'clues' ? left.slice(0, round.clues) : [],
		seen: marked(table.seen),
		voted: table.votes.filter((v) => v !== null).length
	};
	if (round.category) view.category = round.category;
	if (turn !== undefined) view.turn = turn;
	if (round.voted !== undefined)
		view.out = round.voted === null ? null : { seat: round.voted, role: round.roles[round.voted] };
	if (guess !== undefined) view.guess = guess;
	if (round.phase === 'done' && round.winner)
		view.end = {
			winner: round.winner,
			roles: round.roles,
			civilian: round.civilianWord,
			undercover: round.undercoverWord
		};
	return view;
}

export function undercoverWaitingOn({ game, seen, votes }: UndercoverTable): number[] {
	const { round } = game;
	switch (round.phase) {
		case 'deal':
			return marked(seen.map((s) => !s));
		case 'clues':
			return [clueTurn(game) ?? round.first];
		case 'vote':
			return stillIn(game).filter((seat) => votes[seat] === null);
		case 'guess':
			return typeof round.voted === 'number' ? [round.voted] : [];
		case 'out':
		case 'done':
			return [];
	}
}

export function parseUndercoverAction(raw: unknown): UndercoverAction | null {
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
		case 'on':
			return Number.isInteger(a.at) ? { type: 'on', at: a.at as number } : null;
		case 'guess': {
			const word = typed(a.word);
			return word ? { type: 'guess', word } : null;
		}
		default:
			return null;
	}
}

export function parseUndercoverSetup(raw: unknown, seats: number): UndercoverTableSetup | null {
	const source = readSource(raw);
	if (!source) return null;
	const { raw: sent, ...words } = source;
	if (!Number.isInteger(sent.undercovers)) return null;
	const setup: UndercoverTableSetup = {
		...words,
		undercovers: sent.undercovers as number,
		mrWhite: sent.mrWhite === true
	};
	return setupProblem({ ...setup, players: anyPlayers(seats) }) ? null : setup;
}

/** Undercover as a party game, for the room server and the registry. */
export const UNDERCOVER_PARTY: PartyRules<
	UndercoverTableSetup,
	UndercoverTable,
	UndercoverAction,
	UndercoverSeatView,
	UndercoverTableView
> = {
	kind: 'undercover',
	minPlayers: MIN_PLAYERS,
	maxPlayers: MAX_PLAYERS,
	parseSetup: parseUndercoverSetup,
	start: (setup, names, random) =>
		freshUndercover(startUndercover({ ...setup, players: seatNames(names) }, random)),
	parseAction: parseUndercoverAction,
	act: (table, by, action, random) => undercoverAct(table, by, action, random),
	seatView: (table, seat) => undercoverSeatView(table, seat),
	tableView: (table) => undercoverTableView(table),
	waitingOn: (table) => undercoverWaitingOn(table)
};
