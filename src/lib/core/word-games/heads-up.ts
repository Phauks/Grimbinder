/**
 * Heads Up! (Trevor, 2026-12-17: "I want to build in heads-up as a game as well"; picked "Build
 * both ways to play", 2026-12-22): one player guesses the word everyone else can see, from the
 * clues they shout, before the clock runs out. A word is got or passed, and the next one shows.
 *
 * As its App Store page (https://apps.apple.com/us/app/id623592465) tells it: "Guess the word on
 * the card that's on your head from your friends' clues before the timer runs out", a phone
 * tilted down for a right guess and up to pass. Our own choices, as that page gives no more:
 * each word got is a point, everyone guesses once a round, the turn's words can be marked again
 * after it (a word got on the buzzer), and the most points leads.
 */
import {
	cleanWords,
	clockLeft,
	drawWords,
	OWN_WORDS,
	playersProblem,
	sourceName,
	sourceWords,
	type Random,
	type RoundClock
} from './table.ts';

export const HEADS_UP_FORMAT = 1;
/** One to guess and one to give the clues. */
export const HEADS_UP_MIN_PLAYERS = 2;

/** A turn waits for its guesser, runs on the clock, then its words are gone over. */
export type HeadsUpPhase = 'ready' | 'play' | 'review' | 'done';

export interface HeadsUpWord {
	word: string;
	got: boolean;
}

export interface HeadsUpTurn {
	/** Who guesses; the turns go round in seat order. */
	seat: number;
	/** The word showing now; none unless the clock runs. */
	word?: string;
	/** The words so far, each got or passed. */
	words: HeadsUpWord[];
	clock: RoundClock;
	phase: HeadsUpPhase;
}

export interface HeadsUpGame {
	/** Game format, for what is saved; another format reads as no game. */
	format: typeof HEADS_UP_FORMAT;
	players: string[];
	/** Each turn's clock, in seconds. */
	seconds: number;
	/** A list's id, or `own` for the host's typed words. */
	list: string;
	ownWords: string[];
	used: string[];
	points: number[];
	/** What each seat got this round. */
	added: number[];
	turn: HeadsUpTurn;
}

export interface HeadsUpSetup {
	players: readonly string[];
	seconds: number;
	list: string;
	ownWords?: readonly string[];
}

/** What keeps the setup from starting, or none. */
export function setupProblem(
	setup: HeadsUpSetup
): 'players' | 'names' | 'words' | 'list' | 'clock' | undefined {
	const players = playersProblem(setup.players, HEADS_UP_MIN_PLAYERS);
	if (players) return players;
	const words = sourceWords(setup.list, setup.ownWords);
	if (!words) return 'list';
	if (!words.length) return 'words';
	return setup.seconds > 0 ? undefined : 'clock';
}

const turnOf = (seat: number, seconds: number): HeadsUpTurn => ({
	seat,
	words: [],
	clock: { left: seconds * 1000 },
	phase: 'ready'
});

/** A new game from its setup, its first guesser up. Throws on a setup with a problem. */
export function startHeadsUp(setup: HeadsUpSetup): HeadsUpGame {
	const problem = setupProblem(setup);
	if (problem) throw new Error(`Heads Up! setup: ${problem}`);
	const players = setup.players.map((n) => n.trim());
	return {
		format: HEADS_UP_FORMAT,
		players,
		seconds: setup.seconds,
		list: setup.list,
		ownWords: setup.list === OWN_WORDS ? cleanWords(setup.ownWords ?? []) : [],
		used: [],
		points: players.map(() => 0),
		added: players.map(() => 0),
		turn: turnOf(0, setup.seconds)
	};
}

const withTurn = (game: HeadsUpGame, turn: Partial<HeadsUpTurn>): HeadsUpGame => ({
	...game,
	turn: { ...game.turn, ...turn }
});

/** The list the words come from, which everyone sees; none for the host's own words. */
export const category = (game: HeadsUpGame): string | undefined => sourceName(game.list);

