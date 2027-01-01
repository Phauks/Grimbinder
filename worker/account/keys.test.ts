import { afterEach, describe, expect, it, vi } from 'vitest';
import {
	MAX_KEYS,
	type CreateKeyResponse,
	type KeyRequest,
	type KeysResponse
} from '../../src/lib/core/protocol/account/account-keys.ts';
import { Device, signedIn } from '../testing/client.ts';

const DAY = 24 * 60 * 60 * 1000;

afterEach(() => vi.useRealTimers());

async function makeKey(owner: Device, asked: Partial<KeyRequest> = {}): Promise<CreateKeyResponse> {
	const answer = await owner.post('/api/account/keys', {
		name: 'Test key',
		scopes: ['library:read'],
		...asked
	});
	expect(answer.status).toBe(200);
	return answer.json();
}

/** A request with the key alone, as a script sends one: no cookie and no `Origin`. */
const withKey = (key: string, device = new Device()) => ({
	get: (path: string) => device.get(path, { Authorization: `Bearer ${key}` }),
	send: (method: string, path: string, body?: unknown) =>
		device.fetch(path, { method, body, headers: { Authorization: `Bearer ${key}` } })
});

const SCRIPTS = '/api/account/docs/script';

describe('an API key', () => {
	it('reads what its permissions allow, and only of its own account', async () => {
		const owner = await signedIn('owner@example.com');
		await owner.put(`${SCRIPTS}/one`, { baseRev: 0, body: ['imp'] });
		const other = await signedIn('other@example.com');
		await other.put(`${SCRIPTS}/two`, { baseRev: 0, body: ['pukka'] });
		const { key } = await makeKey(owner, { scopes: ['library.scripts:read'] });
		const answer = await withKey(key).get(SCRIPTS);
		expect(await answer.json()).toMatchObject({ docs: [{ id: 'one' }] });
		// Another part of the Library, and changing this one, need their own permission.
		expect((await withKey(key).get('/api/account/docs/collection')).status).toBe(401);
		const write = { baseRev: 1, body: ['x'] };
		expect((await withKey(key).send('PUT', `${SCRIPTS}/one`, write)).status).toBe(401);
	});

	it('with write may read too', async () => {
		const owner = await signedIn('writer@example.com');
		const { key } = await makeKey(owner, { scopes: ['library.scripts:write'] });
		const write = { baseRev: 0, body: ['x'] };
		expect((await withKey(key).send('PUT', `${SCRIPTS}/new`, write)).status).toBe(200);
		expect((await withKey(key).get(SCRIPTS)).status).toBe(200);
	});

	it('never manages the account, whatever its permissions', async () => {
		const owner = await signedIn('manage@example.com');
		const { key, info } = await makeKey(owner, { scopes: ['library:write', 'workshop:write'] });
		const attempts: [string, string][] = [
			['GET', '/api/account/keys'],
			['POST', '/api/account/keys'],
			['POST', `/api/account/keys/${info.id}/revoke`],
			['GET', '/api/account/export'],
			['GET', '/api/account/sessions'],
			['PUT', '/api/account/password'],
			['PUT', '/api/account/username'],
			['POST', '/api/account/email/start'],
			['DELETE', '/api/account'],
			['GET', '/api/account/docs/feedback']
		];
		for (const [method, path] of attempts) {
			const answer = await withKey(key).send(method, path, method === 'GET' ? undefined : {});
			expect(`${method} ${path} ${answer.status}`).toBe(`${method} ${path} 403`);
		}
		// Settings is a permission of its own, which this key wasn't given.
		expect((await withKey(key).get('/api/account/docs/settings')).status).toBe(401);
		expect((await owner.session()).user?.id).toBe(owner.id);
	});

	it('is judged alone: a session cookie beside it adds nothing', async () => {
		const owner = await signedIn('both@example.com');
		const { key } = await makeKey(owner, { scopes: ['workshop:read'] });
		expect((await withKey(key, owner).get(SCRIPTS)).status).toBe(401);
	});

	it('is shown once, and its secret is never listed', async () => {
		const owner = await signedIn('secret@example.com');
		const { key, info } = await makeKey(owner);
		const listed = await (await owner.get('/api/account/keys')).text();
		expect(listed).toContain(info.id);
		expect(listed).not.toContain(key.split('.')[3]);
	});

	it('stops at once when revoked', async () => {
		const owner = await signedIn('revoke@example.com');
		const { key, info } = await makeKey(owner);
		expect((await withKey(key).get(SCRIPTS)).status).toBe(200);
		expect((await owner.post(`/api/account/keys/${info.id}/revoke`)).status).toBe(200);
		expect((await withKey(key).get(SCRIPTS)).status).toBe(401);
	});

	it("can't be revoked or changed by another account", async () => {
		const owner = await signedIn('holder@example.com');
		const { key, info } = await makeKey(owner);
		const other = await signedIn('stranger@example.com');
		expect((await other.post(`/api/account/keys/${info.id}/revoke`)).status).toBe(404);
		const change = { name: 'Mine now', scopes: ['library:write'] };
		expect((await other.put(`/api/account/keys/${info.id}`, change)).status).toBe(404);
		expect((await withKey(key).get(SCRIPTS)).status).toBe(200);
	});

	it('works from its start date to its end date', async () => {
		const owner = await signedIn('dates@example.com');
		const now = Date.now();
		const { key } = await makeKey(owner, { startsAt: now + DAY, expiresAt: now + 3 * DAY });
		expect((await withKey(key).get(SCRIPTS)).status).toBe(401);
		vi.useFakeTimers({ toFake: ['Date'], now: now + 2 * DAY });
		expect((await withKey(key).get(SCRIPTS)).status).toBe(200);
		vi.setSystemTime(now + 3 * DAY);
		expect((await withKey(key).get(SCRIPTS)).status).toBe(401);
		const { keys } = (await (await owner.get('/api/account/keys')).json()) as KeysResponse;
		expect(keys).toEqual([]);
	});

	it('works only from the addresses it is limited to', async () => {
		const owner = await signedIn('address@example.com');
		const inside = new Device();
		const { key } = await makeKey(owner, { addresses: [inside.address] });
		expect((await withKey(key, inside).get(SCRIPTS)).status).toBe(200);
		expect((await withKey(key, new Device()).get(SCRIPTS)).status).toBe(401);
	});

	it('limited to some Workshop items publishes nothing else', async () => {
		const owner = await signedIn('items@example.com', 'ItemOwner');
		const { key } = await makeKey(owner, {
			scopes: ['workshop:write'],
			items: ['aaaaaaaaaa']
		});
		const mine = await withKey(key).get('/api/workshop/mine');
		expect(mine.status).toBe(200);
		const other = '/api/workshop/items/bbbbbbbbbb/favourite';
		expect((await withKey(key).send('POST', other, { on: true })).status).toBe(403);
		for (const path of ['remove', 'hide']) {
			const answer = await withKey(key).send('POST', `/api/workshop/items/aaaaaaaaaa/${path}`, {});
			expect(answer.status).toBe(403);
		}
	});

	it(`is one of at most ${MAX_KEYS}`, async () => {
		const owner = await signedIn('collector@example.com');
		for (let i = 0; i < MAX_KEYS; i++) await makeKey(owner, { name: `Key ${i}` });
		const answer = await owner.post('/api/account/keys', {
			name: 'One more',
			scopes: ['library:read']
		});
		expect(answer.status).toBe(409);
	});

	it('with a changed secret opens nothing', async () => {
		const owner = await signedIn('tamper@example.com');
		const { key } = await makeKey(owner);
		const last = key.at(-1) === 'A' ? 'B' : 'A';
		expect((await withKey(key.slice(0, -1) + last).get(SCRIPTS)).status).toBe(401);
		expect((await withKey('nonsense').get(SCRIPTS)).status).toBe(401);
	});
});
