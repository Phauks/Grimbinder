import { expect, test, type APIRequestContext } from '@playwright/test';
import { PRIVACY_VERSION } from '../src/lib/features/account/account-protocol.ts';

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
		data: { email, code, acceptPrivacy: PRIVACY_VERSION }
	});
	expect(verify.ok()).toBe(true);
}

test('an account key reaches the Library and nothing else, until revoked @data-check', async ({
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
	const made = await session.post('/api/account/keys', {
		headers: json,
		data: { name: ' Library agent ', scopes: ['library-read', 'library-write'] }
	});
	expect(made.ok()).toBe(true);
	const { key, info } = (await made.json()) as { key: string; info: { id: string; name: string } };
	expect(key).toMatch(/^key\./);
	expect(info.name).toBe('Library agent');

	// The list never sends the key again.
	const listed = await (await session.get('/api/account/keys')).text();
	expect(listed).toContain('Library agent');
	expect(listed).not.toContain(key.split('.')[3]);

	// No cookie and no Origin: only the key.
	const agent = await playwright.request.newContext({
		baseURL,
		extraHTTPHeaders: { ...ip, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }
	});
	const script = { id: '_meta', name: 'From an agent' };
	const put = await agent.put('/api/account/docs/script/agent-1', {
		data: { baseRev: 0, body: [script, 'chef', 'imp'] }
	});
	expect(put.ok()).toBe(true);
	const docs = (await (await session.get('/api/account/docs/script')).json()) as {
		docs: { id: string }[];
	};
	expect(docs.docs.map((doc) => doc.id)).toContain('agent-1');
	expect((await agent.get('/api/account/docs/script')).ok()).toBe(true);

	// Outside the Library, and anything that manages the account, a key can't do.
	expect((await agent.get('/api/account/docs/settings')).status()).toBe(403);
	expect((await agent.get('/api/account/keys')).status()).toBe(403);
	expect(
		(
			await agent.post('/api/account/keys', { data: { name: 'x', scopes: ['library-read'] } })
		).status()
	).toBe(403);
	expect((await agent.delete('/api/account')).status()).toBe(403);
	expect((await agent.get('/api/account/export')).status()).toBe(403);
	expect((await agent.get('/api/auth/session')).status()).toBe(403);
	// Its scope is the Library alone: Workshop publishing needs a key that has it.
	expect((await agent.get('/api/workshop/mine')).status()).toBe(401);

	// Reading and writing are apart: a write-only key can't read, even the copy after a clash.
	const keyFor = async (name: string, scopes: string[]) => {
		const answer = await session.post('/api/account/keys', {
			headers: json,
			data: { name, scopes }
		});
		return playwright.request.newContext({
			baseURL,
			extraHTTPHeaders: {
				...ip,
				Authorization: `Bearer ${((await answer.json()) as { key: string }).key}`,
				'Content-Type': 'application/json'
			}
		});
	};
	const writer = await keyFor('Writer', ['library-write']);
	expect((await writer.get('/api/account/docs/script')).status()).toBe(401);
	expect(
		(
			await writer.put('/api/account/docs/script/agent-2', { data: { baseRev: 0, body: [script] } })
		).ok()
	).toBe(true);
	const clash = await writer.put('/api/account/docs/script/agent-1', {
		data: { baseRev: 0, body: [script] }
	});
	expect(clash.status()).toBe(409);
	expect(await clash.json()).not.toHaveProperty('body');
	const reader = await keyFor('Reader', ['library-read']);
	expect((await reader.get('/api/account/docs/script')).ok()).toBe(true);
	expect(
		(
			await reader.put('/api/account/docs/script/agent-3', { data: { baseRev: 0, body: [script] } })
		).status()
	).toBe(401);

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
	expect(left.keys.map((each) => each.name)).toEqual(['Writer', 'Reader']);

	await Promise.all([session, agent, writer, reader, forged].map((context) => context.dispose()));
});
