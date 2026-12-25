import { afterEach, describe, expect, it, vi } from 'vitest';
import {
	ACCOUNT_HEADER,
	MAX_DEVICE_ACCOUNTS,
	MAX_SESSION_MS,
	PRIVACY_VERSION,
	SESSION_COOKIE,
	SESSION_IDLE_MS,
	SHORT_SESSION_IDLE_MS,
	type DeviceAccounts,
	type SessionInfo,
	type SignOutRequest
} from '../../src/lib/core/protocol/account/account-protocol.ts';
import { ADMIN_EMAIL, Device, FIRST_PASSWORD, goPro, signedIn } from '../testing/client.ts';
import { sha256Hex } from '../../src/lib/core/codes/hash.ts';

/** Moves the server's clock on; stored times and ages follow it. */
function later(ms: number): void {
	vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + ms });
}
afterEach(() => vi.useRealTimers());

/** One device with these accounts added in turn; the last is the one in use. */
async function holding(...emails: string[]): Promise<{ device: Device; ids: string[] }> {
	const device = new Device();
	const ids: string[] = [];
	for (const email of emails) ids.push(await device.signIn(email));
	return { device, ids };
}

async function change(device: Device, path: string, body: unknown): Promise<Response> {
	const answer = await device.post(path, body);
	device.keepCookie(answer);
	return answer;
}
const switchTo = (device: Device, id: string) => change(device, '/api/auth/switch', { id });
const signOut = async (device: Device, body: SignOutRequest = {}) =>
	(await (await change(device, '/api/auth/sign-out', body)).json()) as SessionInfo;

async function accounts(device: Device) {
	const answer = await device.get('/api/auth/accounts');
	device.keepCookie(answer);
	return ((await answer.json()) as DeviceAccounts).accounts;
}
const listed = async (device: Device) =>
	(await accounts(device)).map(({ id, inUse }) => (inUse ? `${id} in use` : id));
const devicesOf = async (device: Device) =>
	((await (await device.get('/api/account/sessions')).json()) as { sessions: unknown[] }).sessions;

describe('several accounts on one device', () => {
	it('keeps the account in use when another is added, and lists both', async () => {
		const { device, ids } = await holding('add-one@example.com', 'add-two@example.com');
		expect((await device.session()).user?.id).toBe(ids[1]);
		expect((await device.session()).others).toBe(1);
		expect(await listed(device)).toEqual([`${ids[1]} in use`, ids[0]]);
	});

	it('says who each is: an admin, and with Pro or not', async () => {
		const device = new Device();
		await device.signIn('pro-row@example.com');
		await goPro(device);
		await device.signIn(ADMIN_EMAIL);
		expect(await accounts(device)).toMatchObject([
			{ email: ADMIN_EMAIL, admin: true, pro: false, inUse: true },
			{ email: 'pro-row@example.com', admin: false, pro: true, inUse: false }
		]);
	});

	it('switches back and forth without signing in again', async () => {
		const { device, ids } = await holding('swap-one@example.com', 'swap-two@example.com');
		const answer = await switchTo(device, ids[0]);
		expect(((await answer.json()) as SessionInfo).user?.id).toBe(ids[0]);
		expect((await device.session()).user?.id).toBe(ids[0]);
		expect(await listed(device)).toEqual([`${ids[0]} in use`, ids[1]]);
		await switchTo(device, ids[1]);
		expect((await device.session()).user?.id).toBe(ids[1]);
		expect(await devicesOf(device)).toHaveLength(1);
	});

	it('hides every sign-in from page scripts, and waiting ones from the rest of the server', async () => {
		const { device, ids } = await holding('hide-one@example.com', 'hide-two@example.com');
		const set = (await device.post('/api/auth/switch', { id: ids[0] })).headers.getSetCookie();
		for (const cookie of set) {
			expect(cookie).toContain('; HttpOnly; Secure; SameSite=Lax');
			const inUse = cookie.startsWith(`${SESSION_COOKIE}=`);
			expect(cookie).toContain(inUse ? '; Path=/api;' : '; Path=/api/auth;');
		}
	});

	it('switches only to an account signed in here', async () => {
		const other = await signedIn('elsewhere@example.com');
		const { device, ids } = await holding('only-here@example.com');
		expect((await switchTo(device, other.id)).status).toBe(410);
		expect((await device.session()).user?.id).toBe(ids[0]);
	});

	it("won't switch for another site's page", async () => {
		const { device, ids } = await holding('csrf-one@example.com', 'csrf-two@example.com');
		const from = { Origin: 'https://elsewhere.example' };
		const answer = await device.post('/api/auth/switch', { id: ids[0] }, from);
		expect(answer.status).toBe(403);
	});

	it('holds only so many', async () => {
		const emails = Array.from({ length: MAX_DEVICE_ACCOUNTS }, (_, i) => `full-${i}@example.com`);
		const { device, ids } = await holding(...emails);
		const code = await device.askCode('full-more@example.com');
		const more = {
			email: 'full-more@example.com',
			code,
			password: FIRST_PASSWORD,
			acceptPrivacy: PRIVACY_VERSION
		};
		expect((await device.post('/api/auth/verify', more)).status).toBe(409);
		await signOut(device, { id: ids[0] });
		// The code still works: it wasn't used up by being refused.
		expect((await change(device, '/api/auth/verify', more)).status).toBe(200);
		expect(await listed(device)).toHaveLength(MAX_DEVICE_ACCOUNTS);
	});

	it('holds an account once, however often it is signed in to', async () => {
		const { device, ids } = await holding(
			'once-a@example.com',
			'once-b@example.com',
			'once-a@example.com'
		);
		expect(await listed(device)).toEqual([`${ids[0]} in use`, ids[1]]);
		expect(await devicesOf(device)).toHaveLength(1);
		await device.signIn('once-a@example.com');
		expect(await devicesOf(device)).toHaveLength(1);
	});

	it('answers as signed out to a page that is still on another account', async () => {
		const { device, ids } = await holding('tab-one@example.com', 'tab-two@example.com');
		const as = (id: string) => device.get('/api/account/sessions', { [ACCOUNT_HEADER]: id });
		expect((await as(ids[0])).status).toBe(401);
		expect((await as(ids[1])).status).toBe(200);
	});
});

