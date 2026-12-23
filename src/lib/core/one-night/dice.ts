/**
 * A one night game of dice (Trevor, 2026-12-18, Cheese Thief beside One Night): one taker and the
 * rest asleep. Each player's die is the hour they wake; the taker acts at theirs, whoever else is
 * awake. Anyone else awake alone may peek at another player's die; awake with others, they see
 * who is up, the taker too. At most tables the taker gains followers. Then everyone points at
 * once. The dice, the taker and the followers are the game file's (`night.dice`).
 *
 * In the first round of the night each player sees their card and dice and makes their choice
 * (the hour to wake at with two dice, a peek, the taker's followers); in the second each sees
 * what they saw.
 */
import { rowAt } from '#lib/core/data/ruleset/deal-counts.ts';
import { pick, playersProblem, type Random } from '../word-games/table.ts';
import { dayClock } from './day-clock.ts';
import {
	endSeat,
	gameOf,
	nightResult,
	otherSeats,
	readShared,
	roundFinished,
	rulesOf,
	seatsOf,
	tookOut,
	votedOut,
	type EndSeat,
	type NightGame,
	type NightResult
} from './night.ts';
import { diceOf, teamOf, type NightRules } from './rules.ts';

export const DICE_FORMAT = 2;

/**
 * A player's night choices: the hour a player with two dice wakes at, the seat one awake alone
 * peeks at, and the taker's followers.
 */
export interface DiceChoice {
	hour?: number;
	peek?: number;
	followers?: number[];
}

export interface DiceGame extends NightGame {
	format: typeof DICE_FORMAT;
	roles: string[];
	/** Each player's dice: one, or two at the player counts the game says. */
	dice: number[][];
	choices: DiceChoice[];
}

export interface DiceSetup {
	players: readonly string[];
	/** The day clock in seconds, any length the host likes (Trevor, 2026-12-18); 0 for none. */
	clockSeconds?: number;
	/** The optional roles switched on. */
	optional: readonly string[];
}

/** The roles dealt to `players`, in the game's order; none when it can't be dealt. */
export function deckFor(
	rules: NightRules,
	players: number,
	optional: readonly string[]
): Readonly<Record<string, number>> | undefined {
	if (!rules.setup.counts) return undefined;
	const counts: Record<string, number> = { ...rowAt(rules.setup, players) };
	for (const { id, optional: rule } of rules.types) {
		if (!optional.includes(id)) continue;
		if (!rule || players < rule.from || !counts[rule.instead]) return undefined;
		counts[rule.instead]--;
		counts[id] = (counts[id] ?? 0) + 1;
	}
	return counts;
}

/** What keeps the setup from starting, or none. */
export function setupProblem(
	rules: NightRules,
	setup: DiceSetup
): 'players' | 'names' | 'optional' | undefined {
	const count = setup.players.length;
	if (count < rules.setup.min || count > rules.setup.max) return 'players';
	const players = playersProblem(setup.players);
	if (players) return players;
	return deckFor(rules, count, setup.optional) ? undefined : 'optional';
}

/** Whether each player rolls two dice at this table. */
export const twoDice = (rules: NightRules, players: number): boolean =>
	!!diceOf(rules).two?.includes(players);

/** The followers the taker gains at this table; none when it gains none. */
export const followersAt = (rules: NightRules, players: number) =>
	diceOf(rules).followers?.at[players];

