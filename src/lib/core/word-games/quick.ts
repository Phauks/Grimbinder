/**
 * The turns of a quick guessing game, played by its file (`quick-rules.ts`; Trevor, 2026-12-17: "I
 * want to build in heads-up as a game as well"; picked "Build both ways to play", 2026-12-22): one
 * player guesses the word everyone else can see, from the clues they shout, before the clock runs
 * out. A word is got or passed, and the next one shows.
 *
 * Our own choices, as Heads Up!'s App Store page (https://apps.apple.com/us/app/id623592465) says
 * no more than that: each word got is a point, everyone guesses once a round, the turn's words can
 * be marked again after it (a word got on the buzzer), and the most points leads.
 */
import { isQuickGame, QUICK_GAMES, quickRules, type QuickRules } from './quick-rules.ts';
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

/** 2: played from its game's file (Trevor, 2026-12-22, every game in one format). */
export const QUICK_FORMAT = 2;

/** A turn waits for its guesser, runs on the clock, then its words are gone over. */
export type QuickPhase = 'ready' | 'play' | 'review' | 'done';

export interface QuickWord {
	word: string;
	got: boolean;
}

export interface QuickTurn {
	/** Who guesses; the turns go round in seat order. */
	seat: number;
	/** The word showing now; none unless the clock runs. */
	word?: string;
	/** The words so far, each got or passed. */
	words: QuickWord[];
	clock: RoundClock;
	phase: QuickPhase;
}

export interface QuickGame {
	/** Game format, for what is saved; another format reads as no game. */
	format: typeof QUICK_FORMAT;
	/** The game, by its file's id. */
	game: string;
	/** The file it is played from, when the app doesn't bring the game: it keeps the one it began with. */
	rules?: QuickRules;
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
	turn: QuickTurn;
}

export interface QuickSetup {
	players: readonly string[];
	seconds: number;
	list: string;
	ownWords?: readonly string[];
}

export const quickRulesOf = (game: Pick<QuickGame, 'game' | 'rules'>): QuickRules =>
	game.rules ?? quickRules(game.game);

/** What keeps the setup from starting, or none. */
export function quickProblem(
	rules: QuickRules,
	setup: QuickSetup
): 'players' | 'names' | 'words' | 'list' | 'clock' | undefined {
	const players = playersProblem(setup.players, rules.setup.min, rules.setup.max);
	if (players) return players;
	const words = sourceWords(setup.list, setup.ownWords);
	if (!words) return 'list';
	if (!words.length) return 'words';
	return setup.seconds > 0 ? undefined : 'clock';
}

const turnOf = (seat: number, seconds: number): QuickTurn => ({
	seat,
	words: [],
	clock: { left: seconds * 1000 },
	phase: 'ready'
});

/** A new game from its setup, its first guesser up. Throws on a setup with a problem. */
export function startQuick(rules: QuickRules, setup: QuickSetup): QuickGame {
	const problem = quickProblem(rules, setup);
	if (problem) throw new Error(`${rules.id} setup: ${problem}`);
	const players = setup.players.map((n) => n.trim());
	return {
		format: QUICK_FORMAT,
		game: rules.id,
		// Its file is kept with it only when the app doesn't bring the game.
		...(QUICK_GAMES.includes(rules) ? {} : { rules }),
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

const withTurn = (game: QuickGame, turn: Partial<QuickTurn>): QuickGame => ({
	...game,
	turn: { ...game.turn, ...turn }
});

/** The list the words come from, which everyone sees; none for the host's own words. */
export const category = (game: QuickGame): string | undefined => sourceName(game.list);

/** How many of the turn's words were got, or passed. */
export const countOf = (words: readonly QuickWord[], got: boolean): number =>
	words.filter((w) => w.got === got).length;

/** The turn is over: its words are gone over, the clock stopped at nothing. */
const review = (game: QuickGame, words: QuickWord[]): QuickGame =>
	withTurn(game, { words, word: undefined, clock: { left: 0 }, phase: 'review' });

/** Shows the next word not yet seen this turn; with none left, the turn is over. */
function nextWord(game: QuickGame, words: QuickWord[], random: Random): QuickGame {
	const seen = new Set(words.map((w) => w.word));
	const left = (sourceWords(game.list, game.ownWords) ?? []).filter((w) => !seen.has(w));
	if (!left.length) return review(game, words);
	const drawn = drawWords(left, game.used, 1, random);
	return withTurn({ ...game, used: drawn.used }, { words, word: drawn.words[0] });
}

/** The guesser is ready: the clock starts and the first word shows. */
export function startTurn(game: QuickGame, now: number, random: Random = Math.random): QuickGame {
	if (game.turn.phase !== 'ready') return game;
	const clock = { left: game.seconds * 1000, since: now };
	return nextWord(withTurn(game, { clock, phase: 'play' }), [], random);
}

/**
 * Time is up, or the turn was ended: the word still showing counts as passed, until someone
 * says it was got.
 */
export function endTurn(game: QuickGame): QuickGame {
	const { phase, word, words } = game.turn;
	if (phase !== 'play') return game;
	return review(game, word === undefined ? words : [...words, { word, got: false }]);
}

const timeIsUp = (game: QuickGame, now: number): boolean => clockLeft(game.turn.clock, now) <= 0;

/** The word showing was got, or passed, and the next one shows. After time, the turn is over. */
export function markWord(
	game: QuickGame,
	got: boolean,
	now: number,
	random: Random = Math.random
): QuickGame {
	const { phase, word, words } = game.turn;
	if (phase !== 'play' || word === undefined) return game;
	if (timeIsUp(game, now)) return endTurn(game);
	return nextWord(game, [...words, { word, got }], random);
}

/** Going over the turn's words: one marked the other way. */
export function remarkWord(game: QuickGame, index: number): QuickGame {
	const { phase, words } = game.turn;
	if (phase !== 'review' || !words[index]) return game;
	return withTurn(game, { words: words.with(index, { ...words[index], got: !words[index].got }) });
}

/** The turn scores a point for each word got, and the next player is up, or the round is over. */
export function nextTurn(game: QuickGame): QuickGame {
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
export function nextRound(game: QuickGame): QuickGame {
	return { ...game, added: game.players.map(() => 0), turn: turnOf(0, game.seconds) };
}

/** Who has the most points: several on a tie, none when no word was got. */
export function leaders(game: QuickGame): number[] {
	const most = Math.max(...game.points);
	return most ? game.points.flatMap((p, seat) => (p === most ? [seat] : [])) : [];
}

/** A saved game of `id`, or none when it is not one this build plays (another format). */
export function readQuickGame(raw: unknown, id: string): QuickGame | undefined {
	if (typeof raw !== 'object' || raw === null) return undefined;
	const game = raw as Partial<QuickGame>;
	const reads =
		game.format === QUICK_FORMAT &&
		game.game === id &&
		(isQuickGame(id) || !!game.rules) &&
		Array.isArray(game.players) &&
		!!game.turn;
	return reads ? (game as QuickGame) : undefined;
}