describe('signing out with several accounts on a device', () => {
	it('of the one in use, moves to the next', async () => {
		const { device, ids } = await holding('next-a@example.com', 'next-b@example.com');
		expect((await signOut(device)).user?.id).toBe(ids[0]);
		expect(await listed(device)).toEqual([`${ids[0]} in use`]);
	});

	it('of a waiting one, ends it and stays', async () => {
		const { device, ids } = await holding('drop-a@example.com', 'drop-b@example.com');
		const kept = device.cookie;
		expect((await signOut(device, { id: ids[0] })).user?.id).toBe(ids[1]);
		expect(await listed(device)).toEqual([`${ids[1]} in use`]);
		// The old cookie is worth nothing now.
		device.cookie = kept;
		expect((await switchTo(device, ids[0])).status).toBe(410);
	});

	it('of all, ends every one', async () => {
		const { device, ids } = await holding('all-a@example.com', 'all-b@example.com');
		const kept = device.cookie;
		expect((await signOut(device, { all: true })).user).toBeNull();
		expect(device.cookie).toBeUndefined();
		device.cookie = kept;
		expect((await device.session()).user).toBeNull();
		expect((await switchTo(device, ids[0])).status).toBe(410);
	});

	it('elsewhere, drops it from the list here', async () => {
		const { device, ids } = await holding('far-a@example.com', 'far-b@example.com');
		const far = await signedIn('far-a@example.com');
		await far.post('/api/account/sessions/others');
		expect(await listed(device)).toEqual([`${ids[1]} in use`]);
		expect((await device.session()).others).toBe(0);
	});
});

describe('how long a waiting account stays signed in', () => {
	it('ends after its days unused, and looking at the list is no use', async () => {
		const { device, ids } = await holding('idle-a@example.com', 'idle-b@example.com');
		later(SESSION_IDLE_MS - 1000);
		await device.session();
		expect(await listed(device)).toEqual([`${ids[1]} in use`, ids[0]]);
		later(2000);
		expect(await listed(device)).toEqual([`${ids[1]} in use`]);
	});

	it('keeps its own year, which switching does not start again', async () => {
		const { device, ids } = await holding('year-a@example.com');
		const half = MAX_SESSION_MS / 2 - 1000;
		for (let i = 0; i < 3; i++) {
			later(half / 3);
			await device.session();
		}
		ids.push(await device.signIn('year-b@example.com'));
		for (let i = 0; i < 3; i++) {
			later(half / 3);
			await switchTo(device, ids[0]);
			await switchTo(device, ids[1]);
		}
		later(3000);
		expect((await switchTo(device, ids[0])).status).toBe(410);
		expect((await device.session()).user?.id).toBe(ids[1]);
	});

	it('keeps its own "Keep me signed in"', async () => {
		const device = new Device();
		const shortId = await device.signIn('short@example.com', { remember: false });
		const longId = await device.signIn('long@example.com');
		const inUse = (await switchTo(device, shortId)).headers.getSetCookie()[0];
		expect(inUse).not.toContain('Max-Age');
		await switchTo(device, longId);
		later(SHORT_SESSION_IDLE_MS + 1000);
		expect((await switchTo(device, shortId)).status).toBe(410);
	});

	it('is not confirmed as its owner by switching to it', async () => {
		const { device, ids } = await holding('sure-a@example.com', 'sure-b@example.com');
		later(11 * 60_000);
		await switchTo(device, ids[0]);
		expect((await device.get('/api/account/confirm')).status).toBe(403);
	});
});

