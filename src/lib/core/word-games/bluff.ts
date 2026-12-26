/**
 * The turns of a game of made-up answers, played by its file (`bluff-rules.ts`; Trevor,
 * 2026-12-17: "same thing for facts"; picked "Build as mocked",
 * 2026-12-22): one player, guessing, hears a strange question and an answer from everyone else.
 * One of them gives the real answer; the others, who know it too, make theirs up. The guesser
 * picks out the made-up ones one by one, and may stop at any time, as picking the real one too
 * early loses the lot. Answers are typed, so it plays the same round a table and online.
 */
import { bluffingRole, honestRole, type BluffRole, type BluffRules } from './bluff-rules.ts';
import { ALL_KINDS, QUESTION_KINDS, type Question, type QuestionKind } from './questions.ts';
import { isBlank, pick, playersProblem, sameWord, type Random } from './table.ts';

/** 2: played from its game's file (Trevor, 2026-12-22, every game in one format). */
export const BLUFF_FORMAT = 2;
export const MAX_ANSWER = 80;

/** Everyone writes; one player guesses; the answers are shown for what they were. */
export type BluffPhase = 'answer' | 'guess' | 'done';
/** How the turn ended: every fake `caught`, the guesser `stopped`, or they `lost` it by picking the real answer. */
export type BluffOutcome = 'caught' | 'stopped' | 'lost';

export interface BluffTurn {
	guesser: number;
	/** The seat with the real answer. */
	honest: number;
	question: Question;
	/** Each seat's answer once given; the guesser's stays null. */
	answers: (string | null)[];
	/** The order the answers are listed in, so it tells nothing. */
	order: number[];
	/** Who the guesser has called a fake, in order. */
	flipped: number[];
	outcome?: BluffOutcome;
	phase: BluffPhase;
}

export interface BluffGame {
	/** Game format, for what is saved; another format reads as no game. */
	format: typeof BLUFF_FORMAT;
	/** The game, by its file's id. */
	game: string;
	/** The file it is played from: a game keeps the one it began with. */
	rules: BluffRules;
	players: string[];
	/** How many times each player guesses. */
	turns: number;
	/** Turns finished or in play, from 1. */
	at: number;
	kind: string;
	/** The kinds to ask from as data packs make them, kept for the turns to come. */
	packs?: readonly QuestionKind[];
	/** Questions already asked, by their text. */
	used: string[];
	points: number[];
	turn: BluffTurn;
}

export interface BluffSetup {
	players: readonly string[];
	turns: number;
	kind: string;
	/** The kinds to ask from as data packs make them, when any adds to them. */
	packs?: readonly QuestionKind[];
}

/** The kinds a setup or game asks from: the one chosen, or every one for `all`. */
function kindsOf({ kind, packs }: Pick<BluffSetup, 'kind' | 'packs'>): readonly QuestionKind[] {
	const kinds = packs ?? QUESTION_KINDS;
	return kind === ALL_KINDS ? kinds : kinds.filter((k) => k.id === kind);
}

/** What keeps the setup from starting, or none. */
export function bluffProblem(
	{ setup: { min, max } }: BluffRules,
	setup: BluffSetup
): 'players' | 'names' | 'list' | undefined {
	const players = playersProblem(setup.players, min, max);
	if (players) return players;
	return kindsOf(setup).some((k) => k.questions.length) ? undefined : 'list';
}

function shuffled(seats: number[], random: Random): number[] {
	const left = [...seats];
	const order: number[] = [];
	while (left.length) order.push(...left.splice(pick(left.length, random), 1));
	return order;
}

function newTurn(game: Omit<BluffGame, 'turn'>, guesser: number, random: Random): BluffGame {
	// With every kind in play, each comes up as often, however many questions it holds.
	const kinds = kindsOf(game);
	const all = (kinds.length > 1 ? kinds[pick(kinds.length, random)] : kinds[0])?.questions ?? [];
	const fresh = all.filter((q) => !game.used.includes(q.question));
	const question = (fresh.length ? fresh : all)[pick(fresh.length || all.length, random)];
	const others = game.players.flatMap((_, seat) => (seat === guesser ? [] : [seat]));
	return {
		...game,
		used: [...game.used, question.question],
		turn: {
			guesser,
			honest: others[pick(others.length, random)],
			question,
			answers: game.players.map(() => null),
			order: shuffled(others, random),
			flipped: [],
			phase: 'answer'
		}
	};
}

/** A new game from its setup, the first player guessing. Throws on a setup with a problem. */
export function startBluff(
	rules: BluffRules,
	setup: BluffSetup,
	random: Random = Math.random
): BluffGame {
	const problem = bluffProblem(rules, setup);
	if (problem) throw new Error(`${rules.id} setup: ${problem}`);
	const players = setup.players.map((n) => n.trim());
	const game = {
		format: BLUFF_FORMAT,
		game: rules.id,
		rules,
		players,
		turns: setup.turns,
		at: 1,
		kind: setup.kind,
		...(setup.packs ? { packs: setup.packs } : {}),
		used: [],
		points: players.map(() => 0)
	} as const;
	return newTurn({ ...game, used: [] }, 0, random);
}

const withTurn = (game: BluffGame, turn: Partial<BluffTurn>): BluffGame => ({
	...game,
	turn: { ...game.turn, ...turn }
});

