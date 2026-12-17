/**
 * Imposter, the folk secret word game (Trevor, 2026-12-17: "Let's start with easy games like
 * the secret word games"): every player but one learns the same secret word; the Imposter
 * learns only its category. Going round the table, each player says one word about it, for a
 * set number of rounds; then the table votes on who the Imposter is. A caught Imposter gets one
 * last guess at the word, and a right guess still wins. The rules are the game's common form
 * (one clue word each, a vote, the Imposter's last guess), as the party sites that host it
 * describe it, such as https://play.gameonfamily.com/imposter/how-to-play/; the points are the
 * app's own.
 *
 * One game is a run of rounds, each with a new word and Imposter; the points carry over. The
 * words come from the app's own lists or the host's (Trevor, 2026-12-17, "Our own lists, and
 * typed words"); a typed list is drawn from at random, so whoever typed it can still play.
 *
 * Word grid (Trevor, 2026-12-17, picked with the rest of the word game family): the game in the
 * style of The Chameleon (https://bigpotato.com/blog/how-to-play-the-chameleon-instructions),
 * as an option. Each round lays out 16 words from the list for the whole table to see, the
 * secret word among them, so the Imposter knows the word is one of the 16 and can blend in.
 */
import { WORD_LISTS, type WordList } from './word-lists.ts';

export type ImposterPhase = 'deal' | 'clues' | 'vote' | 'guess' | 'done';

/** How a round ended, for its points. */
export type ImposterOutcome = 'escaped' | 'guessed' | 'caught';

export interface ImposterRound {
	/** The list's id, or `own` for the host's typed words. */
	list: string;
	/** The list's name, which every player sees, the Imposter too; none for typed words. */
	category?: string;
	word: string;
	/** The Imposter's seat, an index into the players. */
	imposter: number;
	/** Word grid: the round's words in their places, the secret word among them. */
	grid?: string[];
	/** Who gives the first clue; the rest follow round the table. */
	first: number;
	/** Pass one phone round: how many players have seen their card. */
	dealt: number;
	/** Clues given so far, across every clue round. */
	clues: number;
	/** The seat the table voted for; null when the vote tied or named no one. */
	accused?: number | null;
	outcome?: ImposterOutcome;
	phase: ImposterPhase;
}

export interface ImposterGame {
	/** Game format, for what is saved; another format reads as no game. */
	format: typeof IMPOSTER_FORMAT;
	players: string[];
	/** Clue rounds before the vote. */
	rounds: number;
	/** The word list chosen: a list's id, or `own`. */
	list: string;
	/** The host's own words, when `list` is `own`. */
	ownWords: string[];
	/** Word grid: each round shows the table GRID_SIZE words, the secret word among them. */
	grid?: boolean;
	/** Words already played this game, so a list repeats only once it runs out. */
	used: string[];
	/** Points by seat, carried from round to round. */
	points: number[];
	round: ImposterRound;
}

export const IMPOSTER_FORMAT = 1;
export const OWN_WORDS = 'own';
export const MIN_IMPOSTER_PLAYERS = 3;
export const MAX_IMPOSTER_PLAYERS = 20;
export const CLUE_ROUND_CHOICES = [1, 2, 3] as const;
/** Words in a word grid: four rows of four. */
export const GRID_SIZE = 16;

export interface ImposterSetup {
	players: readonly string[];
	rounds: number;
	list: string;
	ownWords?: readonly string[];
	grid?: boolean;
}

type Random = () => number;
const pick = (count: number, random: Random) => Math.floor(random() * count);

/** The host's typed words, trimmed, without blanks or repeats. */
export function cleanWords(words: readonly string[]): string[] {
	const seen = new Set<string>();
	return words
		.map((w) => w.trim())
		.filter((w) => w && !seen.has(w.toLowerCase()) && seen.add(w.toLowerCase()));
}

/** What keeps the setup from starting, or none: names, player count, a word to draw. */
export function setupProblem(
	setup: ImposterSetup
): 'players' | 'names' | 'words' | 'list' | 'grid' | undefined {
	const names = setup.players.map((n) => n.trim());
	if (names.length < MIN_IMPOSTER_PLAYERS || names.length > MAX_IMPOSTER_PLAYERS) return 'players';
	if (names.some((n) => !n) || new Set(names.map((n) => n.toLowerCase())).size !== names.length)
		return 'names';
	const words =
		setup.list === OWN_WORDS
			? cleanWords(setup.ownWords ?? [])
			: WORD_LISTS.find((l) => l.id === setup.list)?.words;
	if (!words) return 'list';
	if (!words.length) return 'words';
	return setup.grid && words.length < GRID_SIZE ? 'grid' : undefined;
}

function listOf(game: Pick<ImposterGame, 'list' | 'ownWords'>): WordList {
	if (game.list === OWN_WORDS) return { id: OWN_WORDS, name: '', words: game.ownWords };
	const found = WORD_LISTS.find((l) => l.id === game.list);
	if (!found) throw new Error(`No word list "${game.list}"`);
	return found;
}

