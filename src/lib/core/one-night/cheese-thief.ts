/**
 * Cheese Thief (Trevor, 2026-12-18, beside One Night): one Cheese Thief and the rest
 * Sleepyheads. Each player's die is the hour they wake; the Thief takes the cheese at theirs,
 * whoever else is awake. A Sleepyhead awake alone may peek at another player's die; awake with
 * others, they see who is up, the Thief too if the Thief is. From 5 players the Thief gains
 * Followers. Then everyone points at once: the Sleepyheads win if the Thief has the most votes.
 * Rules as https://rulespal.com/cheese-thief/rulebook gives them.
 *
 * As in One Night, the night is two rounds whatever the players play on: in the first each
 * player sees their card and dice and makes their choice (the hour a 4-player Sleepyhead wakes,
 * a lone Sleepyhead's peek, the Thief's Followers); in the second each sees what they saw.
 */
import { pick, playersProblem, type Random, type RoundClock } from '../word-games/table.ts';
import { dayClock } from './day-clock.ts';

export const CHEESE_FORMAT = 1;
export const CHEESE_MIN_PLAYERS = 4;
export const CHEESE_MAX_PLAYERS = 8;
/** The Fall Mouse variant needs this many players at least. */
export const FALL_MOUSE_MIN_PLAYERS = 6;
export const HOURS = [1, 2, 3, 4, 5, 6] as const;

export const CHEESE_ROLES = ['thief', 'sleepyhead', 'fallmouse'] as const;
export type CheeseRole = (typeof CHEESE_ROLES)[number];
export type CheesePhase = 'night' | 'learn' | 'day' | 'done';

/**
 * A player's night choices: the hour a Sleepyhead with two dice wakes at, the seat a lone
 * Sleepyhead peeks at, and the Thief's Followers.
 */
export interface CheeseChoice {
	hour?: number;
	peek?: number;
	followers?: number[];
}

export interface CheeseGame {
	/** The day clock, when the host set one. */
	clock?: RoundClock;
	format: typeof CHEESE_FORMAT;
	players: string[];
	roles: CheeseRole[];
	/** Each player's dice: two each at 4 players, else one. */
	dice: number[][];
	choices: CheeseChoice[];
	phase: CheesePhase;
	/** Who has finished this round of the night. */
	done: boolean[];
	/** Everyone tied for the most votes, once the table has voted. */
	most?: number[];
	/** On each player's own device, whom each seat votes for; none until they vote. */
	votes?: (number | null)[];
}

export interface CheeseSetup {
	players: readonly string[];
	/** The day clock in seconds, any length the host likes (Trevor, 2026-12-18); 0 for none. */
	clockSeconds?: number;
	fallMouse: boolean;
}

/** What keeps the setup from starting, or none. */
export function setupProblem(setup: CheeseSetup): 'players' | 'names' | 'fallMouse' | undefined {
	const count = setup.players.length;
	if (count < CHEESE_MIN_PLAYERS || count > CHEESE_MAX_PLAYERS) return 'players';
	const players = playersProblem(setup.players);
	if (players) return players;
	return setup.fallMouse && count < FALL_MOUSE_MIN_PLAYERS ? 'fallMouse' : undefined;
}

/** At 4 players each rolls two dice (the rulebook's 4-player variant). */
export const twoDice = (players: number): boolean => players === CHEESE_MIN_PLAYERS;

/** How many Followers the Thief gains: none at 4, one at 5 and 6, two at 7 and 8. */
export const followerCount = (players: number): number => (players >= 7 ? 2 : players >= 5 ? 1 : 0);

/** A new game from its setup: roles dealt, dice rolled. Throws on a setup with a problem. */
export function startCheese(setup: CheeseSetup, random: Random = Math.random): CheeseGame {
	const problem = setupProblem(setup);
	if (problem) throw new Error(`Cheese Thief setup: ${problem}`);
	const count = setup.players.length;
	const thief = pick(count, random);
	const others = setup.players.flatMap((_, s) => (s === thief ? [] : [s]));
	const fallMouse = setup.fallMouse ? others[pick(others.length, random)] : undefined;
	const roll = () => 1 + pick(HOURS.length, random);
	return {
		format: CHEESE_FORMAT,
		players: setup.players.map((n) => n.trim()),
		roles: setup.players.map((_, s) =>
			s === thief ? 'thief' : s === fallMouse ? 'fallmouse' : 'sleepyhead'
		),
		dice: setup.players.map(() => (twoDice(count) ? [roll(), roll()] : [roll()])),
		choices: setup.players.map(() => ({})),
		phase: 'night',
		done: setup.players.map(() => false),
		clock: dayClock(setup.clockSeconds)
	};
}

