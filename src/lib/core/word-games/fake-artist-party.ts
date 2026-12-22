/**
 * A Fake Artist Goes to New York as moves a seat makes, each player on their own device
 * (Trevor, 2026-12-18: "Design for multiple options"; core/party). The room server keeps the
 * word and who the Fake Artist is, and sends each device only its own card; everyone sees the
 * drawing, the line being drawn too. The rules are fake-artist.ts's: here every artist points
 * from their own device, and a caught Fake Artist types their one guess.
 */
import { fairVote, seatNames } from '../one-night/table-votes.ts';
import type { Actor, PartyRules } from '../party/types.ts';
import {
	allSeen,
	artists,
	cardOf,
	drawTurn,
	FAKE_ARTIST_MAX_PLAYERS,
	LAP_CHOICES,
	lineDrawn,
	named,
	nextRound,
	pointed,
	roundPoints,
	setupProblem,
	startFakeArtist,
	tidyLine,
	winners,
	wordWritten,
	type FakeArtistGame,
	type FakeArtistOutcome,
	type FakeArtistPhase,
	type FakeArtistSetup,
	type Stroke
} from './fake-artist.ts';
import { MIN_PLAYERS, type Random } from './table.ts';

export type FakeArtistTableSetup = Omit<FakeArtistSetup, 'players'>;

export interface FakeArtistTable {
	game: FakeArtistGame;
	/** Which seats have looked at their card. */
	seen: boolean[];
	/** The line being drawn, as far as it has come. */
	line: number[];
	votes: (number | null)[];
	/** What a caught Fake Artist said the drawing is, until someone has marked it. */
	guess?: string;
}

export type FakeArtistAction =
	/** The Question Master's category and word. */
	| { type: 'word'; category: string; word: string }
	| { type: 'seen' }
	/** The line so far, for the others to watch; empty when it is being drawn again. */
	| { type: 'drawing'; points: number[] }
	| { type: 'line'; points: number[] }
	| { type: 'vote'; seat: number }
	| { type: 'guess'; word: string }
	/** Whether the guess was right, when it isn't the word letter for letter. */
	| { type: 'mark'; right: boolean }
	/** From the host: go on without whoever the table is waiting for. */
	| { type: 'skip' }
	/** From the host: the next round. */
	| { type: 'next' };

/** More numbers than a tidied line has; anything longer is not a line this app sent. */
const MAX_LINE = 6000;
const MAX_TEXT = 40;

const fresh = (game: FakeArtistGame): FakeArtistTable => ({
	game,
	seen: game.players.map(() => false),
	line: [],
	votes: game.players.map(() => null)
});

/** Letter for letter, but for capitals, accents, spaces and punctuation. */
const plain = (word: string) =>
	word
		.normalize('NFD')
		.toLowerCase()
		.replace(/[^\p{L}\p{N}]/gu, '');

/** Who may mark a guess: the Question Master, or any artist but the Fake Artist. */
const mayMark = ({ round }: FakeArtistGame, seat: number): boolean =>
	round.master === undefined ? seat !== round.fake : seat === round.master;

/** Everyone who pointed, counted: a tie, or no one pointing, catches no one. */
function counted(table: FakeArtistTable): FakeArtistTable {
	const votes = table.votes.filter((v) => v !== null);
	const counts = table.game.players.map((_, seat) => votes.filter((v) => v === seat).length);
	const top = Math.max(...counts);
	const most = counts.flatMap((c, seat) => (c === top && c > 0 ? [seat] : []));
	return { ...table, game: pointed(table.game, most.length === 1 ? most[0] : null) };
}

/** On without whoever is holding the table up. */
function skipped(table: FakeArtistTable, random: Random): FakeArtistTable | string {
	const { game } = table;
	switch (game.round.phase) {
		case 'word':
			return fresh(nextRound(game, random));
		case 'deal':
			return { ...table, game: allSeen(game) };
		case 'draw':
			return { ...table, game: lineDrawn(game, []), line: [] };
		case 'vote':
			return counted(table);
		case 'guess':
			return { ...table, game: named(game, false) };
		case 'done':
			return 'phase';
	}
}

