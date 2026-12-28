import { afterEach, describe, expect, it } from 'vitest';
import {
	MAINTENANCE_HEADER,
	MAINTENANCE_KEY,
	MAINTENANCE_OVER,
	readMaintenance,
	type Maintenance,
	type MaintenanceRequest
} from '../src/lib/core/maintenance/maintenance.ts';
import {
	ADMIN_ACT_API,
	ADMIN_LOG_API,
	type AdminLog,
	type SiteAction
} from '../src/lib/core/protocol/admin/act-protocol.ts';
import { sha256Hex } from '../src/lib/core/codes/hash.ts';
import {
	ADMIN_EMAIL,
	Device,
	newKey,
	openRoom,
	RoomPhone,
	signedIn,
	testEnv
} from './testing/client.ts';

const now: MaintenanceRequest = {
	starts: 0,
	takes: 45,
	games: 'finish',
	message: 'Moving house'
};

let admin: ReturnType<typeof signedIn> | undefined;
const theAdmin = () => (admin ??= signedIn(ADMIN_EMAIL));
async function ask(action: SiteAction, maintenance?: MaintenanceRequest): Promise<Response> {
	const answer = await (await theAdmin()).post(ADMIN_ACT_API, { action, maintenance });
	expect(answer.status).toBe(200);
	return answer;
}

const told = (answer: Response) => readMaintenance(answer.headers.get(MAINTENANCE_HEADER));
const newRoom = async (device: Device) =>
	device.post('/api/rooms', { hostKeyHash: await sha256Hex(newKey()) });

afterEach(async () => void (await ask('maintenance-off')));

describe('a site closed for maintenance', () => {
	it('refuses everyone but admins, and says why on every answer', async () => {
		const player = await signedIn('closed-out@example.com');
		await ask('maintenance-on', now);

		const refused = await newRoom(player);
		expect(refused.status).toBe(503);
		expect(Number(refused.headers.get('Retry-After'))).toBeGreaterThan(44 * 60);
		expect(told(refused)).toMatchObject({ startsIn: 0, games: 'finish', message: 'Moving house' });
		expect((await player.get('/api/account/export')).status).toBe(503);

		// How the app hears of it as it opens, and how an admin still gets in.
		const session = await player.get('/api/auth/session');
		expect(session.status).toBe(200);
		expect(told(session)?.message).toBe('Moving house');
		expect((await newRoom(await theAdmin())).status).toBe(200);

		await ask('maintenance-off');
		const open = await newRoom(player);
		expect([open.status, open.headers.has(MAINTENANCE_HEADER)]).toEqual([200, false]);
	});

	it('is announced before it starts, while everything still works', async () => {
		await ask('maintenance-on', { ...now, starts: 15 });
		const answer = await newRoom(new Device());
		expect(answer.status).toBe(200);
		const { startsIn, startsAt, backAt } = told(answer)!;
		expect(startsIn).toBeGreaterThan(14 * 60_000);
		expect(backAt! - startsAt).toBe(45 * 60_000);
	});

	it('can be scheduled for a date and time, and moved until then', async () => {
		const DAY = 24 * 60 * 60_000;
		const at = Date.now() + 3 * DAY;
		await ask('maintenance-on', { ...now, starts: { at } });
		const answer = await newRoom(new Device());
		expect([answer.status, told(answer)?.startsAt]).toEqual([200, at]);
		const moved = { ...now, starts: { at: at + DAY }, takes: 'keep' } as const;
		expect(told(await ask('maintenance-change', moved))).toMatchObject({
			startsAt: at + DAY,
			backAt: at + DAY + 45 * 60_000
		});
	});

	it('is closed by a word written by hand in Cloudflare', async () => {
		await testEnv.SITE!.put(MAINTENANCE_KEY, 'on');
		expect((await newRoom(new Device())).status).toBe(503);
	});
});

describe('online games already going', () => {
	const heard = (phone: RoomPhone) =>
		phone.last('maintenance')?.maintenance as Maintenance | null | undefined;

	it('finish: the room hears of it and lets its people back in', async () => {
		const { code, host } = await openRoom();
		await ask('maintenance-on', now);
		await host.until(() => heard(host));
		const player = await RoomPhone.connect(code, 'player');
		await player.until(() => player.last('player-view'));
		await ask('maintenance-off');
		await host.until(() => heard(host) === null);
		expect(host.closed).toBeUndefined();
	});

	it('wait: the room hangs up, and is as it was once the site is back', async () => {
		const { code, host } = await openRoom();
		await ask('maintenance-on', { ...now, games: 'pause' });
		await host.until(() => host.closed);
		expect(heard(host)?.games).toBe('pause');
		expect(host.closed?.code).toBe(4503);
		const back = () => new Device().get(`/api/room/${code}`, { Upgrade: 'websocket' });
		expect((await back()).status).toBe(503);
		await ask('maintenance-off');
		const again = await RoomPhone.connect(code, 'host', host.key);
		await again.until(() => again.last('host-view'));
	});
});

it('is an admin’s alone to turn on, and is in the admin log', async () => {
	const visitor = new Device();
	const request = { action: 'maintenance-on', maintenance: now };
	expect((await visitor.post(ADMIN_ACT_API, request)).status).toBe(404);
	expect(
		(await (await theAdmin()).post(ADMIN_ACT_API, { ...request, maintenance: {} })).status
	).toBe(400);
	expect((await newRoom(visitor)).status).toBe(200);

	expect(told(await ask('maintenance-on', now))?.message).toBe('Moving house');
	expect((await ask('maintenance-off')).headers.get(MAINTENANCE_HEADER)).toBe(MAINTENANCE_OVER);
	const { lines } = (await (await (await theAdmin()).post(ADMIN_LOG_API)).json()) as AdminLog;
	const ours = lines.filter(({ reason }) => reason === 'Moving house');
	expect(ours[0]).toMatchObject({ action: 'maintenance-on', admin: (await theAdmin()).id });
});