describe('a tab that still shows another account', () => {
	const old = (id: string) => ({ [ACCOUNT_HEADER]: id });

	/** B in use, A and C waiting, and a tab that shows A. */
	async function oldTab(name: string) {
		const { device, ids } = await holding(
			`${name}-a@example.com`,
			`${name}-c@example.com`,
			`${name}-b@example.com`
		);
		return { device, a: ids[0], c: ids[1], b: ids[2] };
	}

	it('hears who is in use, and the sign-in stays', async () => {
		const { device, a, b } = await oldTab('old-session');
		const answer = await device.get('/api/auth/session', old(a));
		device.keepCookie(answer);
		expect(((await answer.json()) as SessionInfo).user?.id).toBe(b);
		expect((await device.session()).user?.id).toBe(b);
	});

	it('switches without losing the account in use', async () => {
		const { device, a, b, c } = await oldTab('old-switch');
		device.keepCookie(await device.post('/api/auth/switch', { id: c }, old(a)));
		expect((await listed(device)).toSorted()).toEqual([`${c} in use`, a, b].toSorted());
	});

	it('signs out of the account it names alone', async () => {
		const { device, a, b, c } = await oldTab('old-out');
		device.keepCookie(await device.post('/api/auth/sign-out', { id: a }, old(a)));
		expect((await listed(device)).toSorted()).toEqual([`${b} in use`, c].toSorted());
	});

	it('signs out of all, the one in use on the server too', async () => {
		const { device, a, b } = await oldTab('old-all');
		const elsewhere = new Device();
		await elsewhere.signIn('old-all-b@example.com');
		expect(await devicesOf(elsewhere)).toHaveLength(2);
		device.keepCookie(await device.post('/api/auth/sign-out', { all: true }, old(a)));
		expect(await listed(device)).toEqual([]);
		expect((await elsewhere.session()).user?.id).toBe(b);
		expect(await devicesOf(elsewhere)).toHaveLength(1);
	});

	it('adds an account without losing the one in use', async () => {
		const { device, a, b, c } = await oldTab('old-add');
		const email = 'old-add-d@example.com';
		const code = await device.askCode(email);
		const answer = await device.post(
			'/api/auth/verify',
			{ email, code, password: FIRST_PASSWORD, acceptPrivacy: PRIVACY_VERSION },
			old(a)
		);
		device.keepCookie(answer);
		const d = ((await answer.json()) as SessionInfo).user!.id;
		expect((await listed(device)).toSorted()).toEqual([`${d} in use`, a, b, c].toSorted());
	});
});

it("lets one of a full device's accounts sign in again", async () => {
	const names = Array.from({ length: MAX_DEVICE_ACCOUNTS }, (_, i) => `full-${i}@example.com`);
	const { device, ids } = await holding(...names);
	expect(await device.signIn(names[0])).toBe(ids[0]);
	expect(await listed(device)).toHaveLength(MAX_DEVICE_ACCOUNTS);
});

describe("a waiting account's Profile", () => {
	const PNG =
		'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

	async function keepPicture(device: Device) {
		const text = JSON.stringify({ picture: PNG });
		const body = { ref: 'picture:player', type: 'application/json', text };
		const id = `picture-${(await sha256Hex(new TextEncoder().encode(text))).slice(0, 8)}`;
		const put = await device.put(`/api/account/docs/media/${id}`, { baseRev: 0, body });
		expect(put.status).toBe(200);
	}

	it('shows its picture in the list, to the device holding it alone', async () => {
		const device = new Device();
		await device.signIn('face-one@example.com');
		await keepPicture(device);
		const second = await device.signIn('face-two@example.com');

		const rows = await accounts(device);
		// The one in use is drawn from the Profile on the device.
		expect(rows.find((row) => row.inUse)).toMatchObject({ id: second });
		expect(rows.find((row) => row.inUse)?.look).toBeUndefined();
		const picture = rows.find((row) => !row.inUse)!.look!.picture!;
		const served = await device.get(picture);
		expect(served.status).toBe(200);
		expect(served.headers.get('Content-Type')).toBe('image/png');

		expect((await new Device().get(picture)).status).toBe(404);
		const stranger = new Device();
		await stranger.signIn('face-stranger@example.com');
		expect((await stranger.get(picture)).status).toBe(404);
	});
});
