import { describe, expect, it } from 'vitest';
import {
	lockBox,
	movePath,
	openBox,
	ticketOf,
	type MoveClaim
} from '../src/lib/core/sync/room-move.ts';
import type { PlayerView } from '../src/lib/core/sync/room-protocol.ts';
import { Device, memberId, newKey, openRoom, RoomPhone } from './testing/client.ts';

const BROWSER = '1'.repeat(32);
const APP = '2'.repeat(32);
const SECRET = 'ab'.repeat(32);

const view = (phone: RoomPhone) => phone.last('player-view') as unknown as PlayerView | undefined;
const claim = (code: string, body: MoveClaim, device = new Device()) =>
	device.post(movePath(code), body);

const join = (code: string, key: string, place: string, role: 'host' | 'player' = 'player') =>
	RoomPhone.connect(code, role, key, new Device(), { place });

/** Answers the room's next question with `text`, locked as the side being left does it. */
async function answer(code: string, phone: RoomPhone, text: string, secret = SECRET) {
	const asked = await phone.until(() => phone.last('move-asked'), 'the question');
	const box = await lockBox(text, secret, (asked.nonce as string | undefined) ?? '');
	return new Device().fetch(movePath(code, asked.id as string), {
		method: 'PUT',
		raw: box.slice() as Uint8Array<ArrayBuffer>
	});
}

async function named(code: string, key: string, place = BROWSER) {
	const phone = await join(code, key, place);
	phone.send({ type: 'request', name: 'Ada' });
	await phone.until(() => view(phone)?.me.name, 'a name');
	return phone;
}

async function toApp(code: string, from: RoomPhone, text = 'notes') {
	const ticket = await ticketOf(SECRET);
	from.send({ type: 'move-offer', ticket });
	const [moved] = await Promise.all([
		claim(code, { place: APP, ticket }),
		answer(code, from, text)
	]);
	return moved;
}

describe('going on in our app', () => {
	it('gives the app the box, and lets only the app in from then on', async () => {
		const { code, host } = await openRoom();
		const key = newKey();
		const browser = await named(code, key);
		const moved = await toApp(code, browser, 'my notes');
		expect(moved.status).toBe(200);
		expect(moved.headers.get('Cache-Control')).toBe('no-store');
		expect(await openBox(await moved.arrayBuffer(), SECRET)).toBe('my notes');
		await browser.until(() => browser.closed, 'being let go');
		expect(browser.last('refused')?.reason).toBe('moved');

		const app = await join(code, key, APP);
		await app.until(() => view(app)?.me.name === 'Ada', 'the same person');
		const members = (host.last('host-view') as unknown as { members: unknown[] }).members;
		expect(members).toHaveLength(1);

		const back = await join(code, key, BROWSER);
		await back.until(() => back.closed, 'being turned away');
		expect(back.last('refused')?.reason).toBe('moved');
		const old = await RoomPhone.connect(code, 'player', key);
		await old.until(() => old.closed, 'being turned away');
		expect(app.closed).toBeUndefined();
	});

	it('says which game a link is for before anyone goes on, and leaves the link as it was', async () => {
		const { code } = await openRoom();
		const browser = await named(code, newKey());
		const ticket = await ticketOf(SECRET);
		const look = (by: string) => new Device().post(movePath(code), { ticket: by, look: true });
		browser.send({ type: 'move-offer', ticket });
		browser.send({ type: 'request', name: 'Bea' });
		await browser.until(() => view(browser)?.me.name === 'Bea', 'the new name');
		for (let twice = 0; twice < 2; twice++) {
			const about = await look(ticket);
			expect(about.headers.get('Cache-Control')).toBe('no-store');
			expect(await about.json()).toEqual({ you: 'Bea' });
		}
		expect(browser.last('move-asked')).toBeUndefined();
		expect((await look('ef'.repeat(24))).status).toBe(404);
		expect((await toApp(code, browser)).status).toBe(200);
		expect((await look(ticket)).status).toBe(404);
	});

	it('takes the Storyteller, and the seat they play in on the same device', async () => {
		const { code, host } = await openRoom();
		const key = newKey();
		const seat = await named(code, key);
		const ticket = await ticketOf(SECRET);
		for (const phone of [host, seat]) phone.send({ type: 'move-offer', ticket });
		// Answered after the offer, so the room has both by now.
		seat.send({ type: 'request', name: 'Bea' });
		await seat.until(() => view(seat)?.me.name === 'Bea', 'the new name');
		const [moved] = await Promise.all([
			claim(code, { place: APP, ticket }),
			// Both are the same page, so either brings everything.
			Promise.any([host, seat].map((phone) => answer(code, phone, 'the game')))
		]);
		expect(moved.status).toBe(200);
		await Promise.all([host, seat].map((p) => p.until(() => p.closed, 'being let go')));
		const app = await join(code, host.key, APP, 'host');
		await app.until(() => app.last('host-view'));
	});

	it('works once, and only with the ticket', async () => {
		const { code } = await openRoom();
		const browser = await named(code, newKey());
		expect((await claim(code, { place: APP, ticket: await ticketOf('cd') })).status).toBe(404);
		expect((await toApp(code, browser)).status).toBe(200);
		const again = await claim(code, { place: APP, ticket: await ticketOf(SECRET) });
		expect(again.status).toBe(404);
	});

	it('leaves everyone else where they are', async () => {
		const { code, host } = await openRoom();
		const other = await named(code, newKey());
		await toApp(code, await named(code, newKey()));
		expect(other.closed).toBeUndefined();
		expect(host.closed).toBeUndefined();
		expect(other.last('move-asked')).toBeUndefined();
	});

	it('takes no box it never asked for, and no nonsense', async () => {
		const { code } = await openRoom();
		const device = new Device();
		const put = await device.put(movePath(code, crypto.randomUUID()), 'x');
		expect(put.status).toBe(404);
		expect((await claim(code, { place: 'here' })).status).toBe(400);
		expect((await claim(code, { place: APP })).status).toBe(400);
		expect((await device.get(movePath(code))).status).toBe(405);
	});
});

