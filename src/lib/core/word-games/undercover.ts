/**
 * Undercover, the secret word game of near words (Trevor, 2026-12-17, picked with the rest of
 * the word game family and named after the real game: "there is no need to rename"). The
 * Civilians all get one word; the Undercover gets a near one from the same list, and nobody is
 * told which word they hold; Mr. White, when playing, gets no word at all. Each clue round every
 * player still in says one word about theirs, then the table votes one player out and their
 * role is shown. Mr. White, voted out, gets one guess at the Civilians' word and wins with it.
 * The Civilians win once every Undercover and Mr. White is out; the others win once one
 * Civilian is left. Rules as https://yanstarstudio.com/undercover-how-to-play describes them.
 */
import {
	drawWords,
	OWN_WORDS,
	pick,
	playersProblem,
	sourceName,
	sourceWords,
	type Random
} from './table.ts';

export type UndercoverRole = 'civilian' | 'undercover' | 'mr-white';
export type UndercoverPhase = 'deal' | 'clues' | 'vote' | 'out' | 'guess' | 'done';
/** Who won: the Civilians, the Undercover side (Undercover and Mr. White), or Mr. White alone. */
export type UndercoverWinner = 'civilians' | 'undercover' | 'mr-white';

export interface UndercoverRound {
	/** The list's name, which every player sees; none for the host's own words. */
	category?: string;
	civilianWord: string;
	undercoverWord: string;
	/** Each seat's role. */
	roles: UndercoverRole[];
	/** Pass one phone round: how many players have seen their card. */
	dealt: number;
	/** Seats voted out, in order. */
	out: number[];
	/** Who gives the first clue of every clue round; never Mr. White. */
	first: number;
	/** Clues given in this clue round. */
	clues: number;
	/** Clue rounds begun, from 1. */
	clueRound: number;
	/** The last vote: the seat voted out, or null when it tied. */
	voted?: number | null;
	winner?: UndercoverWinner;
	phase: UndercoverPhase;
}

export interface UndercoverGame {
	/** Game format, for what is saved; another format reads as no game. */
	format: typeof UNDERCOVER_FORMAT;
	players: string[];
	list: string;
	ownWords: string[];
	undercovers: number;
	mrWhite: boolean;
	/** Words already played this game. */
	used: string[];
	round: UndercoverRound;
}

export interface UndercoverSetup {
	players: readonly string[];
	list: string;
	ownWords?: readonly string[];
	undercovers: number;
	mrWhite: boolean;
}

export const UNDERCOVER_FORMAT = 1;
export const UNDERCOVER_CHOICES = [1, 2, 3] as const;

/** Civilians at the start: they must outnumber the rest and be at least two. */
const civiliansAtStart = (setup: Pick<UndercoverSetup, 'players' | 'undercovers' | 'mrWhite'>) =>
	setup.players.length - setup.undercovers - (setup.mrWhite ? 1 : 0);

/** What keeps the setup from starting, or none. */
export function setupProblem(
	setup: UndercoverSetup
): 'players' | 'names' | 'pair' | 'list' | 'roles' | undefined {
	const players = playersProblem(setup.players);
	if (players) return players;
	const words = sourceWords(setup.list, setup.ownWords);
	if (!words) return 'list';
	if (words.length < 2) return 'pair';
	const civilians = civiliansAtStart(setup);
	const others = setup.players.length - civilians;
	return setup.undercovers < 1 || civilians < 2 || civilians <= others ? 'roles' : undefined;
}

function newRound(game: Omit<UndercoverGame, 'round'>, random: Random): UndercoverGame {
	const words = sourceWords(game.list, game.ownWords) ?? [];
	const drawn = drawWords(words, game.used, 2, random);
	const [civilianWord, undercoverWord] = drawn.words;
	const count = game.players.length;
	const seats = Array.from({ length: count }, (_, i) => i);
	const roles: UndercoverRole[] = seats.map(() => 'civilian');
	const take = () => seats.splice(pick(seats.length, random), 1)[0];
	for (let i = 0; i < game.undercovers; i++) roles[take()] = 'undercover';
	if (game.mrWhite) roles[take()] = 'mr-white';
	const firsts = roles.flatMap((role, seat) => (role === 'mr-white' ? [] : [seat]));
	const category = sourceName(game.list);
	return {
		...game,
		used: drawn.used,
		round: {
			...(category ? { category } : {}),
			civilianWord,
			undercoverWord,
			roles,
			dealt: 0,
			out: [],
			first: firsts[pick(firsts.length, random)],
			clues: 0,
			clueRound: 1,
			phase: 'deal'
		}
	};
}

