import { describe, expect, it } from 'vitest';
import { CallRoute } from './call-route.svelte.ts';

/** A player's way into the call of room `code`, which runs on someone else's computer. */
function onHost(code: string): CallRoute {
	const route = new CallRoute(code);
	const iceServers = [{ urls: ['turn:relay.example:3478'], username: 'u', credential: 'c' }];
	route.take({ type: 'voice-ice', iceServers, locked: true, computer: { id: 'first' } });
	return route;
}

describe('hiding your internet address from someone’s computer', () => {
	it('is off until this person turns it on, and stays so in that room', () => {
		const route = onHost('ROOM');
		expect(route.asks).toBe(true);
		expect(route.hides).toBe(false);
		route.agree(false);
		expect(route.asks).toBe(false);
		expect(route.connection.iceTransportPolicy).toBeUndefined();
		expect(route.joins).not.toHaveProperty('hidden');
		route.agree(true);
		const again = onHost('ROOM');
		expect(again.asks).toBe(false);
		expect(again.connection.iceTransportPolicy).toBe('relay');
		expect(again.joins).toMatchObject({ hidden: true });
	});

	it('changes at any time, and says when this device has to connect again for it', () => {
		const route = onHost('ROOM7');
		route.agree(false);
		expect(route.hide(true)).toBe(true);
		expect(route.connection.iceTransportPolicy).toBe('relay');
		expect(route.hide(true)).toBe(false);
		expect(route.asks).toBe(false);
		expect(route.hide(false)).toBe(true);
		expect(route.connection.iceTransportPolicy).toBeUndefined();
		// On our servers it is kept for the next computer.
		route.take({ type: 'voice-ice', iceServers: [] });
		expect(route.hide(true)).toBe(false);
		expect(route.hides).toBe(true);
	});

	it('is nothing to our own servers', () => {
		const route = onHost('ROOM2');
		route.agree(true);
		route.take({ type: 'voice-ice', iceServers: [] });
		expect(route.connection.iceTransportPolicy).toBeUndefined();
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
		const route = new CallRoute('ROOM3');
		moves(route, 'own', true);
		expect(route.asks).toBe(false);
		route.hide(true);
		expect(route.connection.iceTransportPolicy).toBeUndefined();
	});

	it('asks once for each person’s, with the same choice about the address', () => {
		const route = new CallRoute('ROOM6');
		moves(route, 'first');
		route.agree(true);
		moves(route, 'second');
		expect(route.asks).toBe(true);
		expect(route.hides).toBe(true);
		route.agree(false);
		expect(route.asks).toBe(false);
		moves(route, 'first');
		expect(route.asks).toBe(false);
	});

	it('asks again once the Storyteller’s computer is a player’s, and not the other way round', () => {
		const route = new CallRoute('ROOM8');
		const by = (who: string) =>
			route.take({ type: 'voice-ice', iceServers, locked: true, computer: { id: 'pc', by: who } });
		by('storyteller');
		route.agree(false);
		expect(route.asks).toBe(false);
		by('ann');
		expect(route.asks).toBe(true);
		route.agree(false);
		by('storyteller');
		expect(route.asks).toBe(false);
	});
});
