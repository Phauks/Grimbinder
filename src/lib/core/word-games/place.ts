/**
 * The rounds of a secret word game of places, played by its file (`place-rules.ts`): every player
 * but one learns the same place, and a role there where the file gives any. On a clock, players
 * ask each other questions about it, whoever answers asking next. A player may stop the clock to
 * accuse someone: if most of the table agrees, the round ends. The one who doesn't know the place
 * may stop the clock to name it. When time runs out, each player in turn may accuse, where the
 * file says so, until one accusation carries or the turn comes round again.
 *
 * One game is a run of rounds, each at a new place, the points kept.
 */
import {
	insideRole,
	isPlaceGame,
	outsideRole,
	PLACE_GAMES,
	placeRules,
	type PlaceRole,
	type PlaceRules
} from './place-rules.ts';
import {
	pick,
	playersProblem,
	runningClock,
	stoppedClock,
	type Random,
	type RoundClock
} from './table.ts';

/** 3: played from its game's file (Trevor, 2026-12-22, every game in one format). */
export const PLACE_FORMAT = 3;

export type PlacePhase = 'deal' | 'ask' | 'accuse' | 'guess' | 'final' | 'done';
/**
 * How a round ended: the one who doesn't know the place was `caught`, another player `framed`,
 * they `named` the place or `missed` it, or `escaped` once time ran out.
 */
export type PlaceOutcome = 'caught' | 'framed' | 'named' | 'missed' | 'escaped';

export interface PlaceRound {
	place: string;
	/** Each seat's role at the place; none for the one who doesn't know it, or with none there. */
	roles: (string | null)[];
	/** The seat that doesn't know the place. */
	odd: number;
	/** Pass one phone round: how many players have seen their card. */
	dealt: number;
	clock: RoundClock;
	/** Who asks the next question. */
	asking: number;
	/** Who asked the player asking now, whom they may not ask straight back. */
	askedBy?: number;
	/** Each accusation that stopped the clock this round, by who made it. */
	accusers: number[];
	/** After time runs out: whose turn it is to accuse, and where the turns began. */
	finalTurn?: number;
	finalFrom?: number;
	/** The accusation that ended the round, or the guess at the place. */
	accused?: number;
	accuser?: number;
	guess?: string;
	outcome?: PlaceOutcome;
	phase: PlacePhase;
}

export interface PlaceGame {
	format: typeof PLACE_FORMAT;
	/** The game, by its file's id. */
	game: string;
	/** The file it is played from, when the app doesn't bring the game: it keeps the one it began with. */
	rules?: PlaceRules;
	players: string[];
	/** The clock, in seconds: any length the host likes (Trevor, 2026-12-18). */
	seconds: number;
	/** Places already played this game. */
	used: string[];
	points: number[];
	round: PlaceRound;
}

export interface PlaceSetup {
	players: readonly string[];
	/** The clock, in seconds: any length the host likes (Trevor, 2026-12-18). */
	seconds: number;
}

export const placeRulesOf = (game: Pick<PlaceGame, 'game' | 'rules'>): PlaceRules =>
	game.rules ?? placeRules(game.game);

export type PlaceProblem = 'players' | 'names' | 'clock';

/** What keeps the setup from starting, or none. */
export function placeProblem(rules: PlaceRules, setup: PlaceSetup): PlaceProblem | undefined {
	return (
		playersProblem(setup.players, rules.setup.min, rules.setup.max) ??
		(setup.seconds > 0 ? undefined : 'clock')
	);
}

function newRound(game: Omit<PlaceGame, 'round'>, random: Random): PlaceGame {
	const { places } = placeRulesOf(game);
	const fresh = places.filter((p) => !game.used.includes(p.name));
	const pool = fresh.length ? fresh : places;
	const place = pool[pick(pool.length, random)];
	const count = game.players.length;
	const odd = pick(count, random);
	// Each role once, then round again for a table bigger than the place's roles.
	let roles: string[] = [];
	const role = (): string | null => {
		if (!roles.length) roles = [...(place.roles ?? [])];
		return roles.splice(pick(roles.length, random), 1)[0] ?? null;
	};
	const dealer = pick(count, random);
	return {
		...game,
		used: fresh.length ? [...game.used, place.name] : [place.name],
		round: {
			place: place.name,
			roles: game.players.map((_, seat) => (seat === odd ? null : role())),
			odd,
			dealt: 0,
			clock: { left: game.seconds * 1000 },
			asking: dealer,
			accusers: [],
			phase: 'deal'
		}
	};
}