export function fakeArtistAct(
	table: FakeArtistTable,
	by: Actor,
	action: FakeArtistAction,
	random: Random
): FakeArtistTable | string {
	const { game } = table;
	const { round } = game;
	if (action.type === 'skip') return by === 'host' ? skipped(table, random) : 'host';
	if (action.type === 'next') {
		if (by !== 'host') return 'host';
		if (round.phase !== 'done' || winners(game).length) return 'phase';
		return fresh(nextRound(game, random));
	}
	if (by === 'host') return 'seat';
	const drawing = artists(game).includes(by);
	switch (action.type) {
		case 'word':
			if (round.phase !== 'word') return 'phase';
			if (by !== round.master) return 'seat';
			return { ...table, game: wordWritten(game, action.category, action.word) };
		case 'seen': {
			if (round.phase !== 'deal') return 'phase';
			if (!drawing || table.seen[by]) return 'seat';
			const seen = table.seen.with(by, true);
			const all = artists(game).every((seat) => seen[seat]);
			return { ...table, seen, game: all ? allSeen(game) : game };
		}
		case 'drawing':
			if (drawTurn(game)?.seat !== by) return 'turn';
			return { ...table, line: tidyLine(action.points) };
		case 'line':
			if (drawTurn(game)?.seat !== by) return 'turn';
			if (!action.points.length) return 'line';
			return { ...table, game: lineDrawn(game, action.points), line: [] };
		case 'vote': {
			if (round.phase !== 'vote') return 'phase';
			if (!drawing) return 'seat';
			if (!fairVote(game.players.length, by, action.seat) || action.seat === round.master)
				return 'vote';
			const next = { ...table, votes: table.votes.with(by, action.seat) };
			return artists(game).every((seat) => next.votes[seat] !== null) ? counted(next) : next;
		}
		case 'guess':
			if (round.phase !== 'guess' || table.guess !== undefined) return 'phase';
			if (by !== round.fake) return 'seat';
			return {
				...table,
				guess: action.word,
				game: plain(action.word) === plain(round.word) ? named(game, true) : game
			};
		case 'mark':
			if (round.phase !== 'guess' || table.guess === undefined) return 'phase';
			if (!mayMark(game, by)) return 'seat';
			return { ...table, game: named(game, action.right) };
	}
}

/** What one seat may see: their card, and what they have done this round. */
export interface FakeArtistSeatView {
	seat: number;
	/** The Question Master, who neither draws nor points. */
	master: boolean;
	/** The Fake Artist's card says so; an artist's says the word. None before it is written. */
	card?: { fake: boolean; category?: string; word?: string };
	seen: boolean;
	vote?: number;
	/** This seat says whether the guess was right. */
	marks: boolean;
}

export function fakeArtistSeatView(table: FakeArtistTable, seat: number): FakeArtistSeatView {
	const { game } = table;
	const { round } = game;
	const master = seat === round.master;
	const view: FakeArtistSeatView = {
		seat,
		master,
		seen: table.seen[seat] ?? false,
		marks: round.phase === 'guess' && table.guess !== undefined && mayMark(game, seat)
	};
	if (round.phase !== 'word') view.card = cardOf(game, seat);
	const vote = table.votes[seat];
	if (vote !== null && vote !== undefined) view.vote = vote;
	return view;
}

export interface FakeArtistTableView {
	players: string[];
	phase: FakeArtistPhase;
	laps: number;
	category?: string;
	master?: number;
	/** Who draws, in the order they draw. */
	artists: number[];
	turn?: { seat: number; lap: number };
	strokes: Stroke[];
	/** The line being drawn. */
	line: number[];
	seen: number;
	voted: number;
	/** Known once caught. */
	fake?: number;
	guess?: string;
	/** Known once the guess is in, or the round is over. */
	word?: string;
	/** The round's end: how, and everyone's points. */
	end?: { outcome: FakeArtistOutcome; added: number[]; points: number[]; winners: number[] };
}

