/**
 * A Fake Artist Goes to New York (Trevor, 2026-12-18: "those easy games"; picked "Both, one
 * device first"): every artist but one learns a secret word and its category; the Fake Artist
 * learns only the category. Going round the table, each artist adds one line to a shared
 * drawing, for two laps; then the artists point at who they think the Fake Artist is. A caught
 * Fake Artist names the drawing, once.
 *
 * The rules are the rulebook's, as https://rulespal.com/a-fake-artist-goes-to-new-york/rulebook
 * gives them: "Make one mark per turn", two rounds of it; the Question Master does not draw, and
 * the Fake Artist is caught only when pointed to the most (a tie is not caught); a Fake Artist
 * not caught, or caught but naming the word, scores 2 with the Question Master, else each artist
 * scores 1; "The first player to earn 5 points is the winner", and the Question Master passes to
 * the left each round. The word can come from the app's lists instead of a Question Master.
 */
import { WORD_LISTS } from './word-lists.ts';
import {
	cleanWords,
	drawWords,
	MAX_PLAYERS,
	OWN_WORDS,
	pick,
	playersProblem,
	type Random
} from './table.ts';

export type FakeArtistPhase = 'word' | 'deal' | 'draw' | 'vote' | 'guess' | 'done';

/** How a round ended, for its points. */
export type FakeArtistOutcome = 'escaped' | 'guessed' | 'caught';

/**
 * One line on the drawing: who drew it, and its points as the scratch pad keeps them (flat x,
 * y, pressure triples in pad units, `core/scratch/scratch.ts`), drawn in the seat's own ink.
 */
export interface Stroke {
	seat: number;
	points: number[];
}

export interface FakeArtistRound {
	/** The category every artist sees, the Fake Artist too; none for the host's own words. */
	category?: string;
	/** The secret word; empty until the Question Master has written it. */
	word: string;
	fake: number;
	/** The Question Master's seat, when one picks the word; they neither draw nor point. */
	master?: number;
	/** Who draws first; the other artists follow round the table. */
	first: number;
	/** Pass one device round: how many players have seen their card. */
	dealt: number;
	strokes: Stroke[];
	/** The seat pointed at the most; null when the pointing tied. */
	accused?: number | null;
	outcome?: FakeArtistOutcome;
	phase: FakeArtistPhase;
}

export interface FakeArtistGame {
	/** Game format, for what is saved; another format reads as no game. */
	format: typeof FAKE_ARTIST_FORMAT;
	players: string[];
	/** Laps of drawing before the pointing. */
	laps: number;
	/** A list's id, `own` for the host's typed words, or `master` for a Question Master. */
	list: string;
	ownWords: string[];
	used: string[];
	points: number[];
	round: FakeArtistRound;
}

export const FAKE_ARTIST_FORMAT = 1;
export const LAP_CHOICES = [1, 2, 3] as const;
/** The word source where a Question Master writes each round's word. */
export const MASTER = 'master';
export const WIN_POINTS = 5;
export const FAKE_ARTIST_MAX_PLAYERS = MAX_PLAYERS;
/** How far a point may sit from the drawing's corner, in pad units (a guard on what is kept). */
const MAX_EXTENT = 8;

export interface FakeArtistSetup {
	players: readonly string[];
	laps: number;
	list: string;
	ownWords?: readonly string[];
}

/** What keeps the setup from starting, or none. A Question Master needs three artists besides. */
export function setupProblem(
	setup: FakeArtistSetup
): 'players' | 'names' | 'words' | 'list' | undefined {
	const players = playersProblem(setup.players);
	if (players) return players;
	if (setup.list === MASTER) return setup.players.length < 4 ? 'players' : undefined;
	if (setup.list === OWN_WORDS)
		return cleanWords(setup.ownWords ?? []).length ? undefined : 'words';
	return WORD_LISTS.some((l) => l.id === setup.list) ? undefined : 'list';
}

/** The seats that draw this round, in seat order: everyone but the Question Master. */
export function artists(game: FakeArtistGame): number[] {
	return game.players.map((_, seat) => seat).filter((seat) => seat !== game.round.master);
}