/** A new game from its setup, in its first round's deal. Throws on a setup with a problem. */
export function startPlaces(
	rules: PlaceRules,
	setup: PlaceSetup,
	random: Random = Math.random
): PlaceGame {
	const problem = placeProblem(rules, setup);
	if (problem) throw new Error(`${rules.id} setup: ${problem}`);
	const players = setup.players.map((n) => n.trim());
	return newRound(
		{
			format: PLACE_FORMAT,
			game: rules.id,
			// Its file is kept with it only when the app doesn't bring the game.
			...(PLACE_GAMES.includes(rules) ? {} : { rules }),
			players,
			seconds: setup.seconds,
			used: [],
			points: players.map(() => 0)
		},
		random
	);
}

const withRound = (game: PlaceGame, round: Partial<PlaceRound>): PlaceGame => ({
	...game,
	round: { ...game.round, ...round }
});

/** What one player's card says: the place and any role there, or that they don't know it. */
export type PlaceCard = { odd: true } | { odd: false; place: string; role?: string };

export function placeCard({ round }: PlaceGame, seat: number): PlaceCard {
	if (seat === round.odd) return { odd: true };
	const role = round.roles[seat];
	return { odd: false, place: round.place, ...(role ? { role } : {}) };
}

/** The role in the game a seat was dealt. */
export const placeRoleAt = (game: PlaceGame, seat: number): PlaceRole =>
	(seat === game.round.odd ? outsideRole : insideRole)(placeRulesOf(game));

/** Pass one phone round: the next player to see their card, or none once all have. */
export function nextToSee(game: PlaceGame): number | undefined {
	return game.round.dealt < game.players.length ? game.round.dealt : undefined;
}

/** This player has seen their card; after the last, the questions begin, the clock stopped. */
export function seen(game: PlaceGame): PlaceGame {
	const dealt = game.round.dealt + 1;
	return withRound(game, { dealt, ...(dealt >= game.players.length ? { phase: 'ask' } : {}) });
}

/** Everyone has looked at once, each on their own device: the questions begin. */
export const allSeen = (game: PlaceGame): PlaceGame =>
	withRound(game, { dealt: game.players.length, phase: 'ask' });

/** Start or carry on the clock. */
export function startClock(game: PlaceGame, now: number): PlaceGame {
	return withRound(game, { clock: runningClock(game.round.clock, now) });
}

/** Stop the clock, as a pause. */
export function stopClock(game: PlaceGame, now: number): PlaceGame {
	return withRound(game, { clock: stoppedClock(game.round.clock, now) });
}

/** Who the player asking now may ask: anyone else, but not straight back unless the file says so. */
export function canAsk(game: PlaceGame): number[] {
	const { asking, askedBy } = game.round;
	const { straightBack } = placeRulesOf(game).questions;
	return game.players.flatMap((_, seat) =>
		seat === asking || (seat === askedBy && !straightBack) ? [] : [seat]
	);
}

/** `seat` answered the question; they ask the next one. */
export function answered(game: PlaceGame, seat: number): PlaceGame {
	return withRound(game, { askedBy: game.round.asking, asking: seat });
}

/** Who may still stop the clock to accuse this round. */
export function canAccuse(game: PlaceGame): number[] {
	const { each } = placeRulesOf(game).accusations;
	const made = (seat: number) => game.round.accusers.filter((by) => by === seat).length;
	return game.players.flatMap((_, seat) => (made(seat) < each ? [seat] : []));
}

/** A player stops the clock to accuse; the table votes next. */
export function accuse(game: PlaceGame, now: number): PlaceGame {
	return withRound(game, { clock: stoppedClock(game.round.clock, now), phase: 'accuse' });
}

/** The one who doesn't know the place stops the clock to name it. */
export function stopToName(game: PlaceGame, now: number): PlaceGame {
	return withRound(game, { clock: stoppedClock(game.round.clock, now), phase: 'guess' });
}

