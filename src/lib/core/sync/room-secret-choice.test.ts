import { describe, expect, it } from 'vitest';
import type { PublicGameState } from './public-projection.ts';
import type { ClientMessage } from './room-protocol.ts';
import type { SecretChoiceRule } from '../secret-choice/types.ts';
import {
	hostView,
	join,
	newRoom,
	playerView,
	publish,
	publishTable,
	seat,
	secretChoiceMessage,
	setName,
	townView,
	type RoomState
} from './room.ts';
import { STORYTELLER } from './room-voice.ts';

const SEATS = ['s1', 's2', 's3', 's4'];
const day = (number: number) => ({ kind: 'day', number }) as PublicGameState['now'];
const table = (now = day(1)): PublicGameState => ({
	seats: SEATS.map((seatId, i) => ({ seatId, seatNumber: i + 1, dead: false })),
	now
});

const RULE: SecretChoiceRule = {
	id: 'rock-paper-scissors',
	name: 'Rock paper scissors',
	from: 'list',
	options: [
		{ id: 'rock', name: 'Rock', icon: 'rock', beats: ['scissors'] },
		{ id: 'paper', name: 'Paper', icon: 'page-with-curl', beats: ['rock'] },
		{ id: 'scissors', name: 'Scissors', icon: 'scissors', beats: ['paper'] }
	],
	who: 'two',
	wins: 'beats',
	draw: 'nobody',
	seen: 'everyone'
};

/** Ana, Bo and Cy sit in the first three seats; a spectator watches. */
function room(): RoomState {
	let r = publish(newRoom('hash'), 'g1', table());
	['ana', 'bo', 'cy'].forEach((id, i) => {
		r = seat(setName(join(r, id)!, id, { name: id }), id, SEATS[i]);
	});
	return join(r, 'watcher')!;
}

const send = (r: RoomState, by: string, message: ClientMessage) =>
	secretChoiceMessage(r, by, message) ?? r;
const start = (r: RoomState, rule: unknown = RULE, more: object = {}) =>
	send(r, STORYTELLER, {
		...{ type: 'secret-choice', id: 'c1', rule: rule as SecretChoiceRule },
		choosers: ['s1', 's2'],
		...more
	});
const pick = (r: RoomState, by: string, what: string, round = 1) =>
	send(r, by, { type: 'secret-pick', id: 'c1', round, pick: what });
const shown = (r: RoomState, by: string) => playerView(r, by).secretChoice;
/** Every other device's view, as text. */
const others = (r: RoomState, but: string) =>
	JSON.stringify([
		...['ana', 'bo', 'cy', 'watcher'].filter((m) => m !== but).map((m) => shown(r, m)),
		hostView(r).secretChoice,
		townView(r).secretChoice
	]);

