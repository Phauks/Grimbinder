import { runDurableObjectAlarm, runInDurableObject } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';
import { GAME_ALERTS_API, type GameAlertState } from '../src/lib/core/sync/game-alerts.ts';
import type { PublicListing } from '../src/lib/core/sync/public-games.ts';
import { tellOfGames, ALERT_QUIET_MS, ALERT_WAIT_MS } from './game-alerts.ts';
import { friendBook } from './friends/routes.ts';
import { liveGameIndex } from './live-games.ts';
import { Device, openRoom, signedIn, testEnv } from './testing/client.ts';

/** Game alerts (plan M173), from a listed room to the devices that asked to hear of it. */
type Person = Device & { id: string };

let people = 0;
async function adult(): Promise<Person> {
	const device = await signedIn(`alerts-${++people}@example.com`, `alerts-${people}`);
	await device.put('/api/account/adult', { adult: true });
	return device;
}

const ANY = { games: [], languages: [], days: [], from: 0, until: 0, zone: 'UTC' };
const endpoint = (who: Person) => `https://fcm.googleapis.com/fcm/send/${who.id}`;

/** Someone who turned alerts on, with a device to hear them on. */
async function listener(alert: object = {}): Promise<Person> {
	const who = await adult();
	const kept = await who.put(GAME_ALERTS_API, { alert: { ...ANY, ...alert } });
	expect(kept.status).toBe(200);
	const keys = {
		p256dh: btoa(String.fromCharCode(4, ...Array.from({ length: 64 }, (_, i) => i)))
			.replaceAll('+', '-')
			.replaceAll('/', '_')
			.replace(/=+$/, ''),
		auth: 'AAECAwQFBgcICQoLDA0ODw'
	};
	const address = { endpoint: endpoint(who), keys };
	const on = await who.put('/api/friends/push', { on: true, kind: 'alerts', address });
	expect(on.status).toBe(200);
	return who;
}

/** When a push last went to their device; undefined for never. */
const pushedAt = async (who: Person) =>
	(await friendBook(testEnv, who.id).pushDevice(endpoint(who), 'alerts')).pushedAt;

const LISTING: PublicListing = {
	name: 'Late town',
	description: '',
	players: 'everyone',
	tags: [],
	language: 'en',
	talk: 'voice'
};

async function listed() {
	const host = await adult();
	const room = await openRoom(host);
	const list = async (listing: PublicListing | null) => {
		room.host.send({ type: 'listing', listing });
		await room.host.until(
			() => (listing === null) === !room.host.last('listing')?.listing,
			'the listing'
		);
	};
	await list(LISTING);
	return { ...room, account: host, list };
}

const index = () => liveGameIndex(testEnv);
/** The alarm, as it rings `later` ms from now. */
const ring = (later = ALERT_WAIT_MS + 1000) =>
	runInDurableObject(index(), (_, state) =>
		tellOfGames(state.storage, testEnv, Date.now() + later)
	);

describe('game alerts', () => {
	it('are kept for their account, given back, and taken off', async () => {
		const who = await adult();
		const get = async () => (await (await who.get(GAME_ALERTS_API)).json()) as GameAlertState;
		expect(await get()).toEqual({ alert: null });
		const alert = { ...ANY, games: ['botc'], languages: ['en'], days: [5], from: 1140, until: 60 };
		await who.put(GAME_ALERTS_API, { alert });
		expect(await get()).toEqual({ alert });
		expect((await (await who.get('/api/account/export')).text()).includes('"gameAlert"')).toBe(
			true
		);
		await who.put(GAME_ALERTS_API, { alert: null });
		expect(await get()).toEqual({ alert: null });
	});

	it('need an account that is 18 or over, and a sound alert', async () => {
		expect((await new Device().put(GAME_ALERTS_API, { alert: ANY })).status).toBe(401);
		const young = await signedIn('alerts-young@example.com');
		expect((await young.put(GAME_ALERTS_API, { alert: ANY })).status).toBe(403);
		const who = await adult();
		expect((await who.put(GAME_ALERTS_API, { alert: { ...ANY, days: [9] } })).status).toBe(400);
	});

	it('go once to those a listed game suits, after a moment', async () => {
		const [any, german, english] = await Promise.all([
			listener(),
			listener({ languages: ['de'] }),
			listener({ languages: ['en'] })
		]);
		const game = await listed();
		await ring(1000);
		expect(await pushedAt(any)).toBeUndefined();
		await ring();
		expect(await pushedAt(any)).toBeDefined();
		expect(await pushedAt(english)).toBeDefined();
		expect(await pushedAt(german)).toBeUndefined();

		// Listed again, the same room is old news, even to someone who asked since.
		const late = await listener();
		await game.list(null);
		await game.list(LISTING);
		await ring();
		expect(await pushedAt(late)).toBeUndefined();
	});

	it('leave an account in peace for a while after one', async () => {
		const who = await listener();
		await listed();
		await ring();
		const first = await pushedAt(who);
		expect(first).toBeDefined();
		await listed();
		await ring(2 * ALERT_WAIT_MS);
		expect(await pushedAt(who)).toBe(first);
		await listed();
		await ring(ALERT_QUIET_MS + 2 * ALERT_WAIT_MS);
		expect(await pushedAt(who)).toBeGreaterThan(first!);
	});

	it('say nothing of a game taken back, nor to its host or someone blocked', async () => {
		const who = await listener();
		const gone = await listed();
		await gone.list(null);
		await ring();
		expect(await pushedAt(who)).toBeUndefined();

		const blocked = await listener();
		const host = await listener();
		await friendBook(testEnv, host.id).block(blocked.id, Date.now());
		await friendBook(testEnv, blocked.id).blockedBy(host.id, true);
		const room = await openRoom(host);
		room.host.send({ type: 'listing', listing: LISTING });
		await room.host.until(() => room.host.last('listing')?.listing, 'the listing');
		await ring();
		expect(await pushedAt(who)).toBeDefined();
		expect(await pushedAt(host)).toBeUndefined();
		expect(await pushedAt(blocked)).toBeUndefined();
	});

	it('ring by themselves', async () => {
		await listed();
		expect(await runDurableObjectAlarm(index())).toBe(true);
	});

	it('go with their account', async () => {
		const who = await listener();
		await who.delete('/api/account');
		expect(await index().alertOf(who.id)).toBeNull();
	});
});