/** A new game from its setup: roles dealt, dice rolled. Throws on a setup with a problem. */
export function startDice(
	rules: NightRules,
	setup: DiceSetup,
	random: Random = Math.random
): DiceGame {
	const problem = setupProblem(rules, setup);
	if (problem) throw new Error(`${rules.name} setup: ${problem}`);
	const count = setup.players.length;
	const counts = deckFor(rules, count, setup.optional) ?? {};
	const deck = rules.types.flatMap(({ id }) => Array.from({ length: counts[id] ?? 0 }, () => id));
	const roll = () => 1 + pick(diceOf(rules).sides, random);
	return {
		...gameOf(rules),
		format: DICE_FORMAT,
		players: setup.players.map((n) => n.trim()),
		roles: setup.players.map(() => deck.splice(pick(deck.length, random), 1)[0]),
		dice: setup.players.map(() => (twoDice(rules, count) ? [roll(), roll()] : [roll()])),
		choices: setup.players.map(() => ({})),
		phase: 'night',
		done: setup.players.map(() => false),
		clock: dayClock(setup.clockSeconds)
	};
}

const nightOf = (game: DiceGame) => diceOf(rulesOf(game));
const joining = (game: DiceGame) => followersAt(rulesOf(game), game.players.length);

export const takerSeat = (game: DiceGame): number => game.roles.indexOf(nightOf(game).taker);

/**
 * The hours a seat wakes at: the taker at every die's; anyone else at their die's, or with two
 * dice at the one they chose (none until they choose).
 */
export function wakeHours(game: DiceGame, seat: number): number[] {
	const dice = game.dice[seat];
	if (seat === takerSeat(game) || dice.length === 1) return [...new Set(dice)];
	const hour = game.choices[seat]?.hour;
	return hour === undefined ? [] : [hour];
}

/** Everyone awake at `hour`. */
export const awakeAt = (game: DiceGame, hour: number): number[] =>
	seatsOf(game).filter((seat) => wakeHours(game, seat).includes(hour));

/** Whether a seat awake alone may peek at one die: never the taker, nor with two dice each. */
export function canPeek(game: DiceGame, seat: number): boolean {
	if (!nightOf(game).peek || seat === takerSeat(game) || game.dice[seat].length > 1) return false;
	return awakeAt(game, game.dice[seat][0]).length === 1;
}

/** Who may peek at: anyone else. */
export const peekTargets = (game: DiceGame, seat: number): number[] => otherSeats(game, seat);

/** A player with two dice chooses which one's hour to wake at. */
export const choosesHour = (game: DiceGame, seat: number): boolean =>
	seat !== takerSeat(game) && game.dice[seat].length > 1;

/** Everyone awake when the taker acts. */
function watchers(game: DiceGame): number[] {
	const taker = takerSeat(game);
	const seen = wakeHours(game, taker).flatMap((h) => awakeAt(game, h));
	return [...new Set(seen)].filter((s) => s !== taker).sort((a, b) => a - b);
}

/** Who may become a follower: whoever watched, where the game says so, else anyone else. */
const mayFollow = (game: DiceGame): number[] =>
	joining(game)?.watchers ? watchers(game) : otherSeats(game, takerSeat(game));

/**
 * Whom the taker chooses as followers, and how many. None to choose when it gains none, or no
 * more may follow than it gains.
 */
export function followerChoice(
	game: DiceGame
): { seats: number[]; count: number; watchers: boolean } | undefined {
	const join = joining(game);
	const seats = join ? mayFollow(game) : [];
	return join && seats.length > join.count
		? { seats, count: join.count, watchers: !!join.watchers }
		: undefined;
}

/** The followers: the taker's choice, or everyone who may when there is nothing to choose. */
export function followers(game: DiceGame): number[] {
	const chosen = game.choices[takerSeat(game)]?.followers;
	if (chosen?.length) return [...chosen].sort((a, b) => a - b);
	return joining(game) && !followerChoice(game) ? mayFollow(game) : [];
}

const withChoice = (game: DiceGame, seat: number, choice: DiceChoice): DiceGame => ({
	...game,
	choices: game.choices.map((c, s) => (s === seat ? { ...c, ...choice } : c))
});

export const chooseHour = (game: DiceGame, seat: number, hour: number): DiceGame =>
	withChoice(game, seat, { hour });
export const peekAt = (game: DiceGame, seat: number, target: number): DiceGame =>
	withChoice(game, seat, { peek: target });