describe('a secret choice in the room', () => {
	it('tells nobody what was chosen, the Storyteller included, until all have chosen', () => {
		const one = pick(start(room()), 'ana', 'paper');
		expect(shown(one, 'ana')).toMatchObject({ mine: true, chose: 'paper', ready: ['s1'] });
		expect(others(one, 'ana')).not.toMatch(/"picks"|"chose"/);
		const both = pick(one, 'bo', 'rock');
		const picks = { s1: 'paper', s2: 'rock' };
		for (const view of [
			...['ana', 'bo', 'cy', 'watcher'].map((m) => shown(both, m)),
			hostView(both).secretChoice,
			townView(both).secretChoice
		])
			expect(view).toMatchObject({ picks, outcome: { winners: ['s1'] } });
	});

	it('goes only to the players choosing, or back to the Storyteller alone', () => {
		const play = (seen: SecretChoiceRule['seen']) => start(room(), { ...RULE, seen });
		for (const seen of ['players', 'host'] as const) {
			const r = play(seen);
			expect(shown(r, 'ana')).toBeDefined();
			expect(shown(r, 'cy')).toBeUndefined();
			expect(shown(r, 'watcher')).toBeUndefined();
			expect(townView(r).secretChoice).toBeUndefined();
			const done = pick(pick(r, 'ana', 'rock'), 'bo', 'rock');
			expect(!!shown(done, 'ana')).toBe(seen === 'players');
			expect(shown(done, 'cy')).toBeUndefined();
			expect(hostView(done).secretChoice).toMatchObject({ outcome: { draw: true } });
		}
	});

	it('tells only the Storyteller what it decides', () => {
		const r = start(room(), RULE, { stakes: { seatId: 's1', savedBy: 'maddog' } });
		expect(hostView(r).secretChoice?.stakes).toEqual({ seatId: 's1', savedBy: 'maddog' });
		expect(JSON.stringify([shown(r, 'ana'), shown(r, 'cy'), townView(r)])).not.toContain('maddog');
	});

	it('takes a choice only from its own player, for the round being played', () => {
		const r = start(room());
		expect(pick(r, 'cy', 'rock')).toBe(r);
		expect(pick(r, 'watcher', 'rock')).toBe(r);
		expect(pick(r, 'ana', 'lava')).toBe(r);
		expect(pick(r, 'ana', 'rock', 2)).toBe(r);
		const forBo = { type: 'secret-pick-for', id: 'c1', round: 1, chooser: 's2', pick: 'rock' };
		expect(send(r, 'ana', forBo as ClientMessage)).toBe(r);
		expect(send(r, 'ana', { type: 'secret-winner', id: 'c1', winners: ['s1'] })).toBe(r);
		expect(send(r, 'ana', { type: 'close-secret-choice', id: 'c1' })).toBe(r);
		const handed = send(r, STORYTELLER, forBo as ClientMessage);
		expect(hostView(handed).secretChoice?.ready).toEqual(['s2']);
	});

	it('lets the Storyteller play, set the winner, play again and close it', () => {
		const r = start(room(), RULE, { choosers: ['s1', 'storyteller'] });
		const mine = { type: 'secret-pick-for', id: 'c1', round: 1, chooser: 'storyteller' } as const;
		const done = pick(send(r, STORYTELLER, { ...mine, pick: 'rock' }), 'ana', 'paper');
		expect(hostView(done).secretChoice?.outcome?.winners).toEqual(['s1']);
		const set = send(r, STORYTELLER, { type: 'secret-winner', id: 'c1', winners: [] });
		expect(shown(set, 'ana')?.outcome).toEqual({ winners: [], draw: true, byHand: true });
		const again = send(done, STORYTELLER, { type: 'secret-again', id: 'c1' });
		expect(shown(again, 'ana')).toMatchObject({ round: 2, ready: [] });
		expect(pick(again, 'ana', 'paper')).toBe(again);
		const closed = send(again, STORYTELLER, { type: 'close-secret-choice', id: 'c1' });
		expect(closed.secretChoice).toBeUndefined();
	});

	it('is not started by a player, nor with a rule no game could have', () => {
		const r = room();
		const message: ClientMessage = {
			...{ type: 'secret-choice', id: 'c1', rule: RULE },
			choosers: ['s1']
		};
		expect(send(r, 'ana', message)).toBe(r);
		for (const bad of [
			null,
			'rock',
			{ ...RULE, options: [RULE.options![0]] },
			{ ...RULE, name: 'x'.repeat(200) },
			{ ...RULE, wins: 'highest' },
			{ ...RULE, run: 'code' }
		])
			expect(start(r, bad)).toBe(r);
		expect(start(r, RULE, { choosers: ['nobody'] })).toBe(r);
	});

	it('is over with its day', () => {
		const r = pick(start(room()), 'ana', 'rock');
		const message = { type: 'publish', gameId: 'g1', state: table() } as const;
		const same = publishTable(r, message, new Set());
		expect(shown(same, 'bo')).toBeDefined();
		const next = publishTable(r, { ...message, state: table(day(2)) }, new Set());
		expect(next.secretChoice).toBeUndefined();
	});
});
