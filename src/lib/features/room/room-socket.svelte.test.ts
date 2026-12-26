import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { PING_EVERY_MS, PONG_WITHIN_MS, ROOM_PING, ROOM_PONG } from '#lib/core/sync/room-ping.ts';
import type { SessionInfo } from '#lib/core/protocol/account/account-protocol.ts';
import { account } from '#lib/features/account/account.svelte.ts';
import { RoomSocket } from './room-socket.svelte.ts';

const session = (id: string | undefined) =>
	({ user: id ? { id } : null, delivery: 'email' }) as unknown as SessionInfo;

/** A connection that says nothing by itself, even that it closed. */
class QuietSocket {
	static readonly CONNECTING = 0;
	static readonly OPEN = 1;
	static readonly all: QuietSocket[] = [];
	readyState = 0;
	/** Answers a ping, as a working connection to today's server does. */
	answers = false;
	sent: string[] = [];
	onopen?: () => void;
	onmessage?: (event: { data: string }) => void;
	onclose?: () => void;
	constructor() {
		QuietSocket.all.push(this);
	}
	open(): void {
		this.readyState = 1;
		this.onopen?.();
	}
	says(data: string): void {
		this.onmessage?.({ data });
	}
	send(text: string): void {
		this.sent.push(text);
		if (this.answers && text === ROOM_PING) this.says(ROOM_PONG);
	}
	close(): void {
		this.readyState = 2;
	}
	get pings(): number {
		return this.sent.filter((text) => text === ROOM_PING).length;
	}
}

let room: RoomSocket;
let opened: number;
beforeEach(() => {
	vi.useFakeTimers({ now: 1_000_000 });
	vi.stubGlobal('WebSocket', QuietSocket);
	QuietSocket.all.length = 0;
	opened = 0;
	room = new RoomSocket(
		'ABCD',
		{ type: 'hello', role: 'player', key: 'k', protocol: 1 },
		() => {},
		() => opened++
	);
	QuietSocket.all[0].open();
	QuietSocket.all[0].says(JSON.stringify({ type: 'player-view' }));
});
afterEach(() => {
	room.stop();
	vi.unstubAllGlobals();
	vi.useRealTimers();
});
const [first, last] = [() => QuietSocket.all[0], () => QuietSocket.all.at(-1)!];

it('replaces a connection that died without closing', () => {
	first().answers = true;
	vi.advanceTimersByTime(PING_EVERY_MS);
	expect(first().pings).toBeGreaterThan(0);
	expect(room.status).toBe('open');
	first().answers = false;
	vi.advanceTimersByTime(PING_EVERY_MS + PONG_WITHIN_MS + 1_000);
	expect(QuietSocket.all).toHaveLength(2);
	expect(room.status).toBe('offline');
	last().open();
	expect(opened).toBe(2);
	expect(last().sent[0]).toContain('hello');
});

it('keeps a connection that answers, and one to a server that never does', () => {
	first().answers = true;
	vi.advanceTimersByTime(PING_EVERY_MS * 5);
	expect(QuietSocket.all).toHaveLength(1);

	room.stop();
	room = new RoomSocket('ABCD', { type: 'hello', role: 'player', key: 'k', protocol: 1 }, () => {});
	last().open();
	vi.advanceTimersByTime(PING_EVERY_MS * 5);
	expect(last().pings).toBeGreaterThan(0);
	expect(QuietSocket.all).toHaveLength(2);
});

it('connects again once someone signs in, so the room knows whose device it is', async () => {
	await account.checked();
	account.signedIn(session('ada'));
	expect(QuietSocket.all).toHaveLength(2);
	expect(first().readyState).toBe(2);
	// The old connection closing changes nothing.
	first().onclose?.();
	last().open();
	expect(last().sent[0]).toContain('hello');
	expect(opened).toBe(2);
	// The same account again, or signing out, leaves it.
	await account.checked();
	account.signedIn(session('ada'));
	account.changed(session(undefined));
	expect(QuietSocket.all).toHaveLength(2);
});

it('tells how long the room takes to answer, until it is cut off', () => {
	expect(room.roundTrip).toBeUndefined();
	dispatchEvent(new Event('online'));
	vi.advanceTimersByTime(80);
	first().says(ROOM_PONG);
	expect(room.roundTrip).toBe(80);
	first().readyState = 3;
	first().onclose?.();
	expect(room.roundTrip).toBeUndefined();
});

it('asks as soon as the network changes, or something is sent after a silence', () => {
	first().answers = true;
	vi.advanceTimersByTime(PONG_WITHIN_MS);
	const before = first().pings;
	dispatchEvent(new Event('online'));
	expect(first().pings).toBe(before + 1);
	room.send({ type: 'leave' });
	expect(first().pings).toBe(before + 1);
	vi.advanceTimersByTime(PONG_WITHIN_MS + 1_000);
	room.send({ type: 'leave' });
	expect(first().pings).toBe(before + 2);
});

it('gives a device that slept a second look before it connects again', () => {
	first().says(ROOM_PONG);
	dispatchEvent(new Event('online'));
	vi.setSystemTime(Date.now() + 60_000);
	vi.advanceTimersByTime(1_000);
	expect(QuietSocket.all).toHaveLength(1);
	expect(first().pings).toBe(2);
	vi.setSystemTime(Date.now() + 60_000);
	vi.advanceTimersByTime(2_000);
	expect(QuietSocket.all).toHaveLength(2);
});

it('says nothing to the room until what comes before is answered, and never after a no', async () => {
	const joining = (before: () => Promise<boolean>) =>
		new RoomSocket(
			'ABCD',
			{ type: 'hello', role: 'player', key: 'k', protocol: 1 },
			() => {},
			undefined,
			undefined,
			before
		);
	const connections = QuietSocket.all.length;
	let answer!: (yes: boolean) => void;
	const yes = joining(() => new Promise((resolve) => (answer = resolve)));
	// Back from reading the Terms in another tab.
	document.dispatchEvent(new Event('visibilitychange'));
	dispatchEvent(new Event('online'));
	const waited = QuietSocket.all.slice(connections).filter((s) => s.sent.length);
	expect(waited).toHaveLength(0);
	expect(yes.status).toBe('connecting');
	const before = QuietSocket.all.length;
	answer(true);
	await vi.advanceTimersByTimeAsync(0);
	expect(QuietSocket.all).toHaveLength(before + 1);
	yes.stop();

	const no = joining(() => Promise.resolve(false));
	await vi.advanceTimersByTimeAsync(0);
	dispatchEvent(new Event('online'));
	expect(QuietSocket.all).toHaveLength(before + 1);
	expect(no).toMatchObject({ status: 'refused', refusedReason: 'terms' });
	no.stop();
});
