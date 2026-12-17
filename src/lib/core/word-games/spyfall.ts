/**
 * Spyfall (Trevor, 2026-12-17, the third of the secret word family, under its real name): every
 * player but the Spy learns the same place and a role there; the Spy learns neither. On a clock,
 * players ask each other questions about the place, whoever answers asking next (never straight
 * back). Any player may stop the clock once a round to accuse someone: if most of the table
 * agrees, the accused shows their card and the round ends. The Spy may stop the clock to name
 * the place. When time runs out, each player in turn may accuse, until one accusation carries
 * or the turn comes round again. Rules and points as https://gamerules.com/rules/spyfall/ gives
 * them: a caught Spy scores 1 for each other player and 2 for the accuser; the Spy scores 2 for
 * getting away, 4 for naming the place or for an innocent player accused; a wrong guess at the
 * place scores no one. The places and roles are the app's own (spyfall-places.json).
 */
import placesData from './spyfall-places.json' with { type: 'json' };
import { pick, playersProblem, type Random } from './table.ts';

export interface SpyfallPlace {
	name: string;
	roles: readonly string[];
}

export const SPYFALL_PLACES: readonly SpyfallPlace[] = placesData;
export const SPYFALL_FORMAT = 1;
export const SPYFALL_MAX_PLAYERS = 12;
export const MINUTE_CHOICES = [6, 8, 10] as const;
const MINUTE = 60_000;

export type SpyfallPhase = 'deal' | 'ask' | 'accuse' | 'guess' | 'final' | 'done';
/**
 * How a round ended: the Spy `caught`, an innocent player `framed`, the Spy `named` the place
 * or `missed` it, or the Spy `escaped` once time ran out and no accusation carried.
 */
export type SpyfallOutcome = 'caught' | 'framed' | 'named' | 'missed' | 'escaped';

/** The round's clock: time left, and since when it has been running (none while stopped). */
export interface SpyfallClock {
	left: number;
	since?: number;
}

export interface SpyfallRound {
	place: string;
	/** Each seat's role at the place; none for the Spy. */
	roles: (string | null)[];
	spy: number;
	/** Pass one phone round: how many players have seen their card. */
	dealt: number;
	clock: SpyfallClock;
	/** Who asks the next question. */
	asking: number;
	/** Who asked the player asking now, whom they may not ask straight back. */
	askedBy?: number;
	/** Players who have stopped the clock to accuse this round; each may only once. */
	accusers: number[];
	/** After time runs out: whose turn it is to accuse, and where the turns began. */
	finalTurn?: number;
	finalFrom?: number;
	/** The accusation that ended the round, or the Spy's guess at the place. */
	accused?: number;
	accuser?: number;
	guess?: string;
	outcome?: SpyfallOutcome;
	phase: SpyfallPhase;
}

export interface SpyfallGame {
	format: typeof SPYFALL_FORMAT;
	players: string[];
	minutes: number;
	/** Places already played this game. */
	used: string[];
	points: number[];
	round: SpyfallRound;
}

export interface SpyfallSetup {
	players: readonly string[];
	minutes: number;
}

/** What keeps the setup from starting, or none. */
export function setupProblem(setup: SpyfallSetup): 'players' | 'names' | undefined {
	if (setup.players.length > SPYFALL_MAX_PLAYERS) return 'players';
	return playersProblem(setup.players);
}

function newRound(game: Omit<SpyfallGame, 'round'>, random: Random): SpyfallGame {
	const fresh = SPYFALL_PLACES.filter((p) => !game.used.includes(p.name));
	const pool = fresh.length ? fresh : SPYFALL_PLACES;
	const place = pool[pick(pool.length, random)];
	const count = game.players.length;
	const spy = pick(count, random);
	// Each role once, then round again for a table bigger than the place's roles.
	let roles: string[] = [];
	const role = () => {
		if (!roles.length) roles = [...place.roles];
		return roles.splice(pick(roles.length, random), 1)[0];
	};
	const dealer = pick(count, random);
	return {
		...game,
		used: fresh.length ? [...game.used, place.name] : [place.name],
		round: {
			place: place.name,
			roles: game.players.map((_, seat) => (seat === spy ? null : role())),
			spy,
			dealt: 0,
			clock: { left: game.minutes * MINUTE },
			asking: dealer,
			accusers: [],
			phase: 'deal'
		}
	};
}

/** A new game from its setup, in its first round's deal. Throws on a setup with a problem. */
export function startSpyfall(setup: SpyfallSetup, random: Random = Math.random): SpyfallGame {
	const problem = setupProblem(setup);
	if (problem) throw new Error(`Spyfall setup: ${problem}`);
	const players = setup.players.map((n) => n.trim());
	return newRound(
		{
			format: SPYFALL_FORMAT,
			players,
			minutes: setup.minutes,
			used: [],
			points: players.map(() => 0)
		},
		random
	);
}

const withRound = (game: SpyfallGame, round: Partial<SpyfallRound>): SpyfallGame => ({
	...game,
	round: { ...game.round, ...round }
});

/** What one player's card says: the place and their role, or that they are the Spy. */
export function cardOf(
	game: SpyfallGame,
	seat: number
): { spy: true } | { spy: false; place: string; role: string } {
	const role = game.round.roles[seat];
	return role === null ? { spy: true } : { spy: false, place: game.round.place, role };
}

/** Pass one phone round: the next player to see their card, or none once all have. */
export function nextToSee(game: SpyfallGame): number | undefined {
	return game.round.dealt < game.players.length ? game.round.dealt : undefined;
}