describe('coming back', () => {
	const NONCE = '9'.repeat(32);

	it('asks the app for what changed there', async () => {
		const { code } = await openRoom();
		const key = newKey();
		await toApp(code, await named(code, key));
		const app = await join(code, key, APP);
		await app.until(() => view(app));
		const [back] = await Promise.all([
			claim(code, { place: BROWSER, keys: [key], nonce: NONCE }),
			answer(code, app, 'newer notes', 'back')
		]);
		expect(await openBox(await back.arrayBuffer(), 'back', NONCE)).toBe('newer notes');
		await app.until(() => app.closed, 'being let go');
		const browser = await join(code, key, BROWSER);
		await browser.until(() => view(browser)?.me.name === 'Ada');
	});

	it('gives a player their place though the app is closed, and asks a Storyteller first', async () => {
		const { code, host } = await openRoom();
		const key = newKey();
		const seat = await named(code, key);
		await toApp(code, seat);
		const mine = await claim(code, { place: BROWSER, keys: [key], nonce: NONCE });
		expect(mine.status).toBe(204);

		await toApp(code, host);
		await host.until(() => host.closed);
		const ask = { place: BROWSER, keys: [host.key], nonce: NONCE };
		expect((await claim(code, ask)).status).toBe(409);
		const early = await join(code, host.key, BROWSER, 'host');
		await early.until(() => early.closed, 'being turned away');
		expect((await claim(code, { ...ask, anyway: true })).status).toBe(204);
		const now = await join(code, host.key, BROWSER, 'host');
		await now.until(() => now.last('host-view'));
	});

	it('is for people in the room, by their own keys', async () => {
		const { code } = await openRoom();
		const seat = newKey();
		await named(code, seat);
		const stranger = await claim(code, { place: APP, keys: [newKey()], nonce: NONCE });
		expect(stranger.status).toBe(404);
		// A member's id is no secret: others see it.
		const byId = await claim(code, { place: APP, keys: [await memberId(seat)], nonce: NONCE });
		expect(byId.status).toBe(404);
	});
});
