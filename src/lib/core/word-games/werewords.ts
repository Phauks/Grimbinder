/**
 * Werewords (Trevor, 2026-12-17, the fifth of the secret word family, under its real name): the
 * Mayor, known to all, knows the word and answers the table's yes or no questions with a
 * limited stock of answers: Yes and No from one shared pile, a few Maybe, one So close and one
 * Correct. The Mayor also has a secret role, Villager or Werewolf. The Seer and the werewolves
 * know the word too; the werewolves want it not found, the Seer helps without being spotted.
 * If the word is found, the werewolves name who they think the Seer is, and win if right; if
 * the clock or the Yes and No answers run out first, the table points at who they think a
 * werewolf is, and the village wins if right. Rules as https://gamerules.com/rules/werewords/
 * gives them: 4 to 10 players, a second werewolf from 7, 36 Yes or No, 10 Maybe, one So close,
 * one Correct and a 4 minute day.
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

export const WEREWORDS_FORMAT = 2;
export const WEREWORDS_MIN_PLAYERS = 4;
export const WEREWORDS_MAX_PLAYERS = 10;
/** From this many players there are two werewolves. */
export const TWO_WEREWOLVES = 7;
/** The Mayor's stock of each answer; Yes and No share one pile. */
export const ANSWER_STOCK = { yesNo: 36, maybe: 10, soClose: 1 } as const;
/** How long the werewolves talk over who the Seer is once the word is found. */
export const SEER_HUNT_MS = 15_000;

export type WerewordsRole = 'villager' | 'werewolf' | 'seer';
export type Answer = 'yes' | 'no' | 'maybe' | 'soClose';
export type WerewordsPhase = 'deal' | 'ask' | 'seer' | 'werewolf' | 'done';
/**
 * How a round ended. The word found: the werewolves `named` the Seer, or `missed`. The word
 * not found: the table `caught` a werewolf, or a werewolf `escaped`.
 */
export type WerewordsOutcome = 'named' | 'missed' | 'caught' | 'escaped';

export interface AnswersLeft {
	yesNo: number;
	maybe: number;
	soClose: number;
}

export interface WerewordsRound {
	category?: string;
	word: string;
	mayor: number;
	seer: number;
	werewolves: number[];
	/** Pass one phone round: how many players have seen their card. */
	dealt: number;
	clock: RoundClock;
	answers: AnswersLeft;
	/** Why the word was not found, once the vote is on. */
	ranOut?: 'time' | 'answers';
	/** The werewolves' talk over who the Seer is, once the word is found. */
	hunt?: RoundClock;
	/** Who the werewolves or the table named. */
	named?: number;
	outcome?: WerewordsOutcome;
	phase: WerewordsPhase;
}

export interface WerewordsGame {
	format: typeof WEREWORDS_FORMAT;
	players: string[];
	list: string;
	ownWords: string[];
	/** The clock, in seconds: any length the host likes (Trevor, 2026-12-18). */
	seconds: number;
	used: string[];
	round: WerewordsRound;
}

export interface WerewordsSetup {
	players: readonly string[];
	list: string;
	ownWords?: readonly string[];
	/** The clock, in seconds: any length the host likes (Trevor, 2026-12-18). */
	seconds: number;
}

/** What keeps the setup from starting, or none. */
export function setupProblem(
	setup: WerewordsSetup
): 'players' | 'names' | 'words' | 'list' | 'clock' | undefined {
	const count = setup.players.length;
	if (count < WEREWORDS_MIN_PLAYERS || count > WEREWORDS_MAX_PLAYERS) return 'players';
	const players = playersProblem(setup.players);
	if (players) return players;
	const words = sourceWords(setup.list, setup.ownWords);
	if (!words) return 'list';
	if (!words.length) return 'words';
	return setup.seconds > 0 ? undefined : 'clock';
}

/** How many werewolves a table of this size has. */
export const werewolfCount = (players: number): number => (players >= TWO_WEREWOLVES ? 2 : 1);

function newRound(
	game: Omit<WerewordsGame, 'round'>,
	mayor: number,
	random: Random
): WerewordsGame {
	const drawn = drawWords(sourceWords(game.list, game.ownWords) ?? [], game.used, 1, random);
	const seats = game.players.map((_, seat) => seat);
	// The Seer is never the Mayor; the Mayor may be a werewolf.
	const others = seats.filter((seat) => seat !== mayor);
	const seer = others[pick(others.length, random)];
	const open = seats.filter((seat) => seat !== seer);
	const werewolves: number[] = [];
	for (let i = 0; i < werewolfCount(game.players.length); i++) {
		const left = open.filter((seat) => !werewolves.includes(seat));
		werewolves.push(left[pick(left.length, random)]);
	}
	const category = sourceName(game.list);
	return {
		...game,
		used: drawn.used,
		round: {
			...(category ? { category } : {}),
			word: drawn.words[0],
			mayor,
			seer,
			werewolves: werewolves.sort((a, b) => a - b),
			dealt: 0,
			clock: { left: game.seconds * 1000 },
			answers: { ...ANSWER_STOCK },
			phase: 'deal'
		}
	};
}