/** This player has seen their card; after the last, the questions begin, the clock stopped. */
export function seen(game: SpyfallGame): SpyfallGame {
	const dealt = game.round.dealt + 1;
	return withRound(game, { dealt, ...(dealt >= game.players.length ? { phase: 'ask' } : {}) });
}

/** Time left on the clock at `now`, never below nothing. */
export function clockLeft(clock: SpyfallClock, now: number): number {
	return Math.max(0, clock.left - (clock.since === undefined ? 0 : now - clock.since));
}

const stopped = (clock: SpyfallClock, now: number): SpyfallClock => ({
	left: clockLeft(clock, now)
});

/** Start or carry on the clock. */
export function startClock(game: SpyfallGame, now: number): SpyfallGame {
	const { clock } = game.round;
	return clock.since === undefined ? withRound(game, { clock: { ...clock, since: now } }) : game;
}

/** Stop the clock, as a pause. */
export function stopClock(game: SpyfallGame, now: number): SpyfallGame {
	return withRound(game, { clock: stopped(game.round.clock, now) });
}

/** Who the player asking now may ask: anyone else, but not straight back. */
export function canAsk(game: SpyfallGame): number[] {
	const { asking, askedBy } = game.round;
	return game.players.flatMap((_, seat) => (seat === asking || seat === askedBy ? [] : [seat]));
}

/** `seat` answered the question; they ask the next one. */
export function answered(game: SpyfallGame, seat: number): SpyfallGame {
	return withRound(game, { askedBy: game.round.asking, asking: seat });
}

/** Who may still stop the clock to accuse this round. */
export function canAccuse(game: SpyfallGame): number[] {
	return game.players.flatMap((_, seat) => (game.round.accusers.includes(seat) ? [] : [seat]));
}

/** A player stops the clock to accuse; the table votes next. */
export function accuse(game: SpyfallGame, now: number): SpyfallGame {
	return withRound(game, { clock: stopped(game.round.clock, now), phase: 'accuse' });
}

/** The Spy stops the clock to name the place. */
export function spyGuesses(game: SpyfallGame, now: number): SpyfallGame {
	return withRound(game, { clock: stopped(game.round.clock, now), phase: 'guess' });
}

/** Back to the questions without an accusation or guess, the clock still stopped. */
export function backToQuestions(game: SpyfallGame): SpyfallGame {
	return withRound(game, { phase: 'ask' });
}

/** An accusation that carried: the accused shows their card and the round ends. */
function carried(game: SpyfallGame, accuser: number, accused: number): SpyfallGame {
	const outcome: SpyfallOutcome = accused === game.round.spy ? 'caught' : 'framed';
	return score(withRound(game, { accuser, accused, outcome, phase: 'done' }));
}

/**
 * The table's vote on an accusation before time is up: carried by most of the table, it ends
 * the round; otherwise the accuser has used theirs and the questions go on.
 */
export function accusationVote(
	game: SpyfallGame,
	accuser: number,
	accused: number,
	yes: boolean
): SpyfallGame {
	if (yes) return carried(game, accuser, accused);
	return withRound(game, { accusers: [...game.round.accusers, accuser], phase: 'ask' });
}

/** The Spy names the place: right scores 4, wrong scores no one. */
export function guessPlace(game: SpyfallGame, place: string): SpyfallGame {
	const outcome: SpyfallOutcome = place === game.round.place ? 'named' : 'missed';
	return score(withRound(game, { guess: place, outcome, phase: 'done' }));
}

/** Time is up: each player in turn may accuse, from the player whose question it was. */
export function timeUp(game: SpyfallGame): SpyfallGame {
	const { asking } = game.round;
	return withRound(game, {
		clock: { left: 0 },
		finalTurn: asking,
		finalFrom: asking,
		phase: 'final'
	});
}

/**
 * After time is up, the player whose turn it is accuses `accused` (or no one), and the table
 * votes: carried, it ends the round; otherwise the turn passes on, and once it comes round to
 * where it began, the Spy has got away.
 */
export function finalAccusation(
	game: SpyfallGame,
	accused: number | null,
	yes: boolean
): SpyfallGame {
	const { finalTurn = 0, finalFrom = 0 } = game.round;
	if (accused !== null && yes) return carried(game, finalTurn, accused);
	const next = (finalTurn + 1) % game.players.length;
	if (next === finalFrom) return score(withRound(game, { outcome: 'escaped', phase: 'done' }));
	return withRound(game, { finalTurn: next });
}

/** The round's points (https://gamerules.com/rules/spyfall/). */
export function roundPoints(game: SpyfallGame): number[] {
	const { spy, outcome, accuser } = game.round;
	return game.players.map((_, seat) => {
		if (outcome === 'caught') return seat === spy ? 0 : seat === accuser ? 2 : 1;
		if (outcome === 'framed' || outcome === 'named') return seat === spy ? 4 : 0;
		if (outcome === 'escaped') return seat === spy ? 2 : 0;
		return 0;
	});
}

function score(game: SpyfallGame): SpyfallGame {
	const add = roundPoints(game);
	return { ...game, points: game.points.map((p, i) => p + add[i]) };
}

/** The next round: a new place and Spy, the points kept. */
export function nextRound(game: SpyfallGame, random: Random = Math.random): SpyfallGame {
	return newRound(game, random);
}

/** A saved game, or none when it is not one this build plays (another format). */
export function readSpyfall(raw: unknown): SpyfallGame | undefined {
	if (typeof raw !== 'object' || raw === null) return undefined;
	const game = raw as Partial<SpyfallGame>;
	if (game.format !== SPYFALL_FORMAT || !Array.isArray(game.players) || !game.round)
		return undefined;
	return game as SpyfallGame;
}