export function fakeArtistTableView(table: FakeArtistTable): FakeArtistTableView {
	const { game } = table;
	const { round } = game;
	const order = artists(game);
	const start = order.indexOf(round.first);
	const view: FakeArtistTableView = {
		players: game.players,
		phase: round.phase,
		laps: game.laps,
		artists: [...order.slice(start), ...order.slice(0, start)],
		strokes: round.strokes,
		line: table.line,
		seen: order.filter((seat) => table.seen[seat]).length,
		voted: order.filter((seat) => table.votes[seat] !== null).length
	};
	if (round.category) view.category = round.category;
	if (round.master !== undefined) view.master = round.master;
	const turn = drawTurn(game);
	if (turn) view.turn = turn;
	if (round.phase === 'guess' || round.phase === 'done') view.fake = round.fake;
	if (table.guess !== undefined) view.guess = table.guess;
	if (table.guess !== undefined || round.phase === 'done') view.word = round.word;
	if (round.phase === 'done' && round.outcome)
		view.end = {
			outcome: round.outcome,
			added: roundPoints(game),
			points: game.points,
			winners: winners(game)
		};
	return view;
}

export function fakeArtistWaitingOn({ game, seen, votes, guess }: FakeArtistTable): number[] {
	const { round } = game;
	switch (round.phase) {
		case 'word':
			return round.master === undefined ? [] : [round.master];
		case 'deal':
			return artists(game).filter((seat) => !seen[seat]);
		case 'draw':
			return [drawTurn(game)?.seat ?? round.first];
		case 'vote':
			return artists(game).filter((seat) => votes[seat] === null);
		case 'guess':
			return guess === undefined
				? [round.fake]
				: game.players.flatMap((_, seat) => (mayMark(game, seat) ? [seat] : []));
		case 'done':
			return [];
	}
}

const isLine = (v: unknown): v is number[] =>
	Array.isArray(v) &&
	v.length <= MAX_LINE &&
	v.length % 3 === 0 &&
	v.every((n) => Number.isFinite(n));

/** Typed text, trimmed; none when blank or too long. */
const text = (v: unknown): string | undefined =>
	typeof v === 'string' && v.trim() && v.length <= MAX_TEXT ? v.trim() : undefined;

export function parseFakeArtistAction(raw: unknown): FakeArtistAction | null {
	if (typeof raw !== 'object' || raw === null) return null;
	const a = raw as Record<string, unknown>;
	switch (a.type) {
		case 'seen':
		case 'skip':
		case 'next':
			return { type: a.type };
		case 'word': {
			const word = text(a.word);
			const category = text(a.category) ?? '';
			return word ? { type: 'word', category, word } : null;
		}
		case 'guess': {
			const word = text(a.word);
			return word ? { type: 'guess', word } : null;
		}
		case 'drawing':
		case 'line':
			return isLine(a.points) ? { type: a.type, points: a.points } : null;
		case 'vote':
			return Number.isInteger(a.seat) ? { type: 'vote', seat: a.seat as number } : null;
		case 'mark':
			return typeof a.right === 'boolean' ? { type: 'mark', right: a.right } : null;
		default:
			return null;
	}
}

export function parseFakeArtistSetup(raw: unknown, seats: number): FakeArtistTableSetup | null {
	if (typeof raw !== 'object' || raw === null) return null;
	const { laps, list, ownWords } = raw as Record<string, unknown>;
	if (!(LAP_CHOICES as readonly unknown[]).includes(laps) || typeof list !== 'string') return null;
	const setup: FakeArtistTableSetup = { laps: laps as number, list };
	if (ownWords !== undefined) {
		if (!Array.isArray(ownWords) || !ownWords.every((w) => typeof w === 'string')) return null;
		setup.ownWords = ownWords;
	}
	const players = Array.from({ length: seats }, (_, seat) => String(seat + 1));
	return setupProblem({ ...setup, players }) ? null : setup;
}

/** A Fake Artist Goes to New York as a party game, for the room server and the registry. */
export const FAKE_ARTIST_PARTY: PartyRules<
	FakeArtistTableSetup,
	FakeArtistTable,
	FakeArtistAction,
	FakeArtistSeatView,
	FakeArtistTableView
> = {
	kind: 'fake-artist',
	minPlayers: MIN_PLAYERS,
	maxPlayers: FAKE_ARTIST_MAX_PLAYERS,
	parseSetup: parseFakeArtistSetup,
	start: (setup, names, random) =>
		fresh(startFakeArtist({ ...setup, players: seatNames(names) }, random)),
	parseAction: parseFakeArtistAction,
	act: (table, by, action, random) => fakeArtistAct(table, by, action, random),
	seatView: (table, seat) => fakeArtistSeatView(table, seat),
	tableView: (table) => fakeArtistTableView(table),
	waitingOn: (table) => fakeArtistWaitingOn(table)
};
