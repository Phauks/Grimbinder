/**
 * The rounds of a secret word game of questions, played by its file (`ask-rules.ts`): cards are
 * dealt, then the table asks the one player known to have the word until someone says it, or time
 * or the answers run out. Then someone is looked for among those who knew it in secret: whoever
 * found the word may be voted on first (Insider), and a role that shows itself (Werewords' hunt
 * for the Seer) or the whole table names them. Everyone tied for the most votes is named, and
 * naming the one looked for wins it.
 *
 * One game is a run of rounds, each with a new word and roles, the answering passed round the
 * table. The words come from the app's own lists or the host's.
 */
import {
	cleanWords,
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
import {
	ASK_GAMES,
	askRest,
	askRole,
	askRules,
	dealtOf,
	isAskGame,
	type AskRole,
	type AskRules,
	type AskSearch
} from './ask-rules.ts';

export type Answer = 'yes' | 'no' | 'maybe' | 'soClose';

/** `finder`: the vote on whoever found the word. `name`: naming the one looked for. */
export type AskPhase = 'deal' | 'ask' | 'finder' | 'name' | 'done';

/** How a round ended: no one won, or the one looked for was `named`, or got away (`missed`). */
export type AskOutcome = 'lost' | 'named' | 'missed';

export interface AnswersLeft {
	yesNo: number;
	maybe: number;
	soClose: number;
}

export interface AskRound {
	category?: string;
	word: string;
	/** The seat that answers. */
	answerer: number;
	/** Each seat's role; none for the one who answers, where they have none. */
	roles: (string | null)[];
	/** One phone passed round: how many players have seen their card. */
	dealt: number;
	clock: RoundClock;
	/** What is left of each answer, where they are counted. */
	answers?: AnswersLeft;
	/** Why the word was not found; none while it is asked for and once it is found. */
	ranOut?: 'time' | 'answers';
	/** Who found the word, where that counts. */
	finder?: number;
	/** The clock of the role that talks over whom to name. */
	talk?: RoundClock;
	/** The seat named. */
	named?: number;
	outcome?: AskOutcome;
	phase: AskPhase;
}

export interface AskGame {
	/** Game format, for what is saved; another format reads as no game. */
	format: typeof ASK_FORMAT;
	/** The game, by its file's id. */
	game: string;
	/** The file it is played from, when the app doesn't bring the game: it keeps the one it began with. */
	rules?: AskRules;
	players: string[];
	list: string;
	ownWords: string[];
	/** The clock, in seconds: any length the host likes (Trevor, 2026-12-18). */
	seconds: number;
	/** Words already played this game, so a list repeats only once it runs out. */
	used: string[];
	round: AskRound;
}

export interface AskSetup {
	players: readonly string[];
	list: string;
	ownWords?: readonly string[];
	seconds: number;
}

/** 3: played from its game's file (Trevor, 2026-12-22, every game in one format). */
export const ASK_FORMAT = 3;

export const askRulesOf = (game: Pick<AskGame, 'game' | 'rules'>): AskRules =>
	game.rules ?? askRules(game.game);

export type AskProblem = 'players' | 'names' | 'words' | 'list' | 'clock';

/** What keeps the setup from starting, or none. */
export function askProblem(rules: AskRules, setup: AskSetup): AskProblem | undefined {
	const players = playersProblem(setup.players, rules.setup.min, rules.setup.max);
	if (players) return players;
	const words = sourceWords(setup.list, setup.ownWords);
	if (!words) return 'list';
	if (!words.length) return 'words';
	return setup.seconds > 0 ? undefined : 'clock';
}

/** Each seat's role, at random, the one who answers kept out of those they may not have. */
function dealRoles(
	rules: AskRules,
	seats: number,
	answerer: number,
	random: Random
): (string | null)[] {
	const { hasRole } = rules.questions.answerer;
	const rest = askRest(rules).id;
	const roles = Array.from({ length: seats }, (_, seat) =>
		seat === answerer && !hasRole ? null : rest
	);
	const left = roles.flatMap((role, seat) => (role === null ? [] : [seat]));
	// Those the one who answers may not have go first, while there are others to have them.
	const dealt = dealtOf(rules, seats).map(([id, count]) => ({ role: askRole(rules, id), count }));
	for (const { role, count } of [
		...dealt.filter((d) => d.role.neverAnswers),
		...dealt.filter((d) => !d.role.neverAnswers)
	]) {
		for (let i = 0; i < count; i++) {
			const open = role.neverAnswers ? left.filter((seat) => seat !== answerer) : left;
			const seat = open[pick(open.length, random)];
			left.splice(left.indexOf(seat), 1);
			roles[seat] = role.id;
		}
	}
	return roles;
}

function newRound(table: Omit<AskGame, 'round'>, answerer: number, random: Random): AskGame {
	const rules = askRulesOf(table);
	const drawn = drawWords(sourceWords(table.list, table.ownWords) ?? [], table.used, 1, random);
	const category = sourceName(table.list);
	const { answers } = rules.questions;
	return {
		...table,
		used: drawn.used,
		round: {
			...(category ? { category } : {}),
			word: drawn.words[0],
			answerer,
			roles: dealRoles(rules, table.players.length, answerer, random),
			dealt: 0,
			clock: { left: table.seconds * 1000 },
			...(answers ? { answers: { ...answers } } : {}),
			phase: 'deal'
		}
	};
}

/** A new game from its setup, in its first round's deal. Throws on a setup with a problem. */
export function startAsk(rules: AskRules, setup: AskSetup, random: Random = Math.random): AskGame {
	const problem = askProblem(rules, setup);
	if (problem) throw new Error(`${rules.id} setup: ${problem}`);
	const players = setup.players.map((n) => n.trim());
	return newRound(
		{
			format: ASK_FORMAT,
			game: rules.id,
			// Its file is kept with it only when the app doesn't bring the game.
			...(ASK_GAMES.includes(rules) ? {} : { rules }),
			players,
			list: setup.list,
			ownWords: setup.list === OWN_WORDS ? cleanWords(setup.ownWords ?? []) : [],
			seconds: setup.seconds,
			used: []
		},
		pick(players.length, random),
		random
	);
}

const withRound = (game: AskGame, round: Partial<AskRound>): AskGame => ({
	...game,
	round: { ...game.round, ...round }
});

/** The role a seat was dealt; none for the one who answers, where they have none. */
export function askRoleAt(game: AskGame, seat: number): AskRole | undefined {
	const id = game.round.roles[seat];
	return id ? askRole(askRulesOf(game), id) : undefined;
}

/** The side a seat is on: its role's, or the rest's for one who answers without a role. */
export const sideAt = (game: AskGame, seat: number): string =>
	(askRoleAt(game, seat) ?? askRest(askRulesOf(game))).alignment;

/** The seats that hold a role. */
export const seatsWith = ({ round }: AskGame, role: string): number[] =>
	round.roles.flatMap((r, seat) => (r === role ? [seat] : []));

/** What a player's card says. */
export interface AskCard {
	/** Their role; none for the one who answers, where they have none. */
	role?: string;
	/** They answer the questions. */
	answers?: true;
	word?: string;
	/** The others on their side, where they know each other. */
	with?: number[];
}

export function askCard(game: AskGame, seat: number): AskCard {
	const { answerer, roles, word } = game.round;
	const role = askRoleAt(game, seat);
	const answers = seat === answerer;
	const side = askRulesOf(game).alignments.find((a) => a.id === role?.alignment);
	const others = roles.flatMap((r, other) =>
		side?.informed && r && other !== seat && askRoleAt(game, other)?.alignment === side.id
			? [other]
			: []
	);
	return {
		...(role ? { role: role.id } : {}),
		...(answers ? { answers } : {}),
		...(answers || role?.card === 'word' ? { word } : {}),
		...(others.length ? { with: others } : {})
	};
}

/** One phone passed round: the next player to see their card, or none once all have. */
export const nextToLook = ({ round, players }: AskGame): number | undefined =>
	round.dealt < players.length ? round.dealt : undefined;

/** One phone passed round: this player has looked; after the last, the questions, clock stopped. */
export function looked(game: AskGame): AskGame {
	const dealt = game.round.dealt + 1;
	return withRound(game, { dealt, ...(dealt >= game.players.length ? { phase: 'ask' } : {}) });
}

/** Everyone has looked at once, each on their own device: the questions begin. */
export const allLooked = (game: AskGame): AskGame =>
	withRound(game, { dealt: game.players.length, phase: 'ask' });

/** Runs or stops the clock on the questions. */
export const runClock = (game: AskGame, run: boolean, now: number): AskGame =>
	withRound(game, { clock: (run ? runningClock : stoppedClock)(game.round.clock, now) });

const STOCK_OF: Record<Answer, keyof AnswersLeft> = {
	yes: 'yesNo',
	no: 'yesNo',
	maybe: 'maybe',
	soClose: 'soClose'
};

/** Whether this answer is counted and there is one left to give. */
export const canAnswer = ({ round }: AskGame, answer: Answer): boolean =>
	(round.answers?.[STOCK_OF[answer]] ?? 0) > 0;

/** One answer given. The last Yes or No ends the questions: the word can no longer be found. */
export function answered(game: AskGame, answer: Answer, now: number): AskGame {
	const { answers } = game.round;
	if (!answers || !canAnswer(game, answer)) return game;
	const stock = STOCK_OF[answer];
	const next = withRound(game, { answers: { ...answers, [stock]: answers[stock] - 1 } });
	return next.round.answers!.yesNo > 0 ? next : missedWord(next, 'answers', now);
}

/** Whether it counts who found the word: they are voted on first. */
export const finderCounts = (game: AskGame): boolean => !!askRulesOf(game).ending.found.finder;

/** Who may find the word: anyone but the one who answers. */
export const canFind = ({ round, players }: AskGame): number[] =>
	players.flatMap((_, seat) => (seat === round.answerer ? [] : [seat]));

/** The search the round is in once the questions are over; none before, and where there is none. */
export function searchOf(game: AskGame): AskSearch | undefined {
	const { phase, ranOut } = game.round;
	if (phase === 'deal' || phase === 'ask') return undefined;
	const { found, missed } = askRulesOf(game).ending;
	return ranOut ? missed : found;
}

/** On to naming the one looked for, the talk of the role that names them on its clock. */
function naming(game: AskGame, { seconds }: AskSearch, now: number): AskGame {
	return withRound(game, {
		phase: 'name',
		...(seconds ? { talk: { left: seconds * 1000, since: now } } : {})
	});
}

/** The word is found, by `finder` where that counts: the clock stops. */
export function foundWord(game: AskGame, now: number, finder?: number): AskGame {
	const { found } = askRulesOf(game).ending;
	const next = withRound(game, { clock: stoppedClock(game.round.clock, now) });
	if (!found.finder) return naming(next, found, now);
	if (finder === undefined) throw new Error('someone found the word');
	return withRound(next, { finder, phase: 'finder' });
}

/** The word was not found: whoever is looked for then is named, or everyone loses. */
function missedWord(game: AskGame, ranOut: 'time' | 'answers', now: number): AskGame {
	const { missed } = askRulesOf(game).ending;
	const clock = ranOut === 'time' ? { left: 0 } : stoppedClock(game.round.clock, now);
	const next = withRound(game, { clock, ranOut });
	return missed ? naming(next, missed, now) : withRound(next, { outcome: 'lost', phase: 'done' });
}

/** Time ran out before the word was found. */
export const askTimeUp = (game: AskGame, now: number): AskGame => missedWord(game, 'time', now);

/** Whether this seat is the one looked for. */
const isSought = (game: AskGame, seat: number | undefined): boolean =>
	seat !== undefined && game.round.roles[seat] === searchOf(game)?.seek;

/**
 * The vote on whoever found the word: most say it was them, and that names them; most say not,
 * and the one looked for gets away if it was, or is named next.
 */
export function finderJudged(game: AskGame, most: boolean): AskGame {
	const { finder } = game.round;
	if (most) return nameSeat(game, finder);
	if (isSought(game, finder)) return withRound(game, { outcome: 'missed', phase: 'done' });
	return withRound(game, { phase: 'name' });
}

/** The seat named, or none when no one was: the one looked for, or not. */
export function nameSeat(game: AskGame, seat: number | undefined): AskGame {
	return withRound(game, {
		...(seat === undefined ? {} : { named: seat }),
		outcome: isSought(game, seat) ? 'named' : 'missed',
		phase: 'done'
	});
}

/** Everyone tied for the most votes is named, so any one of them being the one is enough. */
export const nameSeats = (game: AskGame, seats: readonly number[]): AskGame =>
	nameSeat(game, seats.find((seat) => isSought(game, seat)) ?? seats[0]);

/** Who names the one looked for: the role that shows itself, or everyone. */
export function namers(game: AskGame): number[] {
	const search = game.round.phase === 'name' ? searchOf(game) : undefined;
	if (!search) return [];
	return search.by === undefined ? game.players.map((_, seat) => seat) : seatsWith(game, search.by);
}

/**
 * Whom they may name: never whoever found the word, already cleared, nor the one who answers
 * where that can't be the one looked for, nor anyone of the role that has shown itself.
 */
export function canName(game: AskGame): number[] {
	const search = game.round.phase === 'name' ? searchOf(game) : undefined;
	if (!search) return [];
	const { answerer, finder, roles } = game.round;
	const rules = askRulesOf(game);
	const cleared = !rules.questions.answerer.hasRole || !!askRole(rules, search.seek).neverAnswers;
	return game.players.flatMap((_, seat) => {
		const known =
			seat === finder ||
			(cleared && seat === answerer) ||
			(search.by !== undefined && roles[seat] === search.by);
		return known ? [] : [seat];
	});
}

/** The side that won the round; none when everyone lost, or it isn't over. */
export function askWinner(game: AskGame): string | undefined {
	const { outcome } = game.round;
	const search = searchOf(game);
	if (!search || !outcome || outcome === 'lost') return undefined;
	const rules = askRulesOf(game);
	const namedBy = search.by === undefined ? askRest(rules) : askRole(rules, search.by);
	return (outcome === 'named' ? namedBy : askRole(rules, search.seek)).alignment;
}

/** The next round: a new word and roles, the next player round the table the one who answers. */
export const nextAsk = (game: AskGame, random: Random = Math.random): AskGame =>
	newRound(game, (game.round.answerer + 1) % game.players.length, random);

/** A saved game of `id`, or none when it is not one this build plays (another format). */
export function readAskGame(raw: unknown, id: string): AskGame | undefined {
	if (typeof raw !== 'object' || raw === null) return undefined;
	const game = raw as Partial<AskGame>;
	const reads =
		game.format === ASK_FORMAT &&
		game.game === id &&
		(isAskGame(id) || !!game.rules) &&
		Array.isArray(game.players) &&
		!!game.round;
	return reads ? (game as AskGame) : undefined;
}