/** Back to the questions without an accusation or guess, the clock still stopped. */
export function backToQuestions(game: PlaceGame): PlaceGame {
	return withRound(game, { phase: 'ask' });
}

/** An accusation that carried: the round ends. */
function carried(game: PlaceGame, accuser: number, accused: number): PlaceGame {
	const outcome: PlaceOutcome = accused === game.round.odd ? 'caught' : 'framed';
	return score(withRound(game, { accuser, accused, outcome, phase: 'done' }));
}

/**
 * The table's vote on an accusation before time is up: carried by most of the table, it ends
 * the round; otherwise it is one of the accuser's, and the questions go on.
 */
export function accusationVote(
	game: PlaceGame,
	accuser: number,
	accused: number,
	yes: boolean
): PlaceGame {
	if (yes) return carried(game, accuser, accused);
	return withRound(game, { accusers: [...game.round.accusers, accuser], phase: 'ask' });
}

/** The one who doesn't know the place names it. */
export function guessPlace(game: PlaceGame, place: string): PlaceGame {
	const outcome: PlaceOutcome = place === game.round.place ? 'named' : 'missed';
	return score(withRound(game, { guess: place, outcome, phase: 'done' }));
}

/** No one was accused in time: the one who doesn't know the place got away. */
const escaped = (game: PlaceGame): PlaceGame =>
	score(withRound(game, { outcome: 'escaped', phase: 'done' }));

/**
 * Time is up: where the file says so, each player in turn may accuse, from the player whose
 * question it was; otherwise the round is over.
 */
export function timeUp(game: PlaceGame): PlaceGame {
	const { asking } = game.round;
	const stopped = withRound(game, { clock: { left: 0 } });
	if (!placeRulesOf(game).accusations.last) return escaped(stopped);
	return withRound(stopped, { finalTurn: asking, finalFrom: asking, phase: 'final' });
}

/**
 * After time is up, the player whose turn it is accuses `accused` (or no one), and the table
 * votes: carried, it ends the round; otherwise the turn passes on, and once it comes round to
 * where it began, the round is over.
 */
export function finalAccusation(game: PlaceGame, accused: number | null, yes: boolean): PlaceGame {
	const { finalTurn = 0, finalFrom = 0 } = game.round;
	if (accused !== null && yes) return carried(game, finalTurn, accused);
	const next = (finalTurn + 1) % game.players.length;
	if (next === finalFrom) return escaped(game);
	return withRound(game, { finalTurn: next });
}

/** The points each seat's round was worth, as the file gives them. */
export function placePoints(game: PlaceGame): number[] {
	const { odd, outcome, accuser } = game.round;
	const { points } = placeRulesOf(game);
	return game.players.map((_, seat) => {
		if (!outcome || outcome === 'missed') return 0;
		if (outcome !== 'caught') return seat === odd ? points[outcome] : 0;
		if (seat === odd) return 0;
		return seat === accuser ? points.accuser : points.caught;
	});
}

/** The side that won the round, once it is over. */
export function placeWinner(game: PlaceGame): string | undefined {
	const { outcome } = game.round;
	if (!outcome) return undefined;
	const found = outcome === 'caught' || outcome === 'missed';
	return (found ? insideRole : outsideRole)(placeRulesOf(game)).alignment;
}

function score(game: PlaceGame): PlaceGame {
	const add = placePoints(game);
	return { ...game, points: game.points.map((p, i) => p + add[i]) };
}

/** The next round: a new place, dealt afresh, the points kept. */
export function nextPlace(game: PlaceGame, random: Random = Math.random): PlaceGame {
	return newRound(game, random);
}

/** A saved game of `id`, or none when it is not one this build plays (another format). */
export function readPlaceGame(raw: unknown, id: string): PlaceGame | undefined {
	if (typeof raw !== 'object' || raw === null) return undefined;
	const game = raw as Partial<PlaceGame>;
	const reads =
		game.format === PLACE_FORMAT &&
		game.game === id &&
		(isPlaceGame(id) || !!game.rules) &&
		Array.isArray(game.players) &&
		!!game.round;
	return reads ? (game as PlaceGame) : undefined;
}
