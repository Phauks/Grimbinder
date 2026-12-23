import { describe, expect, it, vi } from 'vitest';
import type { HostView } from '../src/lib/core/sync/room-protocol.ts';
import { BURST, PER_SECOND, tooMany } from './message-limit.ts';
import { openRoom } from './testing/client.ts';

const socket = () => new WebSocketPair()[0];

describe('how fast a device may send to its room', () => {
	it('takes a burst, then only so many a second', () => {
		const said = vi.spyOn(console, 'error').mockImplementation(() => {});
		const ws = socket();
		const taken = (count: number, now: number) =>
			Array.from({ length: count }, () => tooMany(ws, 'player', now)).filter((over) => !over)
				.length;
		expect(taken(BURST + 50, 0)).toBe(BURST);
		expect(taken(50, 1000)).toBe(PER_SECOND);
		// Quiet for a minute, it may send a burst again.
		expect(taken(BURST + 50, 61_000)).toBe(BURST);
		// The loop is logged once, not once a message.
		expect(said).toHaveBeenCalledTimes(1);
		said.mockRestore();
	});

	it('counts each device apart', () => {
		const said = vi.spyOn(console, 'error').mockImplementation(() => {});
		const [looping, other] = [socket(), socket()];
		for (let i = 0; i <= BURST; i++) tooMany(looping, 'player', 0);
		expect(tooMany(looping, 'player', 0)).toBe(true);
		expect(tooMany(other, 'player', 0)).toBe(false);
		said.mockRestore();
	});

	it('ignores a device that floods its room, and listens again once it slows down', async () => {
		const { host } = await openRoom();
		const view = () => host.last('host-view') as unknown as HostView;
		// Not messages the room knows, so only their number counts.
		for (let i = 0; i < BURST + 50; i++) host.sendRaw('{}');
		host.send({ type: 'seating', open: true });
		// Messages are answered in order, so once this one is, the one before was seen and ignored.
		await vi.waitFor(
			() => {
				host.send({ type: 'spectator-messages', allow: false });
				expect(view().spectatorsMuted).toBe(true);
			},
			{ timeout: 10_000, interval: 300 }
		);
		expect(view().seatingOpen).toBeUndefined();
		expect(host.closed).toBeUndefined();
	}, 15_000);
});