function newRound(game: Omit<ImposterGame, 'round'>, random: Random): ImposterGame {
	const list = listOf(game);
	const fresh = list.words.filter((w) => !game.used.includes(w));
	const pool = fresh.length ? fresh : list.words;
	const word = pool[pick(pool.length, random)];
	const count = game.players.length;
	const grid = game.grid ? gridOf(list.words, word, random) : undefined;
	return {
		...game,
		used: fresh.length ? [...game.used, word] : [word],
		round: {
			list: list.id,
			...(list.id === OWN_WORDS ? {} : { category: list.name }),
			word,
			...(grid ? { grid } : {}),
			imposter: pick(count, random),
			first: pick(count, random),
			dealt: 0,
			clues: 0,
			phase: 'deal'
		}
	};
}

/** GRID_SIZE words from the list in a random order, the secret word among them. */
function gridOf(words: readonly string[], word: string, random: Random): string[] {
	const others = words.filter((w) => w !== word);
	const chosen = [word];
	while (chosen.length < GRID_SIZE && others.length)
		chosen.push(others.splice(pick(others.length, random), 1)[0]);
	for (let i = chosen.length - 1; i > 0; i--) {
		const j = pick(i + 1, random);
		[chosen[i], chosen[j]] = [chosen[j], chosen[i]];
	}
	return chosen;
}

/** A new game from its setup, in its first round's deal. Throws on a setup with a problem. */
export function startImposter(setup: ImposterSetup, random: Random = Math.random): ImposterGame {
	const problem = setupProblem(setup);
	if (problem) throw new Error(`Imposter setup: ${problem}`);
	const players = setup.players.map((n) => n.trim());
	return newRound(
		{
			format: IMPOSTER_FORMAT,
			players,
			rounds: setup.rounds,
			list: setup.list,
			ownWords: setup.list === OWN_WORDS ? cleanWords(setup.ownWords ?? []) : [],
			...(setup.grid ? { grid: true } : {}),
			used: [],
			points: players.map(() => 0)
		},
		random
	);
}

const withRound = (game: ImposterGame, round: Partial<ImposterRound>): ImposterGame => ({
	...game,
	round: { ...game.round, ...round }
});

/** What one player's card says: the word, or that they are the Imposter. */
export function cardOf(
	game: ImposterGame,
	seat: number
): { imposter: true; category?: string } | { imposter: false; word: string } {
	const { round } = game;
	return seat === round.imposter
		? { imposter: true, ...(round.category ? { category: round.category } : {}) }
		: { imposter: false, word: round.word };
}

/** Pass one phone round: the next player to see their card, or none once all have. */
export function nextToSee(game: ImposterGame): number | undefined {
	return game.round.dealt < game.players.length ? game.round.dealt : undefined;
}

/** Pass one phone round: this player has seen their card; after the last, the clues begin. */
export function seen(game: ImposterGame): ImposterGame {
	const dealt = game.round.dealt + 1;
	return withRound(game, { dealt, ...(dealt >= game.players.length ? { phase: 'clues' } : {}) });
}

/** Whose clue is now, and in which clue round (from 1), while clues are given. */
export function clueTurn(game: ImposterGame): { seat: number; round: number } | undefined {
	const { round, players } = game;
	if (round.phase !== 'clues') return undefined;
	return {
		seat: (round.first + (round.clues % players.length)) % players.length,
		round: Math.floor(round.clues / players.length) + 1
	};
}

/** The clue now is given; after the last one of the last clue round, the vote. */
export function clueGiven(game: ImposterGame): ImposterGame {
	const clues = game.round.clues + 1;
	const done = clues >= game.players.length * game.rounds;
	return withRound(game, { clues, ...(done ? { phase: 'vote' } : {}) });
}

/**
 * The table's vote: the seat most voted for, or null when the vote tied or named no one. A
 * missed Imposter escapes; a caught one gets the last guess.
 */
export function voted(game: ImposterGame, accused: number | null): ImposterGame {
	if (accused === game.round.imposter) return withRound(game, { accused, phase: 'guess' });
	return score(withRound(game, { accused, outcome: 'escaped', phase: 'done' }));
}

/** The caught Imposter's last guess at the word: right still wins the round. */
export function lastGuess(game: ImposterGame, right: boolean): ImposterGame {
	return score(withRound(game, { outcome: right ? 'guessed' : 'caught', phase: 'done' }));
}

/**
 * Each round's points (the app's own): an Imposter who escapes scores 2, one caught who still
 * guesses the word scores 1, and when the Imposter is caught and guesses wrong every other
 * player scores 1.
 */
export function roundPoints(game: ImposterGame): number[] {
	const { imposter, outcome } = game.round;
	return game.players.map((_, seat) => {
		if (outcome === 'escaped') return seat === imposter ? 2 : 0;
		if (outcome === 'guessed') return seat === imposter ? 1 : 0;
		if (outcome === 'caught') return seat === imposter ? 0 : 1;
		return 0;
	});
}

function score(game: ImposterGame): ImposterGame {
	const add = roundPoints(game);
	return { ...game, points: game.points.map((p, i) => p + add[i]) };
}

/** The next round: a new word and Imposter, the points kept. */
export function nextRound(game: ImposterGame, random: Random = Math.random): ImposterGame {
	return newRound(game, random);
}

/** A saved game, or none when it is not one this build plays (another format). */
export function readImposter(raw: unknown): ImposterGame | undefined {
	if (typeof raw !== 'object' || raw === null) return undefined;
	const game = raw as Partial<ImposterGame>;
	if (game.format !== IMPOSTER_FORMAT || !Array.isArray(game.players) || !game.round)
		return undefined;
	return game as ImposterGame;
}
