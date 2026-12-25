import { describe, expect, it } from 'vitest';
import { CallRoute } from './call-route.svelte.ts';

/** A player's way into the call of room `code`, which runs on the Storyteller's computer. */
function onHost(code: string): CallRoute {
	const route = new CallRoute(code, () => false);
	const iceServers = [{ urls: ['turn:relay.example:3478'], username: 'u', credential: 'c' }];
	route.take({ type: 'voice-ice', iceServers, locked: true });
	return route;
}

describe('hiding your internet address from the Storyteller’s computer', () => {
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

	it('is nothing to our own servers', () => {
		const route = onHost('ROOM2');
		route.agree(true);
		route.take({ type: 'voice-ice', iceServers: [] });
		expect(route.connection.iceTransportPolicy).toBeUndefined();
		expect(route.joins).toEqual({});
	});
});
