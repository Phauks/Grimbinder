/**
 * The rounds of a secret word game, played by its file (`rules.ts`): cards are dealt, everyone
 * gives clues in turn (a word aloud, or a line on a shared drawing), then the table votes. One
 * vote ends the round (Imposter, Sketchy Character), or each puts a player out and
 * play goes on until a side has won (Crossed Wires). Whoever is voted for may have one guess at the
 * word, if their role has it.
 *
 * One game is a run of rounds, each with new words and roles; points carry over. The words come
 * from the app's own lists or the host's (Trevor, 2026-12-17, "Our own lists, and typed words"),
 * a typed list drawn from at random so whoever typed it can still play, or from a player who
 * writes each round's (`word.master`).
 */
import type { WordParts } from '#lib/core/data/ruleset/read-word.ts';
import { countChoices, oddRoles, restOf, roleOf } from './rules.ts';
import type { WordRole, WordRules } from './rules.ts';
import { tidyLine, type Stroke } from './strokes.ts';
import {
	cleanWords,
	drawWords,
	OWN_WORDS,
	pick,
	playersProblem,
	sourceName,
	sourceWords,
	type PackList,
	type Random
} from './table.ts';

/** `word`: a player is writing it. `out`: a vote is counted and play goes on. */
export type CluePhase = 'word' | 'deal' | 'clues' | 'vote' | 'out' | 'guess' | 'done';

/**
 * How a round ended. `caught`: those who hold the word found the rest. `escaped`: they didn't.
 * `guessed`: a player voted for guessed the word.
 */
export type ClueOutcome = 'escaped' | 'guessed' | 'caught';

export interface ClueRound {
	/** The category every player sees; none for the host's own words. */
	category?: string;
	/** The word most hold; empty until the player who writes it has. */
	word: string;
	/** The near word, when a role holds one. */
	near?: string;
	/** Each seat's role; none for the player who writes the word. */
	roles: (string | null)[];
	/** The seat that writes the word, and neither gives clues nor votes. */
	master?: number;
	/** The word grid: the words everyone sees in their places, the secret one among them. */
	grid?: string[];
	/** One phone passed round: how many players have seen their card. */
	dealt: number;
	/** Who gives the first clue; the rest follow round the table. */
	first: number;
	/** Clues given since the last vote. */
	clues: number;
	/** How many votes the clues have led up to, this one too, from 1. */
	turn: number;
	/** The drawing so far, where a clue is a line. */
	strokes: Stroke[];
	/** Seats voted out, in order. */
	out: number[];
	/** The last vote: the seat it named, or null when it tied. */
	voted?: number | null;
	outcome?: ClueOutcome;
	phase: CluePhase;
}

export interface ClueGame {
	/** Game format, for what is saved; another format reads as no game. */
	format: typeof CLUE_FORMAT;
	/** The game, by its file's id. */
	game: string;
	/** The file it is played from: a game keeps the one it began with. */
	rules: WordRules;
	players: string[];
	/** Times round the table before a vote. */
	rounds: number;
	/** How many of each role the host may count are dealt. */
	counts: Record<string, number>;
	/** A list's id, `own` for the host's typed words, or `master` for a player who writes it. */
	list: string;
	ownWords: string[];
	/** The list as data packs make it, kept for the rounds to come. */
	pack?: PackList;
	/** Each round shows the table a word grid. */
	grid: boolean;
	/** Words already played this game, so a list repeats only once it runs out. */
	used: string[];
	/** Points by seat, carried from round to round. */
	points: number[];
	round: ClueRound;
}

export interface ClueSetup {
	players: readonly string[];
	rounds: number;
	counts: Readonly<Record<string, number>>;
	list: string;
	ownWords?: readonly string[];
	/** The list as data packs make it, when any adds to it. */
	pack?: PackList;
	grid?: boolean;
}

/** 2: played from its game's file (Trevor, 2026-12-22, every game in one format). */
export const CLUE_FORMAT = 2;
/** The word source where a player writes each round's word. */
export const MASTER = 'master';

/** How many of a role are dealt: as the host chose, or one. */
const countOf = (role: WordRole, counts: ClueSetup['counts']): number =>
	role.count ? (counts[role.id] ?? role.count.first) : 1;

/** Whether a role dealt holds a near word, so each round draws two. */
const needsNear = (rules: WordParts, counts: ClueSetup['counts']): boolean =>
	oddRoles(rules).some((role) => role.card === 'near' && countOf(role, counts) > 0);

