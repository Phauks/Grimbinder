/**
 * Insider (Trevor, 2026-12-17, the fourth of the secret word family, under its real name): the
 * Master, known to all, knows the word and answers the table's questions only yes, no or I
 * don't know, on a clock. One of the others, the Insider, also knows the word and steers the
 * table towards it unseen. If the word is not found in time, everyone loses. Once someone finds
 * it, the table first votes on whether that player is the Insider; if not, everyone points at
 * who they think the Insider is, the finder breaking a tie. Rules as
 * https://rulespal.com/insider/rulebook gives them; there are no points.
 */
import {
	drawWords,
	OWN_WORDS,
	pick,
	playersProblem,
	runningClock,
	sourceName,
	sourceWords,
	stoppedClock,
	type Random,
	type RoundClock
} from './table.ts';

export const INSIDER_FORMAT = 2;
export const INSIDER_MIN_PLAYERS = 4;

export type InsiderRole = 'master' | 'insider' | 'common';
export type InsiderPhase = 'deal' | 'ask' | 'guesser' | 'point' | 'done';
/**
 * How a round ended: the word `lost` (not found in time), the Insider `caught`, an innocent
 * finder voted the Insider (`framed`), or the Insider `escaped` the table's votes.
 */
export type InsiderOutcome = 'lost' | 'caught' | 'framed' | 'escaped';

export interface InsiderRound {
	category?: string;
	word: string;
	master: number;
	insider: number;
	/** Pass one phone round: how many players have seen their card. */
	dealt: number;
	clock: RoundClock;
	/** Who found the word. */
	guesser?: number;
	outcome?: InsiderOutcome;
	phase: InsiderPhase;
}

export interface InsiderGame {
	format: typeof INSIDER_FORMAT;
	players: string[];
	list: string;
	ownWords: string[];
	/** The clock, in seconds: any length the host likes (Trevor, 2026-12-18). */
	seconds: number;
	used: string[];
	round: InsiderRound;
}

export interface InsiderSetup {
	players: readonly string[];
	list: string;
	ownWords?: readonly string[];
	/** The clock, in seconds: any length the host likes (Trevor, 2026-12-18). */
	seconds: number;
}

/** What keeps the setup from starting, or none. */
export function setupProblem(
	setup: InsiderSetup
): 'players' | 'names' | 'words' | 'list' | 'clock' | undefined {
	if (setup.players.length < INSIDER_MIN_PLAYERS) return 'players';
	const players = playersProblem(setup.players);
	if (players) return players;
	const words = sourceWords(setup.list, setup.ownWords);
	if (!words) return 'list';
	if (!words.length) return 'words';
	return setup.seconds > 0 ? undefined : 'clock';
}

function newRound(game: Omit<InsiderGame, 'round'>, master: number, random: Random): InsiderGame {
	const drawn = drawWords(sourceWords(game.list, game.ownWords) ?? [], game.used, 1, random);
	const others = game.players.flatMap((_, seat) => (seat === master ? [] : [seat]));
	const category = sourceName(game.list);
	return {
		...game,
		used: drawn.used,
		round: {
			...(category ? { category } : {}),
			word: drawn.words[0],
			master,
			insider: others[pick(others.length, random)],
			dealt: 0,
			clock: { left: game.seconds * 1000 },
			phase: 'deal'
		}
	};
}

/** A new game from its setup, in its first round's deal. Throws on a setup with a problem. */
export function startInsider(setup: InsiderSetup, random: Random = Math.random): InsiderGame {
	const problem = setupProblem(setup);
	if (problem) throw new Error(`Insider setup: ${problem}`);
	const players = setup.players.map((n) => n.trim());
	return newRound(
		{
			format: INSIDER_FORMAT,
			players,
			list: setup.list,
			ownWords: setup.list === OWN_WORDS ? [...(sourceWords(OWN_WORDS, setup.ownWords) ?? [])] : [],
			seconds: setup.seconds,
			used: []
		},
		pick(players.length, random),
		random
	);
}