/** How many of the turn's words were got, or passed. */
export const countOf = (words: readonly HeadsUpWord[], got: boolean): number =>
	words.filter((w) => w.got === got).length;

/** The turn is over: its words are gone over, the clock stopped at nothing. */
const review = (game: HeadsUpGame, words: HeadsUpWord[]): HeadsUpGame =>
	withTurn(game, { words, word: undefined, clock: { left: 0 }, phase: 'review' });

/** Shows the next word not yet seen this turn; with none left, the turn is over. */
function nextWord(game: HeadsUpGame, words: HeadsUpWord[], random: Random): HeadsUpGame {
	const seen = new Set(words.map((w) => w.word));
	const left = (sourceWords(game.list, game.ownWords) ?? []).filter((w) => !seen.has(w));
	if (!left.length) return review(game, words);
	const drawn = drawWords(left, game.used, 1, random);
	return withTurn({ ...game, used: drawn.used }, { words, word: drawn.words[0] });
}

/** The guesser is ready: the clock starts and the first word shows. */
export function startTurn(
	game: HeadsUpGame,
	now: number,
	random: Random = Math.random
): HeadsUpGame {
	if (game.turn.phase !== 'ready') return game;
	const clock = { left: game.seconds * 1000, since: now };
	return nextWord(withTurn(game, { clock, phase: 'play' }), [], random);
}

/**
 * Time is up, or the turn was ended: the word still showing counts as passed, until someone
 * says it was got.
 */
export function endTurn(game: HeadsUpGame): HeadsUpGame {
	const { phase, word, words } = game.turn;
	if (phase !== 'play') return game;
	return review(game, word === undefined ? words : [...words, { word, got: false }]);
}

const timeIsUp = (game: HeadsUpGame, now: number): boolean => clockLeft(game.turn.clock, now) <= 0;

/** The word showing was got, or passed, and the next one shows. After time, the turn is over. */
export function markWord(
	game: HeadsUpGame,
	got: boolean,
	now: number,
	random: Random = Math.random
): HeadsUpGame {
	const { phase, word, words } = game.turn;
	if (phase !== 'play' || word === undefined) return game;
	if (timeIsUp(game, now)) return endTurn(game);
	return nextWord(game, [...words, { word, got }], random);
}

/** Going over the turn's words: one marked the other way. */
export function remarkWord(game: HeadsUpGame, index: number): HeadsUpGame {
	const { phase, words } = game.turn;
	if (phase !== 'review' || !words[index]) return game;
	return withTurn(game, { words: words.with(index, { ...words[index], got: !words[index].got }) });
}

/** The turn scores a point for each word got, and the next player is up, or the round is over. */
export function nextTurn(game: HeadsUpGame): HeadsUpGame {
	const { seat, words, phase } = game.turn;
	if (phase === 'play' || phase === 'done') return game;
	const got = countOf(words, true);
	const scored = {
		...game,
		points: game.points.with(seat, game.points[seat] + got),
		added: game.added.with(seat, got)
	};
	if (seat + 1 >= game.players.length) return withTurn(scored, { phase: 'done' });
	return { ...scored, turn: turnOf(seat + 1, game.seconds) };
}

/** Another round, everyone guessing once more, the points kept. */
export function nextRound(game: HeadsUpGame): HeadsUpGame {
	return { ...game, added: game.players.map(() => 0), turn: turnOf(0, game.seconds) };
}

/** Who has the most points: several on a tie, none when no word was got. */
export function leaders(game: HeadsUpGame): number[] {
	const most = Math.max(...game.points);
	return most ? game.points.flatMap((p, seat) => (p === most ? [seat] : [])) : [];
}

/** A saved game, or none when it is not one this build plays (another format). */
export function readHeadsUp(raw: unknown): HeadsUpGame | undefined {
	if (typeof raw !== 'object' || raw === null) return undefined;
	const game = raw as Partial<HeadsUpGame>;
	if (game.format !== HEADS_UP_FORMAT || !Array.isArray(game.players) || !game.turn)
		return undefined;
	return game as HeadsUpGame;
}
