/**
 * A one night game of dice as moves a seat makes, like a game of cards' (cards-party.ts): one
 * phone passed round makes them for whoever holds it, and the room server for each player's own
 * device (core/party), sending every phone only what its seat may see.
 */
import type { Actor, PartyRules } from '../party/types.ts';
import {
	canPeek,
	chooseFollowers,
	chooseHour,
	choosesHour,
	finished,
	followerChoice,
	followers,
	learnedBy,
	needsChoice,
	peekAt,
	peekTargets,
	readDice,
	result,
	setupProblem,
	startDice,
	takerSeat,
	took,
	voted,
	wakeHours,
	type DiceGame,
	type DiceLearned,
	type DiceSetup
} from './dice.ts';
import type { NightResult } from './night.ts';
import { nightRules, type NightRules } from './rules.ts';
import {
	daySeatView,
	isDayAction,
	isSeat,
	nightTableView,
	nightWaitingOn,
	parseDayAction,
	tableDay,
	type DayAction,
	type DaySeatView,
	type NightTableView
} from './table-day.ts';
import { isPlaces, seatNames } from './table-votes.ts';

export type DiceTableSetup = Omit<DiceSetup, 'players'>;

export type DiceAction =
	/**
	 * The first round's choices, which end it: the hour a player with two dice wakes, the taker's
	 * followers, a peek by one awake alone (none to skip it).
	 */
	| { type: 'night'; hour?: number; followers?: number[]; peek?: number }
	/** The seat has read what they saw (the second round). */
	| { type: 'done' }
	| DayAction;

const day = tableDay<DiceGame>({ finished, voted, took });

/** The first round's choices as `seat` may make them, or why not. */
function nightChoices(
	game: DiceGame,
	seat: number,
	action: Extract<DiceAction, { type: 'night' }>
): DiceGame | string {
	let next = game;
	if (choosesHour(game, seat)) {
		if (action.hour === undefined || !game.dice[seat].includes(action.hour)) return 'hour';
		next = chooseHour(next, seat, action.hour);
	} else if (action.hour !== undefined) return 'hour';
	const picking = seat === takerSeat(game) ? followerChoice(game) : undefined;
	if (picking) {
		const seats = [...new Set(action.followers ?? [])];
		if (
			seats.length !== picking.count ||
			seats.length !== action.followers?.length ||
			!seats.every((s) => picking.seats.includes(s))
		)
			return 'followers';
		next = chooseFollowers(next, seats);
	} else if (action.followers?.length) return 'followers';
	if (action.peek !== undefined) {
		if (!canPeek(next, seat) || !peekTargets(next, seat).includes(action.peek)) return 'peek';
		next = peekAt(next, seat, action.peek);
	}
	return needsChoice(next, seat) ? 'choice' : next;
}

export function diceAct(
	game: DiceGame,
	by: Actor,
	action: DiceAction,
	now: number
): DiceGame | string {
	if (isDayAction(action)) return day.act(game, by, action, now);
	if (by === 'host' || !isSeat(game, by)) return 'seat';
	const done = game.done[by];
	switch (action.type) {
		case 'night': {
			if (game.phase !== 'night' || done) return 'phase';
			const next = nightChoices(game, by, action);
			return typeof next === 'string' ? next : day.finish(next, by, now);
		}
		case 'done': {
			if (game.phase !== 'learn' || done) return 'phase';
			return day.finish(game, by, now);
		}
	}
}

/** What one seat may see: their role and dice, their own choices, and what they saw. */
export interface DiceSeatView extends DaySeatView {
	seat: number;
	role: string;
	/** This seat is the taker. */
	taker?: true;
	dice: number[];
	done: boolean;
	/** The hours they wake at, once known. */
	hours: number[];
	/** A player with two dice still to choose their hour. */
	chooseHour?: number[];
	/** The taker still to choose followers: of those who `watchers` saw it act, or of anyone. */
	followers?: { seats: number[]; count: number; watchers: boolean };
	/** Awake alone, whom they may peek at. */
	peek?: number[];
	/** What they saw, from the second round on. */
	learned?: DiceLearned[];
}