/** A new game from its setup, in its first round's deal. Throws on a setup with a problem. */
export function startWerewords(setup: WerewordsSetup, random: Random = Math.random): WerewordsGame {
	const problem = setupProblem(setup);
	if (problem) throw new Error(`Werewords setup: ${problem}`);
	const players = setup.players.map((n) => n.trim());
	return newRound(
		{
			format: WEREWORDS_FORMAT,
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

const withRound = (game: WerewordsGame, round: Partial<WerewordsRound>): WerewordsGame => ({
	...game,
	round: { ...game.round, ...round }
});

export function roleOf(game: WerewordsGame, seat: number): WerewordsRole {
	const { seer, werewolves } = game.round;
	return seat === seer ? 'seer' : werewolves.includes(seat) ? 'werewolf' : 'villager';
}

/**
 * What one player's card says: their secret role, whether they are the Mayor, the word for the
 * Mayor, the Seer and the werewolves, and each werewolf's fellow werewolf.
 */
export function cardOf(
	game: WerewordsGame,
	seat: number
): { role: WerewordsRole; mayor: boolean; word?: string; pack?: number[] } {
	const role = roleOf(game, seat);
	const mayor = seat === game.round.mayor;
	const knows = mayor || role !== 'villager';
	const pack = game.round.werewolves.filter((w) => w !== seat);
	return {
		role,
		mayor,
		...(knows ? { word: game.round.word } : {}),
		...(role === 'werewolf' && pack.length ? { pack } : {})
	};
}

/** Pass one phone round: the next player to see their card, or none once all have. */
export function nextToSee(game: WerewordsGame): number | undefined {
	return game.round.dealt < game.players.length ? game.round.dealt : undefined;
}

/** This player has seen their card; after the last, the questions, the clock stopped. */
export function seen(game: WerewordsGame): WerewordsGame {
	const dealt = game.round.dealt + 1;
	return withRound(game, { dealt, ...(dealt >= game.players.length ? { phase: 'ask' } : {}) });
}

/** Everyone has looked at once, each on their own device: the questions begin. */
export const allSeen = (game: WerewordsGame): WerewordsGame =>
	withRound(game, { dealt: game.players.length, phase: 'ask' });

export function startClock(game: WerewordsGame, now: number): WerewordsGame {
	return withRound(game, { clock: runningClock(game.round.clock, now) });
}

export function stopClock(game: WerewordsGame, now: number): WerewordsGame {
	return withRound(game, { clock: stoppedClock(game.round.clock, now) });
}

const STOCK_OF: Record<Answer, keyof AnswersLeft> = {
	yes: 'yesNo',
	no: 'yesNo',
	maybe: 'maybe',
	soClose: 'soClose'
};

/** Whether the Mayor still has this answer to give. */
export const canAnswer = (game: WerewordsGame, answer: Answer): boolean =>
	game.round.answers[STOCK_OF[answer]] > 0;

/**
 * The Mayor gives one answer from their stock. The last Yes or No ends the questions: the word
 * can no longer be found, and the table votes on a werewolf.
 */
export function answered(game: WerewordsGame, answer: Answer, now: number): WerewordsGame {
	if (!canAnswer(game, answer)) return game;
	const stock = STOCK_OF[answer];
	const answers = { ...game.round.answers, [stock]: game.round.answers[stock] - 1 };
	if (answers.yesNo > 0) return withRound(game, { answers });
	return withRound(game, {
		answers,
		clock: stoppedClock(game.round.clock, now),
		ranOut: 'answers',
		phase: 'werewolf'
	});
}

/** Someone said the word: the clock stops and the werewolves talk over who the Seer is. */
export function correct(game: WerewordsGame, now: number): WerewordsGame {
	return withRound(game, {
		clock: stoppedClock(game.round.clock, now),
		hunt: { left: SEER_HUNT_MS, since: now },
		phase: 'seer'
	});
}

/** Time ran out before the word was found: the table votes on a werewolf. */
export function timeUp(game: WerewordsGame): WerewordsGame {
	return withRound(game, { clock: { left: 0 }, ranOut: 'time', phase: 'werewolf' });
}

/** Who the werewolves may name as the Seer: anyone but the Mayor, who is never the Seer. */
export const canName = (game: WerewordsGame): number[] =>
	game.players.flatMap((_, seat) => (seat === game.round.mayor ? [] : [seat]));

/** The werewolves named who they think the Seer is. */
export function namedSeer(game: WerewordsGame, seat: number): WerewordsGame {
	return withRound(game, {
		named: seat,
		outcome: seat === game.round.seer ? 'named' : 'missed',
		phase: 'done'
	});
}

/** The table pointed most at this player as a werewolf. */
export function pointedAt(game: WerewordsGame, seat: number): WerewordsGame {
	return withRound(game, {
		named: seat,
		outcome: game.round.werewolves.includes(seat) ? 'caught' : 'escaped',
		phase: 'done'
	});
}

/** The vote named no one at all: the werewolves missed the Seer, or a werewolf escaped. */
export function noOneNamed(game: WerewordsGame): WerewordsGame {
	const outcome: WerewordsOutcome = game.round.phase === 'seer' ? 'missed' : 'escaped';
	return withRound(game, { outcome, phase: 'done' });
}

/** The next round: a new word and roles, the next player round the table the Mayor. */
export function nextRound(game: WerewordsGame, random: Random = Math.random): WerewordsGame {
	return newRound(game, (game.round.mayor + 1) % game.players.length, random);
}

/** A saved game, or none when it is not one this build plays (another format). */
export function readWerewords(raw: unknown): WerewordsGame | undefined {
	if (typeof raw !== 'object' || raw === null) return undefined;
	const game = raw as Partial<WerewordsGame>;
	if (game.format !== WEREWORDS_FORMAT || !Array.isArray(game.players) || !game.round)
		return undefined;
	return game as WerewordsGame;
}