/** The fewest who can play: one more when a player writes the word. */
export const leastPlayers = (rules: WordParts, list: string): number =>
	rules.setup.min + (list === MASTER ? 1 : 0);

export type ClueProblem = 'players' | 'names' | 'words' | 'pair' | 'list' | 'grid' | 'roles';

/** What keeps the setup from starting, or none. */
export function setupProblem(rules: WordParts, setup: ClueSetup): ClueProblem | undefined {
	const { list, counts } = setup;
	const players = playersProblem(setup.players, leastPlayers(rules, list), rules.setup.max);
	if (players) return players;
	const master = list === MASTER && !!rules.word.master;
	if (list === MASTER && !master) return 'list';
	if (!master) {
		const words = sourceWords(list, setup.ownWords, setup.pack);
		if (!words) return 'list';
		if (!words.length) return 'words';
		if (needsNear(rules, counts) && words.length < 2) return 'pair';
		if (setup.grid && words.length < (rules.word.grid ?? 0)) return 'grid';
	}
	const odd = oddRoles(rules).map((role) => ({ role, count: countOf(role, counts) }));
	if (odd.some(({ role, count }) => !countChoices(role).includes(count))) return 'roles';
	// Those who hold the word must outnumber the rest, and be at least two.
	const others = odd.reduce((sum, { count }) => sum + count, 0);
	const rest = setup.players.length - (master ? 1 : 0) - others;
	return others < 1 || rest < 2 || rest <= others ? 'roles' : undefined;
}

/** `size` words from the list in a random order, the secret word among them. */
function gridOf(words: readonly string[], word: string, size: number, random: Random): string[] {
	const others = words.filter((w) => w !== word);
	const chosen = [word];
	while (chosen.length < size && others.length)
		chosen.push(others.splice(pick(others.length, random), 1)[0]);
	for (let i = chosen.length - 1; i > 0; i--) {
		const j = pick(i + 1, random);
		[chosen[i], chosen[j]] = [chosen[j], chosen[i]];
	}
	return chosen;
}

type Table = Omit<ClueGame, 'round'>;

/** The round's words out of the list, or none yet when a player writes them. */
function wordsOf(table: Table, master: number | undefined, random: Random) {
	if (master !== undefined)
		return { used: table.used, round: { word: '', phase: 'word' as const } };
	const rules = table.rules;
	const words = sourceWords(table.list, table.ownWords, table.pack) ?? [];
	const count = needsNear(rules, table.counts) ? 2 : 1;
	const drawn = drawWords(words, table.used, count, random);
	const [word, near] = drawn.words;
	const category = sourceName(table.list, table.pack);
	const size = table.grid ? rules.word.grid : undefined;
	return {
		used: drawn.used,
		round: {
			...(category ? { category } : {}),
			word,
			...(near === undefined ? {} : { near }),
			...(size ? { grid: gridOf(words, word, size, random) } : {}),
			phase: 'deal' as const
		}
	};
}

function newRound(table: Table, master: number | undefined, random: Random): ClueGame {
	const rules = table.rules;
	const { used, round } = wordsOf(table, master, random);
	const seats = table.players.map((_, seat) => seat).filter((seat) => seat !== master);
	const rest = restOf(rules).id;
	const roles = table.players.map((_, seat) => (seat === master ? null : rest));
	const left = [...seats];
	for (const role of oddRoles(rules)) {
		for (let i = countOf(role, table.counts); i > 0; i--)
			roles[left.splice(pick(left.length, random), 1)[0]] = role.id;
	}
	const openers = seats.filter((seat) => !roleOf(rules, roles[seat]!).notFirst);
	return {
		...table,
		used,
		round: {
			...round,
			roles,
			...(master === undefined ? {} : { master }),
			dealt: 0,
			first: openers[pick(openers.length, random)],
			clues: 0,
			turn: 1,
			strokes: [],
			out: []
		}
	};
}

