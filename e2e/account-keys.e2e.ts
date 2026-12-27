import { expect, test, type APIRequestContext } from '@playwright/test';
import { PRIVACY_VERSION } from '../src/lib/core/protocol/account/account-protocol.ts';
import { NEW_PASSWORD } from './sign-in.ts';

// Account keys (account-keys.ts): made by a signed-in session, then used with no cookie at all,
// as an app, a script or an AI agent would. Checked through the API: what a key may reach.

function uniqueEmail(name: string): string {
	return `${name}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`;
}

/** Signs a new account in on `request` (a preview build sends the code back). */
async function signUp(request: APIRequestContext, origin: string): Promise<void> {
	const email = uniqueEmail('keys');
	const headers = { Origin: origin, 'Content-Type': 'application/json' };
	const start = await request.post('/api/auth/start', { headers, data: { email } });
	expect(start.ok()).toBe(true);
	const code = ((await start.json()) as { preview?: { code: string } }).preview?.code;
	expect(code).toMatch(/^\d{6}$/);
	const verify = await request.post('/api/auth/verify', {
		headers,
		data: { email, code, password: NEW_PASSWORD, acceptPrivacy: PRIVACY_VERSION }
	});
	expect(verify.ok()).toBe(true);
}

test('an API key reaches the parts of the Library it was given, until revoked @data-check', async ({
	playwright,
	baseURL
}) => {
	const origin = baseURL!;
	// Each test gets its own address, so sign-in limits don't trip.
	const part = () => Math.floor(Math.random() * 254) + 1;
	const ip = { 'CF-Connecting-IP': `10.${part()}.${part()}.${part()}` };
	const session = await playwright.request.newContext({ baseURL, extraHTTPHeaders: ip });
	await signUp(session, origin);
	const json = { Origin: origin, 'Content-Type': 'application/json' };

	// A key needs a name and at least one permission.
	expect(
		(
			await session.post('/api/account/keys', {
				headers: json,
				data: { name: 'Agent', scopes: [] }
			})
		).status()
	).toBe(400);
	const DAY = 24 * 60 * 60 * 1000;
	const ends = Date.now() + 30 * DAY;
	const made = await session.post('/api/account/keys', {
		headers: json,
		data: {
			name: ' Library agent ',
			scopes: ['library:read', 'library:write'],
			items: null,
			addresses: null,
			startsAt: null,
			expiresAt: ends
		}
	});
	expect(made.ok()).toBe(true);
	const { key, info } = (await made.json()) as {
		key: string;
		info: { id: string; name: string; expiresAt: number };
	};
	expect(key).toMatch(/^key\./);
	expect(key.split('.')[2]).toBe(info.id);
	expect(info.name).toBe('Library agent');
	expect(info.expiresAt).toBe(ends);

	// The list never sends the key again.
	const listed = await (await session.get('/api/account/keys')).text();
	expect(listed).toContain('Library agent');
	expect(listed).not.toContain(key.split('.')[3]);

	// No cookie and no Origin: only the key.
	const agent = await playwright.request.newContext({
		baseURL,
		extraHTTPHeaders: { ...ip, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }
	});
	// A key may always ask which account it is on and what it may do; never the email address.
	const self = await agent.get('/api/account/key');
	expect(self.ok()).toBe(true);
	const about = (await self.json()) as {
		account: { id: string; username: string | null };
		key: { id: string; name: string; scopes: string[]; expiresAt: number | null };
	};
	expect(about.account.id).toBe(key.split('.')[1]);
	expect(about.key).toMatchObject({
		id: info.id,
		name: 'Library agent',
		scopes: expect.arrayContaining(['library:write']),
		expiresAt: ends
	});
	expect(JSON.stringify(about)).not.toContain('@');
	expect(JSON.stringify(about)).not.toContain(key.split('.')[3]);

	const script = { id: '_meta', name: 'From an agent' };
	const put = await agent.put('/api/account/docs/script/agent-1', {
		data: { baseRev: 0, body: [script, 'cardcounter', 'outlaw'] }
	});
	expect(put.ok()).toBe(true);
	const docs = (await (await session.get('/api/account/docs/script')).json()) as {
		docs: { id: string }[];
	};
	expect(docs.docs.map((doc) => doc.id)).toContain('agent-1');
	expect((await agent.get('/api/account/docs/script')).ok()).toBe(true);

	// Every other Library kind is one part, and pictures another.
	const itemsKey = await playwright.request.newContext({
		baseURL,
		extraHTTPHeaders: {
			...ip,
			Authorization: `Bearer ${
				(
					(await (
						await session.post('/api/account/keys', {
							headers: json,
							data: { name: 'Items', scopes: ['library.items:write'] }
						})
					).json()) as { key: string }
				).key
			}`,
			'Content-Type': 'application/json'
		}
	});
	expect((await itemsKey.get('/api/account/docs/library-item')).ok()).toBe(true);
	expect((await itemsKey.get('/api/account/docs/media')).status()).toBe(401);
	expect((await itemsKey.get('/api/account/docs/script')).status()).toBe(401);
	await itemsKey.dispose();

	// Settings needs a permission of its own; anything that manages the account, a key can't do.
	expect((await agent.get('/api/account/docs/settings')).status()).toBe(401);
	expect((await agent.get('/api/account/keys')).status()).toBe(403);
	expect(
		(
			await agent.post('/api/account/keys', { data: { name: 'x', scopes: ['library:read'] } })
		).status()
	).toBe(403);
	expect((await agent.delete('/api/account')).status()).toBe(403);
	expect((await agent.get('/api/account/export')).status()).toBe(403);
	expect((await agent.get('/api/auth/session')).status()).toBe(403);
	// Its scope is the Library alone: the Workshop refuses it, as a key without that part.
	expect((await agent.get('/api/workshop/mine')).status()).toBe(403);

	// Write includes read, as it does on the API keys page; read alone can't write.
	const keyFor = async (name: string, scopes: string[], more: object = {}) => {
		const answer = await session.post('/api/account/keys', {
			headers: json,
			data: { name, scopes, ...more }
		});
		expect(answer.ok()).toBe(true);
		return playwright.request.newContext({
			baseURL,
			extraHTTPHeaders: {
				...ip,
				Authorization: `Bearer ${((await answer.json()) as { key: string }).key}`,
				'Content-Type': 'application/json'
			}
		});
	};
	const writer = await keyFor('Writer', ['library.scripts:write']);
	expect((await writer.get('/api/account/docs/script')).ok()).toBe(true);
	expect(
		(
			await writer.put('/api/account/docs/script/agent-2', { data: { baseRev: 0, body: [script] } })
		).ok()
	).toBe(true);
	const clash = await writer.put('/api/account/docs/script/agent-1', {
		data: { baseRev: 0, body: [script] }
	});
	expect(clash.status()).toBe(409);
	expect(await clash.json()).toHaveProperty('body');
	const reader = await keyFor('Reader', ['library.scripts:read']);
	expect((await reader.get('/api/account/docs/script')).ok()).toBe(true);
	// A part reaches only itself: scripts, not collections.
	expect((await reader.get('/api/account/docs/collection')).status()).toBe(401);
	expect((await writer.get('/api/account/docs/collection')).status()).toBe(401);
	expect(
		(
			await reader.put('/api/account/docs/script/agent-3', { data: { baseRev: 0, body: [script] } })
		).status()
	).toBe(401);

	// Editing a key changes what it may do at once, and never its text.
	const keys = (await (await session.get('/api/account/keys')).json()) as {
		keys: { id: string; name: string; expiresAt: number | null }[];
	};
	const readerId = keys.keys.find((each) => each.name === 'Reader')!.id;
	const edited = await session.put(`/api/account/keys/${readerId}`, {
		headers: json,
		data: {
			name: 'Collections reader',
			scopes: ['library.collections:read'],
			items: null,
			expiresAt: ends
		}
	});
	expect(edited.ok()).toBe(true);
	expect(((await edited.json()) as { info: { expiresAt: number } }).info.expiresAt).toBe(ends);
	expect((await reader.get('/api/account/docs/script')).status()).toBe(401);
	expect((await reader.get('/api/account/docs/collection')).ok()).toBe(true);
	// A key can't edit keys, and the server refuses scopes it doesn't serve yet.
	expect(
		(
			await reader.put(`/api/account/keys/${readerId}`, {
				data: { name: 'x', scopes: ['library:write'], items: null }
			})
		).status()
	).toBe(403);
	expect(
		(
			await session.put(`/api/account/keys/${readerId}`, {
				headers: json,
				data: { name: 'x', scopes: ['friends:read'], items: null }
			})
		).status()
	).toBe(400);

	// A key works only from its addresses, and only from its first day to its last.
	const elsewhere = await keyFor('Elsewhere', ['library:read'], { addresses: ['192.0.2.0/24'] });
	expect((await elsewhere.get('/api/account/docs/script')).status()).toBe(401);
	const elsewhereId = (
		(await (await session.get('/api/account/keys')).json()) as {
			keys: { id: string; name: string }[];
		}
	).keys.find((each) => each.name === 'Elsewhere')!.id;
	expect(
		(
			await session.put(`/api/account/keys/${elsewhereId}`, {
				headers: json,
				data: { name: 'Elsewhere', scopes: ['library:read'], addresses: ['10.0.0.0/8'] }
			})
		).ok()
	).toBe(true);
	expect((await elsewhere.get('/api/account/docs/script')).ok()).toBe(true);
	const later = await keyFor('Later', ['library:read'], { startsAt: Date.now() + DAY });
	expect((await later.get('/api/account/docs/script')).status()).toBe(401);
	// The server refuses an end already past, and an address that isn't one.
	for (const data of [
		{ name: 'Past', scopes: ['library:read'], expiresAt: Date.now() - DAY },
		{ name: 'Odd', scopes: ['library:read'], addresses: ['not an address'] }
	]) {
		expect((await session.post('/api/account/keys', { headers: json, data })).status()).toBe(400);
	}

	// A wrong secret is refused, as is any key once revoked.
	const parts = key.split('.');
	const forged = await playwright.request.newContext({
		baseURL,
		extraHTTPHeaders: {
			...ip,
			Authorization: `Bearer ${[...parts.slice(0, 3), 'A'.repeat(43)].join('.')}`
		}
	});
	expect((await forged.get('/api/account/docs/script')).status()).toBe(401);
	expect(
		(await session.post(`/api/account/keys/${info.id}/revoke`, { headers: json, data: {} })).ok()
	).toBe(true);
	expect((await agent.get('/api/account/docs/script')).status()).toBe(401);
	const left = (await (await session.get('/api/account/keys')).json()) as {
		keys: { name: string }[];
	};
	expect(left.keys.map((each) => each.name)).toEqual([
		'Items',
		'Writer',
		'Collections reader',
		'Elsewhere',
		'Later'
	]);

	await Promise.all(
		[session, agent, writer, reader, elsewhere, later, forged].map((context) => context.dispose())
	);
});
