import { describe, expect, it } from 'vitest';
import { CallRoute } from './call-route.svelte.ts';

/** A player's way into the call of room `code`, which runs on someone else's computer. */
function onHost(code: string): CallRoute {
	const route = new CallRoute(code);
	const iceServers = [{ urls: ['turn:relay.example:3478'], username: 'u', credential: 'c' }];
	route.take({ type: 'voice-ice', iceServers, locked: true, computer: { id: 'first' } });
	return route;
}

describe('a yes to a call on someone’s computer', () => {
	it('is asked for first, and lasts in that room', () => {
		const route = onHost('ROOM');
		expect(route.asks).toBe(true);
		route.agree();
		expect(route.asks).toBe(false);
		expect(onHost('ROOM').asks).toBe(false);
		expect(onHost('ROOM2').asks).toBe(true);
	});

	it('is nothing to our own servers', () => {
		const route = onHost('ROOM3');
		route.take({ type: 'voice-ice', iceServers: [] });
		expect(route.asks).toBe(false);
		expect(route.joins).toEqual({});
	});
});

describe('whose computer it is', () => {
	const iceServers = [{ urls: ['turn:relay.example:3478'], username: 'u', credential: 'c' }];
	const moves = (route: CallRoute, id: string, mine?: true) =>
		route.take({
			type: 'voice-ice',
			iceServers,
			locked: true,
			computer: { id, ...(mine && { mine }) }
		});

	it('asks nothing of the person it belongs to', () => {
		const route = new CallRoute('ROOM5');
		moves(route, 'own', true);
		expect(route.asks).toBe(false);
	});

	it('asks once for each person’s', () => {
		const route = new CallRoute('ROOM6');
		moves(route, 'first');
		route.agree();
		moves(route, 'second');
		expect(route.asks).toBe(true);
		route.agree();
		expect(route.asks).toBe(false);
		moves(route, 'first');
		expect(route.asks).toBe(false);
	});

	it('asks again once the Storyteller’s computer is a player’s, and not the other way round', () => {
		const route = new CallRoute('ROOM8');
		const by = (who: string) =>
			route.take({ type: 'voice-ice', iceServers, locked: true, computer: { id: 'pc', by: who } });
		by('storyteller');
		route.agree();
		expect(route.asks).toBe(false);
		by('ann');
		expect(route.asks).toBe(true);
		route.agree();
		by('storyteller');
		expect(route.asks).toBe(false);
	});
});