export const chooseFollowers = (game: DiceGame, seats: number[]): DiceGame =>
	withChoice(game, takerSeat(game), { followers: seats });

/** What a seat saw tonight. */
export type DiceLearned =
	/** `taker`: the taker's seat, when they acted in front of this seat. */
	| { kind: 'awake'; hour: number; with: number[]; taker?: number }
	| { kind: 'peeked'; seat: number; dice: number[] }
	| { kind: 'follower'; knows: number[] }
	| { kind: 'followers'; seats: number[] };

/**
 * Everything a seat saw: who was up with them at each hour they woke (and whether the taker
 * acted in front of them), their peek, and being made a follower. Followers know the taker,
 * unless the game hides it from them at this table, and each other.
 */
export function learnedBy(game: DiceGame, seat: number): DiceLearned[] {
	const out: DiceLearned[] = [];
	const taker = takerSeat(game);
	for (const hour of wakeHours(game, seat)) {
		const up = awakeAt(game, hour).filter((s) => s !== seat);
		out.push(
			seat !== taker && up.includes(taker)
				? { kind: 'awake', hour, with: up, taker }
				: { kind: 'awake', hour, with: up }
		);
	}
	const peek = game.choices[seat]?.peek;
	if (peek !== undefined && canPeek(game, seat))
		out.push({ kind: 'peeked', seat: peek, dice: game.dice[peek] });
	const team = followers(game);
	if (seat === taker) {
		if (team.length) out.push({ kind: 'followers', seats: team });
	} else if (team.includes(seat)) {
		const mates = team.filter((s) => s !== seat);
		const knows = joining(game)?.takerHidden ? mates : [taker, ...mates];
		out.push({ kind: 'follower', knows: knows.sort((a, b) => a - b) });
	}
	return out;
}

/** What still keeps a seat from finishing the first round: a choice the rules require. */
export function needsChoice(game: DiceGame, seat: number): boolean {
	if (choosesHour(game, seat)) return game.choices[seat]?.hour === undefined;
	if (seat !== takerSeat(game)) return false;
	const choice = followerChoice(game);
	return !!choice && (game.choices[seat]?.followers?.length ?? 0) !== choice.count;
}

/** `seat` has finished this round of the night, once it has made any choice it must. */
export const finished = (game: DiceGame, seat: number): DiceGame =>
	game.phase === 'night' && needsChoice(game, seat) ? game : roundFinished(game, seat);

const roleAt = (game: DiceGame) => (seat: number) => game.roles[seat];

/** The table voted, everyone tied for the most votes (`votedOut`), whose cards are shown. */
export const voted = (game: DiceGame, most: readonly number[]): DiceGame =>
	votedOut(game, most, roleAt(game));

/** Someone voted out takes `target` with them (`tookOut`). */
export const took = (game: DiceGame, target: number): DiceGame =>
	tookOut(game, target, roleAt(game));

/**
 * Each seat as the vote finds it. A follower is on the taker's side, unless their own side wins
 * only by its roles' ways (the Fall Mouse plays alone whoever they follow).
 */
export function endSeats(game: DiceGame): EndSeat[] {
	const rules = rulesOf(game);
	const out = new Set(game.out ?? []);
	const team = followers(game);
	const takers = teamOf(rules, nightOf(game).taker);
	const alone = (id: string) => !rules.alignments.find((side) => side.id === id)?.wins?.length;
	return game.roles.map((role, seat) => {
		const end = endSeat(rules, role, out.has(seat));
		return team.includes(seat) && !alone(end.team) ? { ...end, team: takers } : end;
	});
}

export const result = (game: DiceGame): NightResult => nightResult(rulesOf(game), endSeats(game));

/** A saved game, or none when it is not one this build plays (another format). */
export const readDice = (raw: unknown): DiceGame | undefined =>
	readShared(raw, DICE_FORMAT, ['roles', 'dice', 'choices']) as DiceGame | undefined;