export function diceSeatView(game: DiceGame, seat: number): DiceSeatView {
	const done = game.done[seat] ?? false;
	const taker = seat === takerSeat(game);
	const view: DiceSeatView = {
		seat,
		role: game.roles[seat],
		...(taker ? { taker } : {}),
		dice: game.dice[seat],
		done,
		hours: wakeHours(game, seat),
		...daySeatView(game, seat)
	};
	if (game.phase === 'night' && !done) {
		if (choosesHour(game, seat)) view.chooseHour = [...new Set(game.dice[seat])];
		const picking = taker ? followerChoice(game) : undefined;
		if (picking) view.followers = picking;
		if (canPeek(game, seat)) view.peek = peekTargets(game, seat);
	}
	if (game.phase !== 'night') view.learned = learnedBy(game, seat);
	return view;
}

export interface DiceTableView extends NightTableView {
	/** Once it is over: everyone tied for the most votes, every role and die, who won. */
	end?: {
		most: number[];
		roles: string[];
		dice: number[][];
		followers: number[];
		votes?: (number | null)[];
		result: NightResult;
	};
}

export function diceTableView(game: DiceGame, now: number): DiceTableView {
	const view: DiceTableView = nightTableView(game, now, (seat) => game.roles[seat]);
	if (game.phase === 'done') {
		view.end = {
			most: game.out ?? [],
			roles: game.roles,
			dice: game.dice,
			followers: followers(game),
			result: result(game)
		};
		if (game.votes) view.end.votes = game.votes;
	}
	return view;
}

/** A move as a device sent it, checked for shape only. */
export function parseDiceAction(rules: NightRules, raw: unknown): DiceAction | null {
	if (typeof raw !== 'object' || raw === null) return null;
	const a = raw as Record<string, unknown>;
	if (a.type === 'done') return { type: 'done' };
	if (a.type !== 'night') return parseDayAction(a, rules.setup.max);
	const action: DiceAction = { type: 'night' };
	if (a.hour !== undefined) {
		if (!Number.isInteger(a.hour)) return null;
		action.hour = a.hour as number;
	}
	if (a.peek !== undefined) {
		if (!Number.isInteger(a.peek)) return null;
		action.peek = a.peek as number;
	}
	if (a.followers !== undefined) {
		if (!isPlaces(a.followers, rules.setup.max)) return null;
		action.followers = a.followers;
	}
	return action;
}

/** The host's setup, checked for `seats` players; none when it can't start. */
export function parseDiceSetup(
	rules: NightRules,
	raw: unknown,
	seats: number
): DiceTableSetup | null {
	if (typeof raw !== 'object' || raw === null) return null;
	const { optional, clockSeconds } = raw as Record<string, unknown>;
	if (!Array.isArray(optional) || new Set(optional).size !== optional.length) return null;
	if (!optional.every((id) => rules.types.some((type) => type.id === id && type.optional)))
		return null;
	if (clockSeconds !== undefined && !Number.isInteger(clockSeconds)) return null;
	const setup: DiceTableSetup = { optional, clockSeconds: clockSeconds as number | undefined };
	const players = Array.from({ length: seats }, (_, s) => String(s + 1));
	return setupProblem(rules, { ...setup, players }) ? null : setup;
}

export type DiceParty = PartyRules<
	DiceTableSetup,
	DiceGame,
	DiceAction,
	DiceSeatView,
	DiceTableView
>;

/** A game of dice as a party game, for the room server and the registry. */
export const diceParty = (rules: NightRules): DiceParty => ({
	kind: rules.id,
	minPlayers: rules.setup.min,
	maxPlayers: rules.setup.max,
	reads: (state) => readDice(state) !== undefined,
	parseSetup: (raw, seats) => parseDiceSetup(rules, raw, seats),
	start: (setup, names, random) =>
		startDice(rules, { ...setup, players: seatNames(names) }, random),
	parseAction: (raw) => parseDiceAction(rules, raw),
	act: (game, by, action, _random, now) => diceAct(game, by, action, now),
	seatView: (game, seat) => diceSeatView(game, seat),
	tableView: (game, now) => diceTableView(game, now),
	waitingOn: (game) => nightWaitingOn(game)
});

/** Cheese Thief in the room (core/party/registry.ts). */
export const CHEESE_PARTY: DiceParty = diceParty(nightRules('cheese-thief'));
