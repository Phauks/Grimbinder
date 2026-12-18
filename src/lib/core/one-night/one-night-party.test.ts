/**
 * One Night on each player's own device: every move checked, each phone seeing only its own
 * seat. Rules as https://rulespal.com/one-night-ultimate-werewolf/rulebook and its FAQ give
 * them; no one votes for themselves ("Voting means pointing at another player",
 * https://rulespal.com/one-night-ultimate-werewolf/faq/vote-for-yourself-tanner).
 */
import { describe, expect, it } from 'vitest';
import type { Actor } from '../party/types.ts';
import { startParty, partyAct, partyPlayerView } from '../sync/room-party.ts';
import type { RoomState } from '../sync/room.ts';
import {
	ONE_NIGHT_PARTY,
	oneNightAct,
	oneNightSeatView,
	oneNightTableView,
	oneNightWaitingOn,
	parseOneNightSetup,
	type OneNightAction
} from './one-night-party.ts';
import type { OneNightGame, OneNightRole } from './one-night.ts';
import { mostVoted, seatNames } from './table-votes.ts';

const NAMES = ['Alex', 'Bea', 'Cal', 'Dee', 'Eli'];
const NOW = 1_000_000;

function dealt(
	seats: OneNightRole[],
	centre: OneNightRole[] = ['villager', 'villager', 'villager']
): OneNightGame {
	return {
		format: 1,
		players: NAMES.slice(0, seats.length),
		dealt: [...seats, ...centre].map((role) => ({ role })),
		choices: seats.map(() => ({})),
		phase: 'night',
		done: seats.map(() => false),
		clock: { left: 60_000 }
	};
}

/** Each move in turn, failing the test on any refusal. */
function play(game: OneNightGame, moves: [Actor, OneNightAction][]): OneNightGame {
	return moves.reduce((g, [by, action]) => {
		const next = oneNightAct(g, by, action, NOW);
		if (typeof next === 'string') throw new Error(`${JSON.stringify(action)} by ${by}: ${next}`);
		return next;
	}, game);
}