/** An answer as the table sees it: trimmed, its first letter a capital, so none stands out. */
export function tidyAnswer(text: string): string {
	const trimmed = text.trim().replace(/\s+/g, ' ').replace(/\.$/, '').slice(0, MAX_ANSWER);
	return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

/** The role a seat has this turn; none for the one guessing. */
export function bluffRoleAt(game: BluffGame, seat: number): BluffRole | undefined {
	const { guesser, honest } = game.turn;
	if (seat === guesser) return undefined;
	return (seat === honest ? honestRole : bluffingRole)(game.rules);
}

/** Why a made-up answer won't do: blank, or the real one. */
export function answerProblem(game: BluffGame, text: string): 'blank' | 'real' | undefined {
	if (isBlank(text)) return 'blank';
	return sameWord(text, game.turn.question.answer) ? 'real' : undefined;
}

/** Who still has to answer, in seat order. */
export function answering(game: BluffGame): number[] {
	const { guesser, answers, phase } = game.turn;
	if (phase !== 'answer') return [];
	return answers.flatMap((a, seat) => (a === null && seat !== guesser ? [seat] : []));
}

/** `seat` answers: the honest one always the real one. Once all have, the guesser is up. */
export function answered(game: BluffGame, seat: number, text: string): BluffGame {
	const { honest, question } = game.turn;
	const answer = tidyAnswer(seat === honest ? question.answer : text);
	const next = withTurn(game, { answers: game.turn.answers.with(seat, answer) });
	return answering(next).length ? next : withTurn(next, { phase: 'guess' });
}

/**
 * On without whoever hasn't answered (a player who left): their fakes aren't listed, and the
 * real answer is known anyway. The same game back while no made-up answer has been given, as
 * there would be nothing to find.
 */
export function closedAnswers(game: BluffGame): BluffGame {
	const { honest, order, question, answers } = game.turn;
	const missing = answering(game);
	if (!order.some((seat) => seat !== honest && answers[seat] !== null)) return game;
	return withTurn(game, {
		answers: answers.with(honest, tidyAnswer(question.answer)),
		order: order.filter((seat) => seat === honest || !missing.includes(seat)),
		phase: 'guess'
	});
}

/** The turn's points for each seat, as the file gives them. */
export function turnPoints(game: BluffGame): number[] {
	const { guesser, honest, flipped, order, outcome } = game.turn;
	const { points } = game.rules;
	return game.players.map((_, seat) => {
		if (seat === guesser) {
			if (outcome === 'lost') return 0;
			return flipped.length * points.caught + (outcome === 'caught' ? points.all : 0);
		}
		const caught = flipped.includes(seat);
		if (seat === honest) return caught ? (order.length - flipped.length) * points.honest : 0;
		return caught || !order.includes(seat) ? 0 : flipped.length * points.away;
	});
}

function ended(game: BluffGame, outcome: BluffOutcome): BluffGame {
	const over = withTurn(game, { outcome, phase: 'done' });
	const add = turnPoints(over);
	return { ...over, points: over.points.map((p, seat) => p + add[seat]) };
}

/** The guesser calls `seat`'s answer a fake: the real one ends the turn, the last fake wins it. */
export function called(game: BluffGame, seat: number): BluffGame {
	const { phase, order, flipped, honest } = game.turn;
	if (phase !== 'guess' || !order.includes(seat) || flipped.includes(seat)) return game;
	const next = withTurn(game, { flipped: [...flipped, seat] });
	if (seat === honest) return ended(next, 'lost');
	return next.turn.flipped.length === order.length - 1 ? ended(next, 'caught') : next;
}

/** The guesser stops, and keeps a point for each fake caught. */
export const stopped = (game: BluffGame): BluffGame =>
	game.turn.phase === 'guess' ? ended(game, 'stopped') : game;

/** Everyone has guessed as often as the setup said. */
export const isOver = (game: BluffGame): boolean =>
	game.turn.phase === 'done' && game.at >= game.turns * game.players.length;

/** The next player guesses a new question; a finished game stays as it is. */
export function nextTurn(game: BluffGame, random: Random = Math.random): BluffGame {
	if (game.turn.phase !== 'done' || isOver(game)) return game;
	const guesser = (game.turn.guesser + 1) % game.players.length;
	return newTurn({ ...game, at: game.at + 1 }, guesser, random);
}

/** Another question for the same guesser, when a player can't go on with this one. */
export const skipped = (game: BluffGame, random: Random = Math.random): BluffGame =>
	newTurn(game, game.turn.guesser, random);

/** Who won: the most points once the game is over, several on a tie. */
export function winners(game: BluffGame): number[] {
	if (!isOver(game)) return [];
	const most = Math.max(...game.points);
	return game.points.flatMap((p, seat) => (p === most ? [seat] : []));
}

/** A saved game of `id`, or none when it is not one this build plays (another format). */
export function readBluffGame(raw: unknown, id: string): BluffGame | undefined {
	if (typeof raw !== 'object' || raw === null) return undefined;
	const game = raw as Partial<BluffGame>;
	const reads =
		game.format === BLUFF_FORMAT &&
		game.game === id &&
		!!game.rules &&
		Array.isArray(game.players) &&
		!!game.turn;
	return reads ? (game as BluffGame) : undefined;
}