const withRound = (game: InsiderGame, round: Partial<InsiderRound>): InsiderGame => ({
	...game,
	round: { ...game.round, ...round }
});

export function roleOf(game: InsiderGame, seat: number): InsiderRole {
	const { master, insider } = game.round;
	return seat === master ? 'master' : seat === insider ? 'insider' : 'common';
}

/** What one player's card says: their role, and the word for the Master and the Insider. */
export function cardOf(game: InsiderGame, seat: number): { role: InsiderRole; word?: string } {
	const role = roleOf(game, seat);
	return role === 'common' ? { role } : { role, word: game.round.word };
}

/** Pass one phone round: the next player to see their card, or none once all have. */
export function nextToSee(game: InsiderGame): number | undefined {
	return game.round.dealt < game.players.length ? game.round.dealt : undefined;
}

/** This player has seen their card; after the last, the questions, the clock stopped. */
export function seen(game: InsiderGame): InsiderGame {
	const dealt = game.round.dealt + 1;
	return withRound(game, { dealt, ...(dealt >= game.players.length ? { phase: 'ask' } : {}) });
}

/** Everyone has looked at once, each on their own device: the questions begin. */
export const allSeen = (game: InsiderGame): InsiderGame =>
	withRound(game, { dealt: game.players.length, phase: 'ask' });

export function startClock(game: InsiderGame, now: number): InsiderGame {
	return withRound(game, { clock: runningClock(game.round.clock, now) });
}

export function stopClock(game: InsiderGame, now: number): InsiderGame {
	return withRound(game, { clock: stoppedClock(game.round.clock, now) });
}

/** Who may find the word: anyone but the Master. */
export function canGuess(game: InsiderGame): number[] {
	return game.players.flatMap((_, seat) => (seat === game.round.master ? [] : [seat]));
}

/** `seat` found the word: the clock stops and the table votes on them. */
export function found(game: InsiderGame, seat: number, now: number): InsiderGame {
	return withRound(game, {
		guesser: seat,
		clock: stoppedClock(game.round.clock, now),
		phase: 'guesser'
	});
}

/** Time ran out before anyone found the word: everyone loses. */
export function timeUp(game: InsiderGame): InsiderGame {
	return withRound(game, { clock: { left: 0 }, outcome: 'lost', phase: 'done' });
}

/**
 * The first vote, on the finder (a tie is not most): most say they are the Insider, and the
 * round ends either way; most say not, and the Insider escapes if it was them, or the table
 * points at who it is.
 */
export function guesserVote(game: InsiderGame, most: boolean): InsiderGame {
	const isInsider = game.round.guesser === game.round.insider;
	if (most) return withRound(game, { outcome: isInsider ? 'caught' : 'framed', phase: 'done' });
	if (isInsider) return withRound(game, { outcome: 'escaped', phase: 'done' });
	return withRound(game, { phase: 'point' });
}

/** Who the table may point at: anyone but the Master and the finder, already cleared. */
export function canPoint(game: InsiderGame): number[] {
	const { master, guesser } = game.round;
	return game.players.flatMap((_, seat) => (seat === master || seat === guesser ? [] : [seat]));
}

/** The second vote: the player most pointed at, after the finder breaks any tie. */
export function pointed(game: InsiderGame, seat: number): InsiderGame {
	const outcome: InsiderOutcome = seat === game.round.insider ? 'caught' : 'escaped';
	return withRound(game, { outcome, phase: 'done' });
}

/** The next round: a new word and Insider, the next player round the table the Master. */
export function nextRound(game: InsiderGame, random: Random = Math.random): InsiderGame {
	return newRound(game, (game.round.master + 1) % game.players.length, random);
}

/** A saved game, or none when it is not one this build plays (another format). */
export function readInsider(raw: unknown): InsiderGame | undefined {
	if (typeof raw !== 'object' || raw === null) return undefined;
	const game = raw as Partial<InsiderGame>;
	if (game.format !== INSIDER_FORMAT || !Array.isArray(game.players) || !game.round)
		return undefined;
	return game as InsiderGame;
}
