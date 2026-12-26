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

describe('whose computer it is', () => {
	const iceServers = [{ urls: ['turn:relay.example:3478'], username: 'u', credential: 'c' }];
	const moves = (route: CallRoute, id: string, lent?: true) =>
		route.take({
			type: 'voice-ice',
			iceServers,
			locked: true,
			computer: { id, ...(lent && { lent }) }
		});

	it('asks nothing of the person it belongs to', () => {
		const route = new CallRoute('ROOM3', () => true);
		moves(route, 'mine');
		expect(route.asks).toBe(false);
		expect(route.connection.iceTransportPolicy).toBeUndefined();
	});

	it('keeps a player hidden from it once they run the room themselves', () => {
		const player = new CallRoute('ROOM4', () => false);
		moves(player, 'first');
		player.agree(true);
		const next = new CallRoute('ROOM4', () => true);
		moves(next, 'first', true);
		expect(next.asks).toBe(false);
		expect(next.joins).toMatchObject({ hidden: true });
	});

	it('asks whoever runs the room now, who never agreed to it', () => {
		const next = new CallRoute('ROOM5', () => true);
		moves(next, 'first', true);
		expect(next.asks).toBe(true);
	});

	it('asks again for another person’s, with the same choice filled in', () => {
		const player = new CallRoute('ROOM6', () => false);
		moves(player, 'first');
		player.agree(true);
		moves(player, 'second');
		expect(player.asks).toBe(true);
		expect(player.hides).toBe(true);
		player.agree(false);
		expect(player.asks).toBe(false);
		moves(player, 'second');
		expect(player.asks).toBe(false);
	});
});
