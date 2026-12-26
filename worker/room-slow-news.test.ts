import { afterEach, expect, it, vi } from 'vitest';
import type { PushAddresses } from '../src/lib/core/sync/room-push.ts';
import type { RoomState } from '../src/lib/core/sync/room.ts';
import { toBase64Url, type PushAddress } from '../src/lib/core/sync/web-push.ts';
import { WROTE_EVERY_MS } from '../src/lib/core/sync/slow-news.ts';
import { tellSlowNews, tellWritten } from './room-slow-news.ts';
import { memberId, testEnv } from './testing/client.ts';
import { inRoom, slowRoom } from './testing/slow-room.ts';

afterEach(() => vi.restoreAllMocks());

async function address(name: string): Promise<PushAddress> {
	const pair = (await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, [
		'deriveBits'
	])) as CryptoKeyPair;
	const point = (await crypto.subtle.exportKey('raw', pair.publicKey)) as ArrayBuffer;
	return {
		endpoint: `https://fcm.googleapis.com/fcm/send/${name}`,
		keys: { p256dh: toBase64Url(new Uint8Array(point)), auth: 'AAECAwQFBgcICQoLDA0ODw' }
	};
}

it('tells the devices that asked for a slow game’s news and aren’t showing the app', async () => {
	const { code, host, phones } = await slowRoom({ kind: 'day', number: 1 });
	host.send({ type: 'push', slow: true, address: await address('host') });
	for (const [i, phone] of phones.entries()) {
		// In this order, so a room that has the address has heard both.
		phone.send({ type: 'showing', on: i === 1 });
		phone.send({ type: 'push', slow: true, address: await address(`phone-${i}`) });
	}
	const kept = () => inRoom(code, (storage) => storage.get<PushAddresses>('slow-push'));
	await vi.waitFor(async () =>
		expect(Object.keys((await kept()) ?? {})).toHaveLength(phones.length + 1)
	);

	const pushed: string[] = [];
	vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
		pushed.push(String(url).split('/').at(-1)!);
		// The push service no longer knows the first player's device.
		return new Response(null, { status: String(url).endsWith('phone-0') ? 410 : 201 });
	});
	const tell = (change: (room: RoomState) => RoomState) =>
		inRoom(code, async (storage, ctx) => {
			const room = (await storage.get<RoomState>('room'))!;
			await tellSlowNews(ctx, { ...testEnv, OTHER_SITES: undefined }, room, change(room));
		});
	await tell((room) => ({ ...room, stage: { ...room.stage!, number: 2 } }));
	expect(pushed).toContain('phone-0');
	expect(pushed).not.toContain('phone-1');
	expect(pushed).not.toContain('host');
	expect(Object.keys((await kept())!)).toHaveLength(phones.length);

	pushed.length = 0;
	const over = (room: RoomState) => ({ ...room, stage: { ...room.stage!, over: true as const } });
	await tell(over);
	expect(pushed).toEqual(['host']);
	host.send({ type: 'showing', on: true });
	host.send({ type: 'push', slow: true });
	await vi.waitFor(async () => expect(await kept()).not.toHaveProperty('storyteller'));
	pushed.length = 0;
	await tell(over);
	expect(pushed).toEqual([]);
});

it('says at most once an hour that someone wrote privately, and never for someone blocked', async () => {
	const { code, phones } = await slowRoom({ kind: 'day', number: 1 });
	const [ana, bo, dan] = await Promise.all(phones.map((phone) => memberId(phone.key)));
	phones[1].send({ type: 'push', slow: true, address: await address('bo') });
	phones[1].sendRaw(JSON.stringify({ type: 'voice-chat-blocks', people: [dan] }));
	await vi.waitFor(async () => {
		expect(await inRoom(code, (storage) => storage.get('slow-push'))).toHaveProperty(bo);
		expect(await inRoom(code, (storage) => storage.get('chat-blocks'))).toBeDefined();
	});
	const pushed = vi
		.spyOn(globalThis, 'fetch')
		.mockImplementation(async () => new Response(null, { status: 201 }));
	const clock = vi.spyOn(Date, 'now');
	const start = Date.now();
	const wrote = async (from: string, after: number) => {
		pushed.mockClear();
		clock.mockReturnValue(start + after);
		await inRoom(code, async (storage, ctx) => {
			const room = (await storage.get<RoomState>('room'))!;
			await tellWritten(ctx, { ...testEnv, OTHER_SITES: undefined }, room, { to: bo, from });
		});
		return pushed.mock.calls.length;
	};
	expect(await wrote(dan, 0)).toBe(0);
	expect(await wrote(ana, 0)).toBe(1);
	expect(await wrote(ana, WROTE_EVERY_MS - 1)).toBe(0);
	expect(await wrote(ana, WROTE_EVERY_MS)).toBe(1);
});