describe('the night, each on their own device', () => {
	const seer = dealt(['werewolf', 'seer', 'robber', 'villager']);

	it('a phone sees its own card and its own swap, nothing of anyone else', () => {
		const view = oneNightSeatView(seer, 2);
		expect(view).toEqual({
			seat: 2,
			card: 'robber',
			role: 'robber',
			done: false,
			move: { places: [0, 1, 3], count: 1, optional: true }
		});
		expect(JSON.stringify(oneNightSeatView(seer, 1))).not.toContain('werewolf');
	});

	it('the table sees the cards in the game, never where they lie, and how many are ready', () => {
		const table = oneNightTableView(play(seer, [[3, { type: 'done' }]]), NOW);
		expect(table.deck).toEqual([
			'werewolf',
			'seer',
			'robber',
			'villager',
			'villager',
			'villager',
			'villager'
		]);
		expect(table.ready).toBe(1);
		expect(table.end).toBeUndefined();
		expect(oneNightWaitingOn(seer)).toEqual([]);
	});

	it('refuses a move the card does not allow, or one made twice', () => {
		expect(oneNightAct(seer, 0, { type: 'move', places: [1] }, NOW)).toBe('card');
		expect(oneNightAct(seer, 2, { type: 'move', places: [2] }, NOW)).toBe('target');
		expect(oneNightAct(seer, 2, { type: 'move', places: [4] }, NOW)).toBe('target');
		expect(oneNightAct(seer, 2, { type: 'done' }, NOW)).toBe('choice');
		const robbed = play(seer, [[2, { type: 'move', places: [0] }]]);
		expect(oneNightAct(robbed, 2, { type: 'move', places: [1] }, NOW)).toBe('phase');
		expect(oneNightAct(seer, 1, { type: 'look', places: [0] }, NOW)).toBe('phase');
	});

	it('the Doppelgänger copies first, then acts as what it copied', () => {
		const game = dealt(['doppelganger', 'troublemaker', 'seer', 'villager']);
		expect(oneNightSeatView(game, 0).copy).toEqual([1, 2, 3]);
		expect(oneNightAct(game, 0, { type: 'move', places: [1, 2] }, NOW)).toBe('card');
		expect(oneNightAct(game, 0, { type: 'copy', seat: 0 }, NOW)).toBe('target');
		const copied = play(game, [[0, { type: 'copy', seat: 1 }]]);
		expect(oneNightSeatView(copied, 0)).toMatchObject({
			role: 'troublemaker',
			copied: 1,
			move: { count: 2 }
		});
		expect(oneNightAct(copied, 0, { type: 'done' }, NOW)).toBe('choice');
	});

	it('everyone acts at once; the swaps are made in wake order and each learns what they saw', () => {
		const game = play(seer, [
			[3, { type: 'done' }],
			[2, { type: 'move', places: [0] }],
			[0, { type: 'done' }],
			[1, { type: 'done' }]
		]);
		expect(game.phase).toBe('learn');
		expect(oneNightSeatView(game, 2).learned).toEqual([
			{ kind: 'took', seat: 0, role: 'werewolf' }
		]);
		expect(oneNightSeatView(game, 1).look).toEqual({ seats: [0, 2, 3], centre: 2 });
		expect(oneNightAct(game, 1, { type: 'done' }, NOW)).toBe('choice');
		expect(oneNightAct(game, 1, { type: 'look', places: [4] }, NOW)).toBe('target');
		const looked = play(game, [[1, { type: 'look', places: [2] }]]);
		// The Seer looks before the Robber's swap.
		expect(oneNightSeatView(looked, 1).learned).toEqual([
			{ kind: 'looked', cards: [{ place: 2, role: 'robber' }] }
		]);
	});

	it('a lone Werewolf may look at one centre card, or none', () => {
		const game = play(seer, [
			[0, { type: 'done' }],
			[1, { type: 'done' }],
			[2, { type: 'move', places: [] }],
			[3, { type: 'done' }]
		]);
		expect(oneNightSeatView(game, 0).look).toEqual({ seats: [], centre: 1 });
		expect(oneNightAct(game, 0, { type: 'look', places: [1] }, NOW)).toBe('target');
		expect(oneNightAct(game, 0, { type: 'look', places: [4, 5] }, NOW)).toBe('target');
		const none = play(game, [[0, { type: 'look', places: [] }]]);
		expect(oneNightSeatView(none, 0).look).toBeUndefined();
	});
});

/** Every seat through both rounds with nothing to choose, a lone Werewolf not looking. */
function toDay(game: OneNightGame): OneNightGame {
	const night: [Actor, OneNightAction][] = game.players.map((_, s) => [s, { type: 'done' }]);
	const learn = game.players.flatMap((_, s): [Actor, OneNightAction][] => [
		...(game.dealt[s].role === 'werewolf'
			? [[s, { type: 'look', places: [] }] as [Actor, OneNightAction]]
			: []),
		[s, { type: 'done' }]
	]);
	return play(play(game, night), learn);
}

