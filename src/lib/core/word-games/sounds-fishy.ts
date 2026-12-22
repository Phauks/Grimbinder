/**
 * Sounds Fishy (Trevor, 2026-12-17: "same thing for facts, if doing something fishy"; picked
 * "Build as mocked", 2026-12-22): one player, the Guesser, hears a strange question and an
 * answer from everyone else. One of them, the True Blue Kipper, gives the real answer; the Red
 * Herrings, who know it too, make theirs up. The Guesser picks out the fakes one by one, and may
 * stop at any time, as catching the Kipper too early loses the lot.
 *
 * Players, turns and points as https://rulespal.com/sounds-fishy/rulebook gives them: 4 to 10
 * players, each the Guesser twice at 4 or 5 and once from 6; the Guesser scores 1 for each Red
 * Herring caught and 1 more for catching every one, or nothing with the Kipper caught too early;
 * a Red Herring not caught scores 1 for each player who was; a caught Kipper scores 1 for each
 * player who wasn't. Answers are typed, so it plays the same round a table and online.
 */
import { ALL_KINDS, QUESTION_KINDS, questionsOf, type Question } from './questions.ts';
import { isBlank, pick, playersProblem, sameWord, type Random } from './table.ts';

export const SOUNDS_FISHY_FORMAT = 1;
export const SOUNDS_FISHY_MIN_PLAYERS = 4;
export const SOUNDS_FISHY_MAX_PLAYERS = 10;
/** How many times each player may be the Guesser. */
export const TURN_CHOICES = [1, 2, 3] as const;
export const MAX_ANSWER = 80;

/** Everyone writes; the Guesser guesses; the answers are shown for what they were. */
export type SoundsFishyPhase = 'answer' | 'guess' | 'done';
/** How the turn ended: every fake `caught`, the Guesser `stopped`, or the Kipper `lost` it. */
export type SoundsFishyOutcome = 'caught' | 'stopped' | 'lost';

export interface SoundsFishyTurn {
	guesser: number;
	/** The True Blue Kipper's seat. */
	kipper: number;
	question: Question;
	/** Each seat's answer once given; the Guesser's stays null. */
	answers: (string | null)[];
	/** The order the answers are listed in, so it tells nothing. */
	order: number[];
	/** Who the Guesser has called a fake, in order. */
	flipped: number[];
	outcome?: SoundsFishyOutcome;
	phase: SoundsFishyPhase;
}

export interface SoundsFishyGame {
	/** Game format, for what is saved; another format reads as no game. */
	format: typeof SOUNDS_FISHY_FORMAT;
	players: string[];
	/** How many times each player is the Guesser. */
	turns: number;
	/** Turns finished or in play, from 1. */
	at: number;
	kind: string;
	/** Questions already asked, by their text. */
	used: string[];
	points: number[];
	turn: SoundsFishyTurn;
}

export interface SoundsFishySetup {
	players: readonly string[];
	turns: number;
	kind: string;
}

/** The rulebook's turns as the Guesser: two each at 4 or 5 players, one from 6. */
export const usualTurns = (players: number): number => (players <= 5 ? 2 : 1);

/** What keeps the setup from starting, or none. */
export function setupProblem(setup: SoundsFishySetup): 'players' | 'names' | 'list' | undefined {
	if (setup.players.length > SOUNDS_FISHY_MAX_PLAYERS) return 'players';
	const players = playersProblem(setup.players, SOUNDS_FISHY_MIN_PLAYERS);
	if (players) return players;
	return questionsOf(setup.kind)?.length ? undefined : 'list';
}

function shuffled(seats: number[], random: Random): number[] {
	const left = [...seats];
	const order: number[] = [];
	while (left.length) order.push(...left.splice(pick(left.length, random), 1));
	return order;
}

/** With every kind in play, each comes up as often, however many questions it holds. */
const kindToAsk = (kind: string, random: Random): string =>
	kind === ALL_KINDS ? QUESTION_KINDS[pick(QUESTION_KINDS.length, random)].id : kind;

function newTurn(
	game: Omit<SoundsFishyGame, 'turn'>,
	guesser: number,
	random: Random
): SoundsFishyGame {
	const all = questionsOf(kindToAsk(game.kind, random)) ?? [];
	const fresh = all.filter((q) => !game.used.includes(q.question));
	const question = (fresh.length ? fresh : all)[pick(fresh.length || all.length, random)];
	const others = game.players.flatMap((_, seat) => (seat === guesser ? [] : [seat]));
	return {
		...game,
		used: [...game.used, question.question],
		turn: {
			guesser,
			kipper: others[pick(others.length, random)],
			question,
			answers: game.players.map(() => null),
			order: shuffled(others, random),
			flipped: [],
			phase: 'answer'
		}
	};
}

/** A new game from its setup, the first player guessing. Throws on a setup with a problem. */
export function startSoundsFishy(
	setup: SoundsFishySetup,
	random: Random = Math.random
): SoundsFishyGame {
	const problem = setupProblem(setup);
	if (problem) throw new Error(`Sounds Fishy setup: ${problem}`);
	const players = setup.players.map((n) => n.trim());
	const game = {
		format: SOUNDS_FISHY_FORMAT,
		players,
		turns: setup.turns,
		at: 1,
		kind: setup.kind,
		used: [],
		points: players.map(() => 0)
	} as const;
	return newTurn({ ...game, used: [] }, 0, random);
}

