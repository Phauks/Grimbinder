import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PRO_GRACE_MS } from '../src/lib/core/sync/room-pro.ts';
import type { RoomState } from '../src/lib/core/sync/room.ts';
import { followPro, proPayer, type ProHost } from './room-pro.ts';
import type { Attachment } from './room-sockets.ts';
import { goPro, memberId, newKey, openRoom, RoomPhone, signedIn } from './testing/client.ts';

/** A connected phone: whose it is in the room, and the account signed in on it. */
interface Phone {
	who: Attachment;
	account?: string;
}
const host = (account?: string): Phone => ({ who: { role: 'host', id: 'host' }, account });
const player = (memberId: string, account?: string): Phone => ({
	who: { role: 'player', memberId },
	account
});

/** A room where ann and bob have seats and cat watches, and `paid` have a plan. */
function game(phones: Phone[], paid: string[]) {
	const stored = new Map<string, unknown>();
	const sockets = new Map<Phone, WebSocket>();
	const socketOf = (phone: Phone) => {
		const known = sockets.get(phone);
		if (known) return known;
		const ws = {
			readyState: WebSocket.OPEN,
			deserializeAttachment: () => phone.who
		} as unknown as WebSocket;
		sockets.set(phone, ws);
		return ws;
	};
	const here = { phones };
	const ctx = {
		storage: {
			get: async (key: string) => stored.get(key),
			put: async (key: string, value: unknown) => void stored.set(key, value),
			delete: async (key: string) => stored.delete(key)
		},
		getWebSockets: () => here.phones.map(socketOf),
		getTags: (ws: WebSocket) => {
			const phone = here.phones.find((p) => socketOf(p) === ws);
			return phone?.account ? [`account:${phone.account}`] : [];
		}
	} as unknown as DurableObjectState;
	const room = {
		members: [
			{ memberId: 'ann', name: 'Ann', seatId: 's1' },
			{ memberId: 'bob', name: 'Bob', seatId: 's2' },
			{ memberId: 'cat', name: 'Cat' }
		],
		public: { seats: [{ seatId: 's1' }, { seatId: 's2' }] }
	} as unknown as RoomState;
	const pays = vi.fn(async (account: string) => paid.includes(account));
	const changes: boolean[] = [];
	const look = (going?: Phone) =>
		followPro(
			{ ctx, env: {} } as unknown as ProHost,
			async () => room,
			async (on) => void changes.push(on),
			{ pays, going: going && socketOf(going) }
		);
	return { ctx, here, pays, changes, look, stored, payer: () => proPayer(ctx) };
}

beforeEach(() => void vi.useFakeTimers({ now: 1_000_000 }));
afterEach(() => void vi.useRealTimers());

describe("a room's Pro", () => {
	it('comes with a player who has a plan and a seat', async () => {
		const { look, payer, changes } = game([host(), player('ann'), player('bob', 'b')], ['b']);
		expect(await payer()).toBeUndefined();
		await look();
		expect(await payer()).toBe('b');
		expect(changes).toEqual([true]);
	});

	it("counts the Storyteller's plan, and not a spectator's", async () => {
		const storyteller = game([host('h'), player('ann')], ['h']);
		await storyteller.look();
		expect(await storyteller.payer()).toBe('h');
		const spectator = game([host(), player('cat', 'c')], ['c']);
		await spectator.look();
		expect(await spectator.payer()).toBeUndefined();
		expect(spectator.pays).not.toHaveBeenCalled();
	});

	it('goes on for ten minutes after a phone drops, then ends by itself', async () => {
		const bob = player('bob', 'b');
		const { look, here, payer, changes, stored } = game([host(), bob], ['b']);
		await look();
		await look(bob);
		here.phones = here.phones.filter((phone) => phone !== bob);
		await vi.advanceTimersByTimeAsync(PRO_GRACE_MS - 1);
		expect(await payer()).toBe('b');
		expect(changes).toEqual([true]);
		await vi.advanceTimersByTimeAsync(1);
		expect(await payer()).toBeUndefined();
		expect(changes).toEqual([true, false]);
		expect(stored.has('pro')).toBe(false);
	});

	it('stays when the phone comes back in time', async () => {
		const bob = player('bob', 'b');
		const { look, payer, changes } = game([host(), bob], ['b']);
		await look();
		await look(bob);
		await vi.advanceTimersByTimeAsync(60_000);
		await look();
		await vi.advanceTimersByTimeAsync(2 * PRO_GRACE_MS);
		expect(await payer()).toBe('b');
		expect(changes).toEqual([true]);
	});

	it('passes to another member with a plan at once', async () => {
		const ann = player('ann', 'a');
		const { look, payer, changes } = game([ann, player('bob', 'b')], ['a', 'b']);
		await look();
		expect(await payer()).toBe('a');
		await look(ann);
		expect(await payer()).toBe('b');
		expect(changes).toEqual([true]);
	});

	it('asks an account once in a while, not at every message', async () => {
		const { look, pays } = game([player('ann', 'a')], []);
		for (let i = 0; i < 5; i++) await look();
		expect(pays).toHaveBeenCalledTimes(1);
		await vi.advanceTimersByTimeAsync(5 * 60 * 1000);
		await look();
		expect(pays).toHaveBeenCalledTimes(2);
	});

	it('keeps what it knew when an account does not answer', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		const { look, pays, payer } = game([player('ann', 'a')], ['a']);
		await look();
		pays.mockRejectedValue(new Error('down'));
		await vi.advanceTimersByTimeAsync(5 * 60 * 1000);
		await look();
		expect(await payer()).toBe('a');
	});
});

describe('a room with an account that pays', () => {
	it('tells every phone the game has Pro once its player has a seat, and never whose', async () => {
		vi.useRealTimers();
		const { code, host } = await openRoom();
		const member = await signedIn('pro@example.com');
		await goPro(member);
		const pro = await RoomPhone.connect(code, 'player', newKey(), member);
		const other = await RoomPhone.connect(code, 'player');
		for (const phone of [pro, other]) {
			await phone.until(() => phone.last('player-view'), 'joining');
			phone.sendRaw(JSON.stringify({ type: 'request', name: 'Someone' }));
			phone.sendRaw(JSON.stringify({ type: 'voice-ready' }));
			await phone.until(() => phone.last('voice-view'), 'the call');
			expect(phone.last('voice-view')?.pro).toBeUndefined();
		}
		host.sendRaw(JSON.stringify({ type: 'voice-on', on: true }));
		const seats = [{ seatId: 's1', seatNumber: 1, dead: false }];
		host.sendRaw(JSON.stringify({ type: 'publish', gameId: 'game', state: { seats } }));
		host.sendRaw(JSON.stringify({ type: 'seat', memberId: await memberId(pro.key), seatId: 's1' }));
		for (const phone of [pro, other])
			await phone.until(() => phone.last('voice-view')?.pro === true, 'Pro');
		expect(other.last('voice-view')?.paid).toBe(true);
		expect(JSON.stringify([...other.messages, ...host.messages])).not.toContain(member.id);
	});
});