/** A new game from its setup, in its first round's deal. Throws on a setup with a problem. */
export function startUndercover(
	setup: UndercoverSetup,
	random: Random = Math.random
): UndercoverGame {
	const problem = setupProblem(setup);
	if (problem) throw new Error(`Undercover setup: ${problem}`);
	return newRound(
		{
			format: UNDERCOVER_FORMAT,
			players: setup.players.map((n) => n.trim()),
			list: setup.list,
			ownWords: setup.list === OWN_WORDS ? [...(sourceWords(OWN_WORDS, setup.ownWords) ?? [])] : [],
			undercovers: setup.undercovers,
			mrWhite: setup.mrWhite,
			used: []
		},
		random
	);
}

const withRound = (game: UndercoverGame, round: Partial<UndercoverRound>): UndercoverGame => ({
	...game,
	round: { ...game.round, ...round }
});

/** What one player's card shows: a word, never which word it is, or that they are Mr. White. */
export function cardOf(game: UndercoverGame, seat: number): { word?: string } {
	const { round } = game;
	const role = round.roles[seat];
	if (role === 'mr-white') return {};
	return { word: role === 'undercover' ? round.undercoverWord : round.civilianWord };
}

/** Pass one phone round: the next player to see their card, or none once all have. */
export function nextToSee(game: UndercoverGame): number | undefined {
	return game.round.dealt < game.players.length ? game.round.dealt : undefined;
}

/** Pass one phone round: this player has seen their card; after the last, the clues begin. */
export function seen(game: UndercoverGame): UndercoverGame {
	const dealt = game.round.dealt + 1;
	return withRound(game, { dealt, ...(dealt >= game.players.length ? { phase: 'clues' } : {}) });
}

/** Each player's own device: all have looked at their card, so the clues begin. */
export const allSeen = (game: UndercoverGame): UndercoverGame =>
	withRound(game, { dealt: game.players.length, phase: 'clues' });

/** The seats still in, in clue order: from the first clue giver round the table. */
export function stillIn(game: UndercoverGame): number[] {
	const { round, players } = game;
	return players
		.map((_, i) => (round.first + i) % players.length)
		.filter((seat) => !round.out.includes(seat));
}

/** Whose clue is now, while clues are given. */
export function clueTurn(game: UndercoverGame): number | undefined {
	return game.round.phase === 'clues' ? stillIn(game)[game.round.clues] : undefined;
}

/** The clue now is given; after everyone still in has given one, the vote. */
export function clueGiven(game: UndercoverGame): UndercoverGame {
	const clues = game.round.clues + 1;
	return withRound(game, { clues, ...(clues >= stillIn(game).length ? { phase: 'vote' } : {}) });
}

/** Who has won once these seats are out, if anyone has. */
function winnerOf(game: UndercoverGame, out: readonly number[]): UndercoverWinner | undefined {
	const left = game.round.roles.filter((_, seat) => !out.includes(seat));
	const civilians = left.filter((r) => r === 'civilian').length;
	if (civilians === left.length) return 'civilians';
	return civilians <= 1 ? 'undercover' : undefined;
}

/**
 * The table's vote: the seat voted out, or null when it tied and no one goes. Mr. White voted
 * out guesses next; anyone else's role is shown, and the game ends if a side has won.
 */
export function voted(game: UndercoverGame, seat: number | null): UndercoverGame {
	if (seat === null) return withRound(game, { voted: null, phase: 'out' });
	const out = [...game.round.out, seat];
	if (game.round.roles[seat] === 'mr-white')
		return withRound(game, { voted: seat, out, phase: 'guess' });
	const winner = winnerOf(game, out);
	return withRound(game, { voted: seat, out, phase: winner ? 'done' : 'out', winner });
}

/** Mr. White's guess at the Civilians' word: right wins it for them alone. */
export function mrWhiteGuessed(game: UndercoverGame, right: boolean): UndercoverGame {
	if (right) return withRound(game, { winner: 'mr-white', phase: 'done' });
	const winner = winnerOf(game, game.round.out);
	return withRound(game, { phase: winner ? 'done' : 'out', winner });
}

/** After a vote with no winner: the next clue round, among the players still in. */
export function nextClueRound(game: UndercoverGame): UndercoverGame {
	const { round } = game;
	const first = round.out.includes(round.first)
		? (stillIn(game).find((seat) => round.roles[seat] !== 'mr-white') ?? stillIn(game)[0])
		: round.first;
	return withRound(game, {
		first,
		clues: 0,
		clueRound: round.clueRound + 1,
		voted: undefined,
		phase: 'clues'
	});
}

/** A new round: new words and roles, everyone back in. */
export function nextRound(game: UndercoverGame, random: Random = Math.random): UndercoverGame {
	return newRound(game, random);
}

/** A saved game, or none when it is not one this build plays (another format). */
export function readUndercover(raw: unknown): UndercoverGame | undefined {
	if (typeof raw !== 'object' || raw === null) return undefined;
	const game = raw as Partial<UndercoverGame>;
	if (game.format !== UNDERCOVER_FORMAT || !Array.isArray(game.players) || !game.round)
		return undefined;
	return game as UndercoverGame;
}