function newRound(
	game: Omit<FakeArtistGame, 'round'>,
	master: number | undefined,
	random: Random
): FakeArtistGame {
	const seats = game.players.map((_, seat) => seat).filter((seat) => seat !== master);
	const fake = seats[pick(seats.length, random)];
	const first = seats[pick(seats.length, random)];
	const base = { fake, first, dealt: 0, strokes: [] };
	if (master !== undefined) return { ...game, round: { ...base, word: '', master, phase: 'word' } };
	const list = WORD_LISTS.find((l) => l.id === game.list);
	const words = game.list === OWN_WORDS ? game.ownWords : (list?.words ?? []);
	const drawn = drawWords(words, game.used, 1, random);
	return {
		...game,
		used: drawn.used,
		round: {
			...base,
			...(list ? { category: list.name } : {}),
			word: drawn.words[0],
			phase: 'deal'
		}
	};
}

/** A new game from its setup. Throws on a setup with a problem. */
export function startFakeArtist(
	setup: FakeArtistSetup,
	random: Random = Math.random
): FakeArtistGame {
	const problem = setupProblem(setup);
	if (problem) throw new Error(`Fake Artist setup: ${problem}`);
	const players = setup.players.map((n) => n.trim());
	return newRound(
		{
			format: FAKE_ARTIST_FORMAT,
			players,
			laps: setup.laps,
			list: setup.list,
			ownWords: setup.list === OWN_WORDS ? cleanWords(setup.ownWords ?? []) : [],
			used: [],
			points: players.map(() => 0)
		},
		setup.list === MASTER ? pick(players.length, random) : undefined,
		random
	);
}

const withRound = (game: FakeArtistGame, round: Partial<FakeArtistRound>): FakeArtistGame => ({
	...game,
	round: { ...game.round, ...round }
});

/** The Question Master has written the category and word; the cards go round next. */
export function wordWritten(game: FakeArtistGame, category: string, word: string): FakeArtistGame {
	const clean = { category: category.trim(), word: word.trim() };
	if (!clean.word) throw new Error('A Question Master word is blank');
	return withRound(game, { ...clean, phase: 'deal' });
}

/** What one player's card says: the word, or that they are the Fake Artist. */
export function cardOf(
	game: FakeArtistGame,
	seat: number
): { fake: true; category?: string } | { fake: false; category?: string; word: string } {
	const { round } = game;
	const category = round.category ? { category: round.category } : {};
	return seat === round.fake
		? { fake: true, ...category }
		: { fake: false, ...category, word: round.word };
}

/** Pass one device round: the next artist to see their card, or none once all have. */
export function nextToSee(game: FakeArtistGame): number | undefined {
	return artists(game)[game.round.dealt];
}

/** Pass one device round: this artist has seen their card; after the last, the drawing begins. */
export function seen(game: FakeArtistGame): FakeArtistGame {
	const dealt = game.round.dealt + 1;
	return withRound(game, { dealt, ...(dealt >= artists(game).length ? { phase: 'draw' } : {}) });
}

/** Every artist has seen their card, each on their own device: the drawing begins. */
export const allSeen = (game: FakeArtistGame): FakeArtistGame =>
	withRound(game, { dealt: artists(game).length, phase: 'draw' });

/** Whose line is next, and in which lap (from 1), while the drawing goes on. */
export function drawTurn(game: FakeArtistGame): { seat: number; lap: number } | undefined {
	if (game.round.phase !== 'draw') return undefined;
	const order = artists(game);
	const start = order.indexOf(game.round.first);
	const made = game.round.strokes.length;
	return {
		seat: order[(start + made) % order.length],
		lap: Math.floor(made / order.length) + 1
	};
}

/** How far a point may stand off the line without it when a line is thinned, in pad units. */
const THIN = 0.0015;
/** The most points a line keeps, so a scribble never fills the room it is sent to. */
const MAX_POINTS = 400;

/** How far point `i` of a line stands off the straight one between points `from` and `to`. */
function offLine(p: readonly number[], i: number, from: number, to: number): number {
	const [x, y] = [p[i * 3] - p[from * 3], p[i * 3 + 1] - p[from * 3 + 1]];
	const [dx, dy] = [p[to * 3] - p[from * 3], p[to * 3 + 1] - p[from * 3 + 1]];
	const length = Math.hypot(dx, dy);
	if (!length) return Math.hypot(x, y);
	const along = Math.min(1, Math.max(0, (x * dx + y * dy) / (length * length)));
	return Math.hypot(x - along * dx, y - along * dy);
}