/** A new game from its setup, in its first round's deal. Throws on a setup with a problem. */
export function startClues(
	rules: WordRules,
	setup: ClueSetup,
	random: Random = Math.random
): ClueGame {
	const problem = setupProblem(rules, setup);
	if (problem) throw new Error(`${rules.id} setup: ${problem}`);
	const players = setup.players.map((n) => n.trim());
	const counted = oddRoles(rules).filter((role) => role.count);
	return newRound(
		{
			format: CLUE_FORMAT,
			game: rules.id,
			rules,
			players,
			rounds: setup.rounds,
			counts: Object.fromEntries(counted.map((role) => [role.id, countOf(role, setup.counts)])),
			list: setup.list,
			ownWords: setup.list === OWN_WORDS ? cleanWords(setup.ownWords ?? []) : [],
			...(setup.pack ? { pack: setup.pack } : {}),
			grid: !!setup.grid && !!rules.word.grid && setup.list !== MASTER,
			used: [],
			points: players.map(() => 0)
		},
		setup.list === MASTER ? pick(players.length, random) : undefined,
		random
	);
}

const withRound = (game: ClueGame, round: Partial<ClueRound>): ClueGame => ({
	...game,
	round: { ...game.round, ...round }
});

/** The word is written, with its category; the cards are dealt next. */
export function wordWritten(game: ClueGame, category: string, word: string): ClueGame {
	const clean = { category: category.trim(), word: word.trim() };
	if (!clean.word) throw new Error('The word written is blank');
	return withRound(game, { ...clean, phase: 'deal' });
}

/** The role a seat was dealt; none for the player who writes the word. */
export function roleAt(game: ClueGame, seat: number): WordRole | undefined {
	const id = game.round.roles[seat];
	return id ? roleOf(game.rules, id) : undefined;
}

/**
 * What a player's card says: their word, and never which word it is, or for one who holds none,
 * their role.
 */
export interface ClueCard {
	word?: string;
	/** The role's id, on a card with no word. */
	role?: string;
	category?: string;
}

/** A seat's card; none for the player who writes the word. */
export function cardOf(game: ClueGame, seat: number): ClueCard | undefined {
	const role = roleAt(game, seat);
	if (!role) return undefined;
	const { category, word, near } = game.round;
	return {
		...(role.card === 'none' ? { role: role.id } : { word: role.card === 'near' ? near : word }),
		...(category ? { category } : {})
	};
}

/** The seats dealt a card, in seat order: everyone but the player who writes the word. */
export const cardSeats = (game: ClueGame): number[] =>
	game.round.roles.flatMap((role, seat) => (role === null ? [] : [seat]));

/** One phone passed round: the next player to see their card, or none once all have. */
export const nextToSee = (game: ClueGame): number | undefined => cardSeats(game)[game.round.dealt];

/** One phone passed round: this player has seen their card; after the last, the clues begin. */
export function seen(game: ClueGame): ClueGame {
	const dealt = game.round.dealt + 1;
	return withRound(game, { dealt, ...(dealt >= cardSeats(game).length ? { phase: 'clues' } : {}) });
}

/** Each player's own device: all have looked at their card, so the clues begin. */
export const allSeen = (game: ClueGame): ClueGame =>
	withRound(game, { dealt: cardSeats(game).length, phase: 'clues' });

/** The seats still in, in clue order: from the first clue giver round the table. */
export function stillIn(game: ClueGame): number[] {
	const { round, players } = game;
	return players
		.map((_, i) => (round.first + i) % players.length)
		.filter((seat) => round.roles[seat] !== null && !round.out.includes(seat));
}

/** Whose clue is now, and which time round the table (from 1), while clues are given. */
export function clueTurn(game: ClueGame): { seat: number; round: number } | undefined {
	const { round } = game;
	if (round.phase !== 'clues') return undefined;
	const order = stillIn(game);
	return {
		seat: order[round.clues % order.length],
		round: Math.floor(round.clues / order.length) + 1
	};
}

/** Whether the clue now is the last before the vote. */
export const isLastClue = (game: ClueGame): boolean =>
	game.round.clues + 1 >= stillIn(game).length * game.rounds;

/** The clue now is given; after the last, the vote. */
export const clueGiven = (game: ClueGame): ClueGame =>
	withRound(game, {
		clues: game.round.clues + 1,
		...(isLastClue(game) ? { phase: 'vote' } : {})
	});

/** The clue now is a line on the drawing. */
export function lineDrawn(game: ClueGame, points: readonly number[]): ClueGame {
	const turn = clueTurn(game);
	if (!turn) throw new Error('No one is drawing');
	const strokes = [...game.round.strokes, { seat: turn.seat, points: tidyLine(points) }];
	return clueGiven(withRound(game, { strokes }));
}