export const thiefSeat = (game: CheeseGame): number => game.roles.indexOf('thief');
const others = (game: CheeseGame, seat: number) =>
	game.players.flatMap((_, s) => (s === seat ? [] : [s]));

/**
 * The hours a seat wakes at: the Thief at every die's; a Sleepyhead at their die's, or with two
 * dice at the one they chose (none until they choose).
 */
export function wakeHours(game: CheeseGame, seat: number): number[] {
	const dice = game.dice[seat];
	if (game.roles[seat] === 'thief' || dice.length === 1) return [...new Set(dice)];
	const hour = game.choices[seat]?.hour;
	return hour === undefined ? [] : [hour];
}

/** Everyone awake at `hour`. */
export const awakeAt = (game: CheeseGame, hour: number): number[] =>
	game.players.flatMap((_, s) => (wakeHours(game, s).includes(hour) ? [s] : []));

/** A Sleepyhead awake alone may peek at one die (never with two dice each, the rulebook says). */
export function canPeek(game: CheeseGame, seat: number): boolean {
	if (game.roles[seat] === 'thief' || twoDice(game.players.length)) return false;
	const [hour] = wakeHours(game, seat);
	return awakeAt(game, hour).length === 1;
}

/** Who may peek at: anyone else. */
export const peekTargets = (game: CheeseGame, seat: number): number[] => others(game, seat);

/** A Sleepyhead with two dice chooses which one's hour to wake at. */
export const choosesHour = (game: CheeseGame, seat: number): boolean =>
	game.roles[seat] !== 'thief' && game.dice[seat].length === 2;

/** Sleepyheads awake when the Thief takes the cheese. */
export function watchers(game: CheeseGame): number[] {
	const thief = thiefSeat(game);
	const seen = wakeHours(game, thief).flatMap((h) => awakeAt(game, h));
	return [...new Set(seen)].filter((s) => s !== thief).sort((a, b) => a - b);
}

/**
 * Whom the Thief chooses as Followers, and how many: at 5 players the Sleepyhead who watched
 * (the Thief chooses only when more than one did); at 6 to 8 anyone else. None to choose when
 * it is settled without them.
 */
export function followerChoice(game: CheeseGame): { seats: number[]; count: number } | undefined {
	const count = followerCount(game.players.length);
	if (!count) return undefined;
	if (game.players.length === 5) {
		const seen = watchers(game);
		return seen.length > 1 ? { seats: seen, count } : undefined;
	}
	return { seats: others(game, thiefSeat(game)), count };
}

/** The Followers: the Thief's choice, or at 5 players the one Sleepyhead who watched. */
export function followers(game: CheeseGame): number[] {
	const chosen = game.choices[thiefSeat(game)]?.followers;
	if (chosen?.length) return [...chosen].sort((a, b) => a - b);
	if (game.players.length === 5) {
		const seen = watchers(game);
		return seen.length === 1 ? seen : [];
	}
	return [];
}

const withChoice = (game: CheeseGame, seat: number, choice: CheeseChoice): CheeseGame => ({
	...game,
	choices: game.choices.map((c, s) => (s === seat ? { ...c, ...choice } : c))
});

export const chooseHour = (game: CheeseGame, seat: number, hour: number): CheeseGame =>
	withChoice(game, seat, { hour });
export const peekAt = (game: CheeseGame, seat: number, target: number): CheeseGame =>
	withChoice(game, seat, { peek: target });
export const chooseFollowers = (game: CheeseGame, seats: number[]): CheeseGame =>
	withChoice(game, thiefSeat(game), { followers: seats });

/** What a seat saw tonight. */
export type CheeseLearned =
	/** `thief`: the Thief's seat, when they took the cheese in front of this seat. */
	| { kind: 'awake'; hour: number; with: number[]; thief?: number }
	| { kind: 'peeked'; seat: number; dice: number[] }
	| { kind: 'follower'; knows: number[] }
	| { kind: 'followers'; seats: number[] };

/**
 * Everything a seat saw: who was up with them at each hour they woke (and whether the Thief
 * took the cheese in front of them), their peek, and being made a Follower. Followers know the
 * Thief at 5, 6 and 8 players; at 7 the two know only each other, as the rulebook has it.
 */