/** The points a line keeps so none it drops stood further than `tolerance` off it. */
function thinned(p: readonly number[], tolerance: number): number[] {
	const last = p.length / 3 - 1;
	const keep = new Set([0, last]);
	const spans: [number, number][] = [[0, last]];
	for (let span = spans.pop(); span; span = spans.pop()) {
		const [from, to] = span;
		let far = -1;
		let most = tolerance;
		for (let i = from + 1; i < to; i++) {
			const off = offLine(p, i, from, to);
			if (off > most) [far, most] = [i, off];
		}
		if (far < 0) continue;
		keep.add(far);
		spans.push([from, far], [far, to]);
	}
	return [...keep].sort((a, b) => a - b).flatMap((i) => p.slice(i * 3, i * 3 + 3));
}

/**
 * A turn's line as it is kept and sent: whole triples, places and pressure in range, without
 * the points that don't bend it, so a line is a few hundred bytes and not many thousand.
 */
export function tidyLine(points: readonly number[]): number[] {
	const whole = points.length - (points.length % 3);
	const clean = points.slice(0, whole).map((p, i) => {
		const top = i % 3 === 2 ? 1 : MAX_EXTENT;
		const value = Math.min(top, Math.max(0, Number.isFinite(p) ? p : 0));
		return Math.round(value * 10_000) / 10_000;
	});
	if (clean.length <= 6) return clean;
	let tolerance = THIN;
	let line = thinned(clean, tolerance);
	while (line.length > MAX_POINTS * 3) line = thinned(clean, (tolerance *= 2));
	return line;
}

/** The artist whose turn it is drew their line; after the last lap's last, the pointing. */
export function lineDrawn(game: FakeArtistGame, points: readonly number[]): FakeArtistGame {
	const turn = drawTurn(game);
	if (!turn) throw new Error('No one is drawing');
	const strokes = [...game.round.strokes, { seat: turn.seat, points: tidyLine(points) }];
	const done = strokes.length >= artists(game).length * game.laps;
	return withRound(game, { strokes, ...(done ? { phase: 'vote' } : {}) });
}

/**
 * The artists pointed: the seat pointed at the most, or null when it tied. A Fake Artist not
 * caught wins the round; a caught one names the drawing.
 */
export function pointed(game: FakeArtistGame, accused: number | null): FakeArtistGame {
	if (accused === game.round.fake) return withRound(game, { accused, phase: 'guess' });
	return score(withRound(game, { accused, outcome: 'escaped', phase: 'done' }));
}

/** The caught Fake Artist's one try at the word: right still wins the round. */
export function named(game: FakeArtistGame, right: boolean): FakeArtistGame {
	return score(withRound(game, { outcome: right ? 'guessed' : 'caught', phase: 'done' }));
}

/** This round's points: 2 each to the Fake Artist and Question Master, or 1 to every artist. */
export function roundPoints(game: FakeArtistGame): number[] {
	const { fake, master, outcome } = game.round;
	return game.players.map((_, seat) => {
		if (!outcome) return 0;
		if (outcome === 'caught') return seat === fake || seat === master ? 0 : 1;
		return seat === fake || seat === master ? 2 : 0;
	});
}

function score(game: FakeArtistGame): FakeArtistGame {
	const add = roundPoints(game);
	return { ...game, points: game.points.map((p, i) => p + add[i]) };
}

/** Whoever has reached WIN_POINTS: the game's winners, most points first. */
export function winners(game: FakeArtistGame): number[] {
	const top = Math.max(...game.points);
	return top < WIN_POINTS ? [] : game.points.flatMap((p, seat) => (p === top ? [seat] : []));
}

/** The next round: a new Fake Artist and word, the Question Master passed to the left. */
export function nextRound(game: FakeArtistGame, random: Random = Math.random): FakeArtistGame {
	const { master } = game.round;
	const next = master === undefined ? undefined : (master + 1) % game.players.length;
	return newRound(game, next, random);
}

/** A saved game, or none when it is not one this build plays (another format). */
export function readFakeArtist(raw: unknown): FakeArtistGame | undefined {
	if (typeof raw !== 'object' || raw === null) return undefined;
	const game = raw as Partial<FakeArtistGame>;
	if (game.format !== FAKE_ARTIST_FORMAT || !Array.isArray(game.players) || !game.round)
		return undefined;
	return game as FakeArtistGame;
}