/** How the round has ended once these seats are out, when votes go on until a side has won. */
function outcomeOf(game: ClueGame, out: readonly number[]): ClueOutcome | undefined {
	const left = game.round.roles.filter((_, seat) => !out.includes(seat));
	const rest = restOf(game.rules).id;
	const holders = left.filter((role) => role === rest).length;
	if (holders === left.length) return 'caught';
	return holders <= 1 ? 'escaped' : undefined;
}

/** The round after `outcome`, which ends it, or none, when it goes on to another vote. */
function settled(game: ClueGame, outcome: ClueOutcome | undefined): ClueGame {
	const next = withRound(game, outcome ? { outcome, phase: 'done' } : { phase: 'out' });
	const added = roundPoints(next);
	return { ...next, points: next.points.map((p, seat) => p + added[seat]) };
}

/**
 * The table's vote: the seat most voted for, or null when it tied. A role with a guess at the
 * word takes it next. With one vote, naming anyone else lets those without the word get away;
 * otherwise the seat is out, and the round ends if a side has won.
 */
export function voted(game: ClueGame, seat: number | null): ClueGame {
	const once = game.rules.vote.until === 'once';
	const role = seat === null ? undefined : roleAt(game, seat);
	const out = seat === null || once ? game.round.out : [...game.round.out, seat];
	const next = withRound(game, { voted: seat, out });
	if (role?.guess) return withRound(next, { phase: 'guess' });
	if (once) return settled(next, role && !role.rest ? 'caught' : 'escaped');
	return settled(next, seat === null ? undefined : outcomeOf(next, out));
}

/** The guess of the player voted for: right wins it for them. */
export function guessed(game: ClueGame, right: boolean): ClueGame {
	if (right) return settled(game, 'guessed');
	if (game.rules.vote.until === 'once') return settled(game, 'caught');
	return settled(game, outcomeOf(game, game.round.out));
}

/** After a vote that ended nothing: the next clues, among the players still in. */
export function nextClues(game: ClueGame): ClueGame {
	const { round } = game;
	const left = stillIn(game);
	const first = round.out.includes(round.first)
		? (left.find((seat) => !roleAt(game, seat)?.notFirst) ?? left[0])
		: round.first;
	return withRound(game, {
		first,
		clues: 0,
		turn: round.turn + 1,
		voted: undefined,
		phase: 'clues'
	});
}

/**
 * The seats that won the round. Whoever guesses the word wins it, alone when votes go on until a
 * side has won, else with the player who wrote the word, who sides with those without it.
 */
export function roundWinners(game: ClueGame): number[] {
	const { outcome, roles, voted: seat } = game.round;
	if (!outcome) return [];
	if (outcome === 'guessed' && game.rules.vote.until === 'won') return [seat!];
	const rest = restOf(game.rules).id;
	return roles.flatMap((role, i) => ((role === rest) === (outcome === 'caught') ? [i] : []));
}

/** What this round added to each seat, by the game's points (`vote.points`). */
export function roundPoints(game: ClueGame): number[] {
	const { points } = game.rules.vote;
	const { outcome } = game.round;
	const won = roundWinners(game);
	return game.players.map((_, seat) =>
		points && outcome && won.includes(seat) ? points[outcome] : 0
	);
}

/** Whoever has reached the points that win the game: its winners, all on the most points. */
export function gameWinners(game: ClueGame): number[] {
	const { goal } = game.rules.vote.points ?? {};
	const top = Math.max(...game.points);
	if (goal === undefined || top < goal) return [];
	return game.points.flatMap((p, seat) => (p === top ? [seat] : []));
}

/** The round is over, and nobody plays on towards a number of points. */
export const isOver = (game: ClueGame): boolean =>
	game.round.phase === 'done' && (!game.rules.vote.points?.goal || gameWinners(game).length > 0);

/** The next round: new words and roles, everyone back in, the writing passed to the left. */
export function nextRound(game: ClueGame, random: Random = Math.random): ClueGame {
	const { master } = game.round;
	const next = master === undefined ? undefined : (master + 1) % game.players.length;
	return newRound(game, next, random);
}

/** A saved game of `id`, or none when it is not one this build plays (another format). */
export function readClues(raw: unknown, id: string): ClueGame | undefined {
	if (typeof raw !== 'object' || raw === null) return undefined;
	const game = raw as Partial<ClueGame>;
	const reads =
		game.format === CLUE_FORMAT &&
		game.game === id &&
		!!game.rules &&
		Array.isArray(game.players) &&
		!!game.round;
	return reads ? (game as ClueGame) : undefined;
}
