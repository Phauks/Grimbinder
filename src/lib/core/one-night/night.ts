/**
 * What every one night game shares, whatever its night holds (cards or dice): the table, the two
 * rounds of the night, the vote, and who wins.
 *
 * The night is two rounds, whatever the players play on (Trevor, 2026-12-18: "Design for
 * multiple options"; one phone passed round, or each player's own device): in the first each
 * player sees their card and makes their choice; in the second each sees what they learned.
 * Every player takes both turns, so nothing gives away who acts.
 */
import type { NightParts } from '#lib/core/data/ruleset/read-night.ts';
import type { RoundClock } from '../word-games/table.ts';
import { isNightGame, NIGHT_GAMES, nightRules, roleOf, teamOf, type NightRules } from './rules.ts';

/** `takes`: someone voted out says whom they take with them (One Night's Hunter). */
export type NightPhase = 'night' | 'learn' | 'day' | 'takes' | 'done';

export interface NightGame {
	/** The game, by its file's id. */
	game: string;
	/**
	 * The file it is played from, when the app doesn't bring the game: a game in play keeps the
	 * file it started with, so an edit or a download never changes it.
	 */
	rules?: NightRules;
	/** The day clock, when the host set one. */
	clock?: RoundClock;
	players: string[];
	phase: NightPhase;
	/** Who has finished this round of the night (each player's own device, or the one phone). */
	done: boolean[];
	/** Who is voted out, once the table has voted: everyone tied for the most votes. */
	out?: number[];
	/** The seats voted out who still say whom they take with them. */
	takers?: number[];
	/** On each player's own device, whom each seat votes for; none until they vote. */
	votes?: (number | null)[];
}

export const rulesOf = (game: Pick<NightGame, 'game' | 'rules'>): NightRules =>
	game.rules ?? nightRules(game.game);

/** A new game of `rules`: its file kept with it only when the app doesn't bring the game. */
export const gameOf = (rules: NightRules): Pick<NightGame, 'game' | 'rules'> => ({
	game: rules.id,
	...(NIGHT_GAMES.includes(rules) ? {} : { rules })
});

export const seatsOf = (game: Pick<NightGame, 'players'>): number[] =>
	game.players.map((_, seat) => seat);

export const otherSeats = (game: Pick<NightGame, 'players'>, seat: number): number[] =>
	seatsOf(game).filter((s) => s !== seat);

/** One phone passed round: whose turn it is, the first player not yet done this round. */
export function nextTurn(game: NightGame): number | undefined {
	const seat = game.done.indexOf(false);
	return seat < 0 ? undefined : seat;
}

/**
 * `seat` has finished this round of the night; once everyone has, the next round, then the
 * day. Finishing twice changes nothing.
 */
export function roundFinished<G extends NightGame>(game: G, seat: number): G {
	if (game.phase !== 'night' && game.phase !== 'learn') return game;
	const done = game.done.map((d, s) => d || s === seat);
	if (done.includes(false)) return { ...game, done };
	return {
		...game,
		done: done.map(() => false),
		phase: game.phase === 'night' ? 'learn' : 'day'
	};
}

/** The role each seat holds at the end of the night, as its game says. */
export type RoleAt = (seat: number) => string;

const takersAmong = (game: NightGame, seats: readonly number[], roleAt: RoleAt) =>
	seats.filter((seat) => roleOf(rulesOf(game), roleAt(seat)).takesOne);

const inOrder = (seats: readonly number[]) => [...new Set(seats)].sort((a, b) => a - b);

/**
 * The table voted: `most` holds everyone tied for the most votes, none when no one got enough
 * (`vote.least`). A role that takes someone with it then says whom.
 */
export function votedOut<G extends NightGame>(game: G, most: readonly number[], roleAt: RoleAt): G {
	const out = inOrder(most);
	const takers = takersAmong(game, out, roleAt);
	return { ...game, out, takers, phase: takers.length ? 'takes' : 'done' };
}

/** Whom the first taker takes with them, whatever their votes; one they hit asks in turn. */
export function tookOut<G extends NightGame>(game: G, target: number, roleAt: RoleAt): G {
	const [taker, ...rest] = game.takers ?? [];
	if (taker === undefined) return game;
	const out = game.out ?? [];
	const hit = out.includes(target) ? [] : takersAmong(game, [target], roleAt);
	const takers = [...rest, ...hit];
	return {
		...game,
		out: inOrder([...out, target]),
		takers,
		phase: takers.length ? 'takes' : 'done'
	};
}

/** Whom the seat whose turn it is may take with them: anyone else still in. */
export function takeTargets(game: NightGame): number[] {
	const out = game.out ?? [];
	return seatsOf(game).filter((seat) => !out.includes(seat));
}

/** A seat as the vote finds it. */
export interface EndSeat {
	role: string;
	/** Its side: its role's, unless the night moved it (Cheese Thief's Followers). */
	team: string;
	out: boolean;
}

/** Who wins: the sides, the roles that win by a way of their own, and the players. */
export interface NightResult {
	sides: string[];
	/** Roles whose players win while their side doesn't (the Tanner, a Minion with no Werewolves). */
	roles: string[];
	winners: number[];
}

type Condition = NonNullable<NightParts['types'][number]['alsoWins']>[number][number];

/** Whether `condition` holds at the end, for `seat` where it asks about the player. */
function holds(condition: Condition, seats: readonly EndSeat[], seat?: EndSeat): boolean {
	const some = (role: string, out?: boolean) =>
		seats.some((s) => s.role === role && (out === undefined || s.out === out));
	if ('own' in condition) return seat?.out === (condition.own === 'dies');
	if ('dies' in condition) return some(condition.dies, true);
	if ('noneDie' in condition) return !some(condition.noneDie, true);
	if ('inPlay' in condition) return some(condition.inPlay);
	if ('notInPlay' in condition) return !some(condition.notInPlay);
	return seats.some((s) => s.out) === (condition.deaths === 'some');
}

/** Who wins by the ways the game's sides and roles have (`alignments.wins`, `types.alsoWins`). */
export function nightResult(rules: NightParts, seats: readonly EndSeat[]): NightResult {
	const any = (ways: readonly (readonly Condition[])[] | undefined, seat?: EndSeat) =>
		!!ways?.some((way) => way.every((condition) => holds(condition, seats, seat)));
	const sides = rules.alignments.filter((side) => any(side.wins)).map((side) => side.id);
	const byRole = seats.map(
		(seat) => !sides.includes(seat.team) && any(roleOf(rules, seat.role).alsoWins, seat)
	);
	return {
		sides,
		roles: rules.types
			.filter((type) => seats.some((seat, i) => byRole[i] && seat.role === type.id))
			.map((type) => type.id),
		winners: seats.flatMap((seat, i) => (sides.includes(seat.team) || byRole[i] ? [i] : []))
	};
}

/** A seat's side by its role alone. */
export const endSeat = (rules: NightParts, role: string, out: boolean): EndSeat => ({
	role,
	team: teamOf(rules, role),
	out
});

/** A saved game's shared half, checked: `format`, its game and the lists every game has. */
export function readShared(
	raw: unknown,
	format: number,
	lists: readonly string[]
): Record<string, unknown> | undefined {
	if (typeof raw !== 'object' || raw === null) return undefined;
	const game = raw as Record<string, unknown>;
	const read =
		game.format === format &&
		(isNightGame(game.game) || !!game.rules) &&
		['players', 'done', ...lists].every((key) => Array.isArray(game[key]));
	return read ? game : undefined;
}