describe('the day', () => {
	const villagers = dealt(['werewolf', 'villager', 'villager', 'villager']);

	it('starts the clock when the night ends, which only the host stops', () => {
		const day = toDay(villagers);
		expect(day.phase).toBe('day');
		expect(oneNightTableView(day, NOW + 5_000).clock).toEqual({ left: 55_000, running: true });
		expect(oneNightAct(day, 0, { type: 'clock', run: false }, NOW)).toBe('host');
		const stopped = play(day, [['host', { type: 'clock', run: false }]]);
		expect(oneNightTableView(stopped, NOW + 5_000).clock?.running).toBe(false);
	});

	it('each votes for another player; the table sees who has voted, never for whom', () => {
		const day = toDay(villagers);
		expect(oneNightAct(day, 1, { type: 'vote', seat: 1 }, NOW)).toBe('target');
		const one = play(day, [[1, { type: 'vote', seat: 0 }]]);
		expect(oneNightTableView(one, NOW).voted).toEqual([false, true, false, false]);
		expect(oneNightWaitingOn(one)).toEqual([0, 2, 3]);
		expect(JSON.stringify(oneNightSeatView(one, 2))).not.toContain('"vote"');
		expect(oneNightSeatView(one, 1).vote).toBe(0);
	});

	it('the last vote ends the game: the most votes die, everything is shown', () => {
		const end = play(toDay(villagers), [
			[0, { type: 'vote', seat: 1 }],
			[1, { type: 'vote', seat: 0 }],
			[2, { type: 'vote', seat: 0 }],
			[3, { type: 'vote', seat: 1 }]
		]);
		expect(end.phase).toBe('done');
		expect(end.dead).toEqual([0, 1]);
		const table = oneNightTableView(end, NOW);
		expect(table.end?.result.sides).toEqual(['village']);
		expect(table.end?.votes).toEqual([1, 0, 0, 1]);
		expect(table.clock?.running).toBe(false);
	});

	it('no one dies when no player gets more than one vote', () => {
		expect(mostVoted([1, 2, 3, 0], true)).toEqual([]);
		expect(mostVoted([1, 2, 3, null], true)).toBeUndefined();
		expect(mostVoted([1, 0, 0, 1], true)).toEqual([0, 1]);
	});

	it('the host may record the table’s vote by hand instead', () => {
		const end = play(toDay(villagers), [['host', { type: 'most', seats: [0] }]]);
		expect(end.dead).toEqual([0]);
		expect(oneNightAct(toDay(villagers), 0, { type: 'most', seats: [0] }, NOW)).toBe('host');
	});

	it('a dead Hunter takes someone with them, on their own device', () => {
		const day = toDay(dealt(['hunter', 'werewolf', 'villager']));
		const shot = play(day, [
			[0, { type: 'vote', seat: 1 }],
			[1, { type: 'vote', seat: 0 }],
			[2, { type: 'vote', seat: 0 }]
		]);
		expect(shot.phase).toBe('hunter');
		expect(oneNightSeatView(shot, 0).shoot).toEqual([1, 2]);
		expect(oneNightSeatView(shot, 1).shoot).toBeUndefined();
		expect(oneNightAct(shot, 2, { type: 'shoot', seat: 1 }, NOW)).toBe('phase');
		const end = play(shot, [[0, { type: 'shoot', seat: 1 }]]);
		expect(end.dead).toEqual([0, 1]);
		expect(end.phase).toBe('done');
	});
});

describe('in the room', () => {
	it('checks the host’s setup for the players who joined', () => {
		const cards = { werewolf: 2, seer: 1, robber: 1, troublemaker: 1, villager: 1 };
		expect(parseOneNightSetup({ cards, clockSeconds: 300 }, 3)).toEqual({
			cards,
			clockSeconds: 300
		});
		expect(parseOneNightSetup({ cards }, 4)).toBeNull();
		expect(parseOneNightSetup({ cards: { ...cards, villager: -1 } }, 3)).toBeNull();
		expect(parseOneNightSetup({ cards: { werewolf: 9 } }, 6)).toBeNull();
	});

	it('names every seat once', () => {
		expect(seatNames(['Alex', ' alex ', '', 'Bea'])).toEqual(['Alex', 'alex 2', '3', 'Bea']);
	});

	it('the room sends each phone its own card only', () => {
		const members = ['m0', 'm1', 'm2'];
		const room = {
			members: members.map((memberId, i) => ({ memberId, name: NAMES[i] })),
			party: { kind: 'one-night' }
		} as unknown as RoomState;
		const cards = { werewolf: 2, seer: 1, robber: 1, troublemaker: 1, villager: 1 };
		let i = 0;
		const random = () => [0.1, 0.7, 0.3, 0.9, 0.5, 0.2][i++ % 6];
		const started = startParty(room, { setup: { cards }, members }, 'g1', random, NOW);
		const game = started.party?.game?.state as OneNightGame;
		expect(game.players).toEqual(NAMES.slice(0, 3));
		const view = partyPlayerView(started, 'm1', NOW);
		expect(view?.mine).toEqual(oneNightSeatView(game, 1));
		const text = JSON.stringify(view);
		for (const seat of [0, 2]) expect(text).not.toContain(`"card":"${game.dealt[seat].role}"`);
		// A move the card doesn't allow changes nothing.
		const before = started.party?.game?.state;
		const after = partyAct(started, { memberId: 'm0' }, { type: 'vote', seat: 1 }, random, NOW);
		expect(after.party?.game?.state).toBe(before);
		expect(ONE_NIGHT_PARTY.kind).toBe('one-night');
	});
});