const withTurn = (game: SoundsFishyGame, turn: Partial<SoundsFishyTurn>): SoundsFishyGame => ({
	...game,
	turn: { ...game.turn, ...turn }
});

/** Letter for letter, but for capitals, accents, spaces and punctuation. */
/** An answer as the table sees it: trimmed, its first letter a capital, so none stands out. */
export function tidyAnswer(text: string): string {
	const trimmed = text.trim().replace(/\s+/g, ' ').replace(/\.$/, '').slice(0, MAX_ANSWER);
	return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

/** Why a Red Herring's answer won't do: blank, or the real one. */
export function answerProblem(game: SoundsFishyGame, text: string): 'blank' | 'real' | undefined {
	if (isBlank(text)) return 'blank';
	return sameWord(text, game.turn.question.answer) ? 'real' : undefined;
}

/** Who still has to answer, in seat order. */
export function answering(game: SoundsFishyGame): number[] {
	const { guesser, answers, phase } = game.turn;
	if (phase !== 'answer') return [];
	return answers.flatMap((a, seat) => (a === null && seat !== guesser ? [seat] : []));
}

/** `seat` answers: the Kipper always the real one. Once all have, the Guesser is up. */
export function answered(game: SoundsFishyGame, seat: number, text: string): SoundsFishyGame {
	const { kipper, question } = game.turn;
	const answer = tidyAnswer(seat === kipper ? question.answer : text);
	const next = withTurn(game, { answers: game.turn.answers.with(seat, answer) });
	return answering(next).length ? next : withTurn(next, { phase: 'guess' });
}

/**
 * On without whoever hasn't answered (a player who left): their fakes aren't listed, and the
 * Kipper's answer is known anyway. The same game back while no Red Herring has answered, as
 * there would be nothing to find.
 */
export function closedAnswers(game: SoundsFishyGame): SoundsFishyGame {
	const { kipper, order, question, answers } = game.turn;
	const missing = answering(game);
	if (!order.some((seat) => seat !== kipper && answers[seat] !== null)) return game;
	return withTurn(game, {
		answers: answers.with(kipper, tidyAnswer(question.answer)),
		order: order.filter((seat) => seat === kipper || !missing.includes(seat)),
		phase: 'guess'
	});
}

/** The turn's points for each seat (https://rulespal.com/sounds-fishy/rulebook). */
export function turnPoints(game: SoundsFishyGame): number[] {
	const { guesser, kipper, flipped, order, outcome } = game.turn;
	return game.players.map((_, seat) => {
		if (seat === guesser)
			return outcome === 'lost' ? 0 : flipped.length + (outcome === 'caught' ? 1 : 0);
		const caught = flipped.includes(seat);
		if (seat === kipper) return caught ? order.length - flipped.length : 0;
		return caught || !order.includes(seat) ? 0 : flipped.length;
	});
}

function ended(game: SoundsFishyGame, outcome: SoundsFishyOutcome): SoundsFishyGame {
	const over = withTurn(game, { outcome, phase: 'done' });
	const add = turnPoints(over);
	return { ...over, points: over.points.map((p, seat) => p + add[seat]) };
}

/** The Guesser calls `seat`'s answer a fake: the Kipper ends the turn, the last fake wins it. */
export function called(game: SoundsFishyGame, seat: number): SoundsFishyGame {
	const { phase, order, flipped, kipper } = game.turn;
	if (phase !== 'guess' || !order.includes(seat) || flipped.includes(seat)) return game;
	const next = withTurn(game, { flipped: [...flipped, seat] });
	if (seat === kipper) return ended(next, 'lost');
	return next.turn.flipped.length === order.length - 1 ? ended(next, 'caught') : next;
}

/** The Guesser stops, and keeps a point for each fake caught. */
export const stopped = (game: SoundsFishyGame): SoundsFishyGame =>
	game.turn.phase === 'guess' ? ended(game, 'stopped') : game;

/** Everyone has guessed as often as the setup said. */
export const isOver = (game: SoundsFishyGame): boolean =>
	game.turn.phase === 'done' && game.at >= game.turns * game.players.length;

/** The next player guesses a new question; a finished game stays as it is. */
export function nextTurn(game: SoundsFishyGame, random: Random = Math.random): SoundsFishyGame {
	if (game.turn.phase !== 'done' || isOver(game)) return game;
	const guesser = (game.turn.guesser + 1) % game.players.length;
	return newTurn({ ...game, at: game.at + 1 }, guesser, random);
}

/** Another question for the same Guesser, when a player can't go on with this one. */
export const skipped = (game: SoundsFishyGame, random: Random = Math.random): SoundsFishyGame =>
	newTurn(game, game.turn.guesser, random);

/** Who won: the most points once the game is over, several on a tie. */
export function winners(game: SoundsFishyGame): number[] {
	if (!isOver(game)) return [];
	const most = Math.max(...game.points);
	return game.points.flatMap((p, seat) => (p === most ? [seat] : []));
}

/** A saved game, or none when it is not one this build plays (another format). */
export function readSoundsFishy(raw: unknown): SoundsFishyGame | undefined {
	if (typeof raw !== 'object' || raw === null) return undefined;
	const game = raw as Partial<SoundsFishyGame>;
	if (game.format !== SOUNDS_FISHY_FORMAT || !Array.isArray(game.players) || !game.turn)
		return undefined;
	return game as SoundsFishyGame;
}