export function learnedBy(game: CheeseGame, seat: number): CheeseLearned[] {
	const out: CheeseLearned[] = [];
	const thief = thiefSeat(game);
	for (const hour of wakeHours(game, seat)) {
		const up = awakeAt(game, hour).filter((s) => s !== seat);
		out.push(
			seat !== thief && up.includes(thief)
				? { kind: 'awake', hour, with: up, thief }
				: { kind: 'awake', hour, with: up }
		);
	}
	const peek = game.choices[seat]?.peek;
	if (peek !== undefined && canPeek(game, seat))
		out.push({ kind: 'peeked', seat: peek, dice: game.dice[peek] });
	const team = followers(game);
	if (seat === thief) {
		if (team.length) out.push({ kind: 'followers', seats: team });
	} else if (team.includes(seat)) {
		const mates = team.filter((s) => s !== seat);
		const knows = game.players.length === 7 ? mates : [thief, ...mates];
		out.push({ kind: 'follower', knows: knows.sort((a, b) => a - b) });
	}
	return out;
}

/** What still keeps a seat from finishing the first round: a choice the rules require. */
export function needsChoice(game: CheeseGame, seat: number): boolean {
	if (choosesHour(game, seat)) return game.choices[seat]?.hour === undefined;
	if (seat === thiefSeat(game)) {
		const choice = followerChoice(game);
		return !!choice && (game.choices[seat]?.followers?.length ?? 0) !== choice.count;
	}
	return false;
}

/** One phone passed round: the first player not yet done this round. */
export function nextTurn(game: CheeseGame): number | undefined {
	const seat = game.done.indexOf(false);
	return seat < 0 ? undefined : seat;
}

/** `seat` has finished this round of the night; once everyone has, the next round, then the day. */
export function finished(game: CheeseGame, seat: number): CheeseGame {
	if (game.phase !== 'night' && game.phase !== 'learn') return game;
	if (game.phase === 'night' && needsChoice(game, seat)) return game;
	const done = game.done.map((d, s) => d || s === seat);
	if (done.includes(false)) return { ...game, done };
	return {
		...game,
		done: done.map(() => false),
		phase: game.phase === 'night' ? 'learn' : 'day'
	};
}

/** The table voted: everyone tied for the most votes, whose cards are shown. */
export function voted(game: CheeseGame, most: readonly number[]): CheeseGame {
	return { ...game, most: [...new Set(most)].sort((a, b) => a - b), phase: 'done' };
}

/** Who wins: the Fall Mouse alone, the Sleepyheads, or the Thief and their Followers. */
export interface CheeseResult {
	side: 'fallmouse' | 'sleepyheads' | 'thief';
	winners: number[];
}

/**
 * The Fall Mouse wins alone if it has the most votes, even tied with the Thief (the rulebook
 * says "even if other cards are revealed"; that it beats a tied Thief is our reading); else
 * the Sleepyheads win if the Thief has the most votes, tied or not; else the Thief and the
 * Followers win.
 */
export function result(game: CheeseGame): CheeseResult {
	const most = game.most ?? [];
	const seats = game.players.map((_, s) => s);
	const mouse = seats.find((s) => game.roles[s] === 'fallmouse' && most.includes(s));
	if (mouse !== undefined) return { side: 'fallmouse', winners: [mouse] };
	const thief = thiefSeat(game);
	const team = followers(game);
	if (most.includes(thief))
		return {
			side: 'sleepyheads',
			winners: seats.filter(
				(s) => s !== thief && !team.includes(s) && game.roles[s] !== 'fallmouse'
			)
		};
	return { side: 'thief', winners: [thief, ...team.filter((s) => game.roles[s] !== 'fallmouse')] };
}

/** A saved game, or none when it is not one this build plays (another format). */
export function readCheese(raw: unknown): CheeseGame | undefined {
	if (typeof raw !== 'object' || raw === null) return undefined;
	const game = raw as Partial<CheeseGame>;
	if (
		game.format !== CHEESE_FORMAT ||
		!Array.isArray(game.players) ||
		!Array.isArray(game.roles) ||
		!game.roles.every((r) => (CHEESE_ROLES as readonly string[]).includes(r)) ||
		!Array.isArray(game.dice) ||
		!Array.isArray(game.done)
	)
		return undefined;
	return game as CheeseGame;
}
