import { beforeAll, describe, expect, it, vi } from 'vitest';
import type {
	AccountKey,
	CreateKeyResponse,
	KeyRequest,
	KeyScope,
	KeysResponse
} from '../src/lib/core/protocol/account/account-keys.ts';
import { ADMIN_CALLS } from '../src/lib/core/api-guide/admin.ts';
import type { AdminLog } from '../src/lib/core/protocol/admin/act-protocol.ts';
import type {
	CreatedReport,
	ReportList
} from '../src/lib/core/protocol/reports/reports-protocol.ts';
import { adminKeyEmail } from './account/email.ts';
import { userStub } from './account/objects.ts';
import { handleAdminKey } from './admin-keys.ts';
import { ReportBox } from './report-box.ts';
import { ADMIN_EMAIL, Device, openRoom, SITE, signedIn, testEnv } from './testing/client.ts';

const DAY = 24 * 60 * 60 * 1000;
const KEYS = '/api/account/keys';
const EVERY: KeyScope[] = ['admin.server:read', 'admin.games:read', 'admin.feedback:write'];

/** Signed in once for every test here: an address gets only so many codes an hour. */
let admin: Awaited<ReturnType<typeof signedIn>>;
beforeAll(async () => {
	admin = await signedIn(ADMIN_EMAIL);
});

const request = (change: Partial<KeyRequest> = {}) => ({
	name: 'Agent',
	scopes: EVERY,
	expiresAt: Date.now() + 30 * DAY,
	...change
});

async function make(change?: Partial<KeyRequest>): Promise<CreateKeyResponse> {
	const answer = await admin.post(KEYS, request(change));
	expect(answer.status).toBe(200);
	return answer.json();
}
const revoke = (id: string) => admin.post(`${KEYS}/${id}/revoke`);

/** The answer to a request with the key alone: no cookie and no `Origin`. */
const ask = (key: string, path: string, method = 'GET', body?: unknown, device = new Device()) =>
	device.fetch(path, { method, body, headers: { Authorization: `Bearer ${key}` } });

const READS = {
	'admin.server:read': ['/api/admin/status', '/api/admin/call-days', '/api/admin/counts'],
	'admin.games:read': ['/api/admin/games', '/api/admin/history'],
	'admin.feedback:read': ['/api/reports']
} as const;

async function report(kind: string, title: string, from = new Device()): Promise<number> {
	const answer = await from.post('/api/reports', {
		kind,
		title,
		body: 'What happened',
		contact: 'someone@example.com',
		details: 'Private details',
		page: '/join/123456',
		build: 'abc1234'
	});
	expect(answer.status).toBe(201);
	return ((await answer.json()) as CreatedReport).id;
}
const statusOf = async (id: number) =>
	(await testEnv.REPORTS.get(testEnv.REPORTS.idFromName('all')).sentWith({ id }))?.status;
const log = async () => ((await (await admin.post('/api/admin/log')).json()) as AdminLog).lines;

describe('an admin key', () => {
	it('reads each part it was given, and no other', async () => {
		for (const scope of Object.keys(READS) as (keyof typeof READS)[]) {
			const { key, info } = await make({ scopes: [scope] });
			for (const [other, paths] of Object.entries(READS)) {
				for (const path of paths) {
					const { status } = await ask(key, path);
					expect(`${scope} ${path} ${status}`).toBe(
						`${scope} ${path} ${other === scope ? 200 : 401}`
					);
				}
			}
			await revoke(info.id);
		}
	});

	it('is made only by an admin, of admin permissions alone, with an end', async () => {
		const player = await signedIn('key-player@example.com');
		expect((await player.post(KEYS, request())).status).toBe(400);
		for (const change of [
			{ expiresAt: null },
			{ expiresAt: Date.now() + 92 * DAY },
			{ scopes: [...EVERY, 'library:read' as const] },
			{ scopes: ['admin:read' as KeyScope] },
			{ scopes: ['admin.server:write' as KeyScope] }
		]) {
			expect((await admin.post(KEYS, request(change))).status).toBe(400);
		}
	});

	it('stays an admin key when changed, and no other key turns into one', async () => {
		const { info } = await make();
		const path = `${KEYS}/${info.id}`;
		expect((await admin.put(path, request({ scopes: ['library:read'] }))).status).toBe(400);
		expect((await admin.put(path, request({ expiresAt: null }))).status).toBe(400);
		expect((await admin.put(path, request({ scopes: ['admin.games:read'] }))).status).toBe(200);
		const other = (await (
			await admin.post(KEYS, { name: 'Library', scopes: ['library:read'] })
		).json()) as CreateKeyResponse;
		expect((await admin.put(`${KEYS}/${other.info.id}`, request())).status).toBe(400);
		for (const path of Object.values(READS).flat()) {
			expect((await ask(other.key, path)).status).toBe(401);
		}
		await revoke(info.id);
		await revoke(other.info.id);
	});

	it('opens none of the admins’ other routes, even beside an admin’s cookie', async () => {
		const { key, info } = await make();
		const { code } = await openRoom();
		const target = await signedIn('key-target@example.com', 'KeyTarget');
		const harm = await report('removal', 'Harm');
		const attempts: [string, string][] = [
			['GET', `/api/admin/games/${code}`],
			['POST', '/api/admin/status'],
			['POST', '/api/admin/call-days'],
			['POST', '/api/admin/counts'],
			['POST', '/api/admin/log'],
			['POST', '/api/admin/act'],
			['POST', '/api/admin/accounts/list'],
			['POST', `/api/admin/accounts/${target.id}/sign-out`],
			['POST', `/api/admin/accounts/${target.id}/record`],
			['POST', '/api/admin/copies/list'],
			['POST', '/api/admin/copies/take'],
			['POST', '/api/reports'],
			['DELETE', `/api/reports/${harm}`],
			['GET', `/api/reports/${harm}`],
			['GET', `/api/reports/${harm}/script`],
			['GET', `/api/reports/${harm}/game`]
		];
		const act = { action: 'remove-username', account: target.id, rule: 'asked' };
		for (const device of [new Device(), admin]) {
			for (const [method, path] of attempts) {
				const { status } = await ask(key, path, method, method === 'GET' ? undefined : act, device);
				expect(`${method} ${path} ${status}`).toBe(`${method} ${path} 403`);
			}
		}
		expect((await target.session()).user?.username).toBe('KeyTarget');
		// Nor the account's own things, which need permissions it can't have.
		expect((await ask(key, '/api/account/docs/script')).status).toBe(401);
		expect((await ask(key, '/api/workshop/mine')).status).toBe(403);
		await revoke(info.id);
	});

	it('reads feedback without who sent it, and never a report of harm', async () => {
		const bug = await report('bug', 'The clock stops');
		const harm = await report('removal', 'Someone wrote this');
		const applied = await report('apply', 'Moderator application', admin);
		const { key, info } = await make({ scopes: ['admin.feedback:write'] });
		const answer = await (await ask(key, '/api/reports')).text();
		const { reports } = JSON.parse(answer) as ReportList;
		expect(reports.find((r) => r.id === bug)).toEqual({
			id: bug,
			kind: 'bug',
			title: 'The clock stops',
			body: 'What happened',
			page: '/join/••••',
			build: 'abc1234',
			status: 'new',
			createdAt: expect.any(Number)
		});
		expect(answer).not.toContain('Someone wrote this');
		expect(answer).not.toContain('someone@example.com');

		const set = (id: number, status: string) =>
			ask(key, `/api/reports/${id}`, 'PATCH', { status }).then((a) => a.status);
		expect(await set(bug, 'done')).toBe(204);
		expect(await set(bug, 'lost')).toBe(400);
		expect(await set(harm, 'done')).toBe(404);
		// Nor anyone's application to help: it is about a person, not the app.
		expect(answer).not.toContain('Moderator application');
		expect(await set(applied, 'done')).toBe(404);
		expect([await statusOf(bug), await statusOf(harm)]).toEqual(['done', 'new']);
		expect((await log())[0]).toMatchObject({
			action: 'key-status',
			admin: admin.id,
			report: bug,
			key: 'Agent',
			status: 'done'
		});
		await revoke(info.id);

		const reader = await make({ scopes: ['admin.feedback:read'] });
		const denied = await ask(reader.key, `/api/reports/${bug}`, 'PATCH', { status: 'new' });
		expect(denied.status).toBe(401);
		await revoke(reader.info.id);
	});

	it.each(ADMIN_CALLS.calls.map((call) => [call.id, call] as const))(
		'%s answers as the API page says, with only the permission it names',
		async (id, { method, path, needs, example }) => {
			const bug = await report('bug', `Example ${id}`);
			await openRoom();
			const { key, info } = await make({ scopes: [needs as KeyScope] });
			const other = await make({
				scopes: [needs.startsWith('admin.server') ? 'admin.games:read' : 'admin.server:read']
			});
			const send = (using: string) =>
				ask(using, example.path.replace('214', String(bug)), method, example.body);
			expect(path).toMatch(/^\/api\/v1\//);
			const refused = await send(other.key);
			expect([refused.status, Object.keys((await refused.json()) as object)]).toEqual([
				401,
				['error']
			]);
			const answer = await send(key);
			await revoke(info.id);
			await revoke(other.info.id);
			if (example.answer === undefined) {
				expect([answer.status, await statusOf(bug)]).toEqual([204, 'in-progress']);
				return;
			}
			expect(answer.status).toBe(200);
			const body = (await answer.json()) as Record<string, unknown>;
			// Nothing the page doesn't name; the server here has no copies and few numbers.
			const named = (value: unknown) => Object.keys(value as object);
			expect(named(example.answer)).toEqual(expect.arrayContaining(named(body)));
			for (const [list, [shown]] of Object.entries(example.answer as object).filter(([, v]) =>
				Array.isArray(v)
			) as [string, unknown[]][]) {
				const [first] = body[list] as unknown[];
				if (first)
					expect([...named(shown), 'device']).toEqual(expect.arrayContaining(named(first)));
			}
		}
	);

	it('is asked for at the versioned address: an admin’s cookie does nothing there', async () => {
		expect((await admin.get('/api/v1/admin/status')).status).toBe(401);
		const { key, info } = await make();
		expect((await ask(key, '/api/v1/admin/log')).status).toBe(404);
		await revoke(info.id);
	});

	it('reads the games without room codes or names', async () => {
		const { code } = await openRoom();
		const { key, info } = await make({ scopes: ['admin.games:read'] });
		const live = await (await ask(key, '/api/admin/games')).text();
		expect((JSON.parse(live) as { games: unknown[] }).games.length).toBeGreaterThan(0);
		expect(live).not.toContain(code);
		const allowed = 'script seats seated phones storyteller phase ended games opened active'.split(
			' '
		);
		for (const game of (JSON.parse(live) as { games: object[] }).games) {
			expect(allowed).toEqual(expect.arrayContaining(Object.keys(game)));
		}
		const played = await (await ask(key, '/api/admin/history')).text();
		expect(played).toContain('"rooms"');
		expect(played).not.toContain(code);
		expect(played).not.toContain('"room"');
		await revoke(info.id);
	});

	it('is written down when made, changed and revoked, and emailed to the admins', async () => {
		const sent = vi.spyOn(console, 'log');
		const { info } = await make({ name: 'Numbers', scopes: ['admin.server:read'] });
		await admin.put(
			`${KEYS}/${info.id}`,
			request({ name: 'Numbers', scopes: ['admin.games:read'] })
		);
		await revoke(info.id);
		const emails = sent.mock.calls.map(String).filter((line) => line.includes(ADMIN_EMAIL));
		sent.mockRestore();
		expect(emails).toHaveLength(2);
		expect(emails[0]).toContain('An admin key was made');
		expect(emails[1]).toContain('An admin key was changed');
		expect((await log()).slice(0, 3)).toMatchObject([
			{ action: 'key-revoked', key: 'Numbers' },
			{ action: 'key-changed', key: 'Numbers', scopes: ['admin.games:read'] },
			{ action: 'key-made', key: 'Numbers', scopes: ['admin.server:read'] }
		]);
	});

	it('does nothing the log could not take: no new key, and an old one stays as it was', async () => {
		const { key, info } = await make({ name: 'Unlogged', scopes: ['admin.server:read'] });
		const noLog = vi.spyOn(ReportBox.prototype, 'addLog').mockRejectedValue(new Error('no log'));
		const wider = request({ name: 'Unlogged', scopes: EVERY });
		expect((await admin.post(KEYS, wider)).status).toBe(503);
		expect((await admin.put(`${KEYS}/${info.id}`, wider)).status).toBe(503);
		noLog.mockRestore();
		const { keys } = (await (await admin.get(KEYS)).json()) as KeysResponse;
		expect(keys.filter(({ name }) => name === 'Unlogged')).toHaveLength(1);
		expect((await ask(key, '/api/admin/status')).status).toBe(200);
		expect((await ask(key, '/api/admin/games')).status).toBe(401);
		await revoke(info.id);
	});

	it('ends when the account is signed out everywhere, and its other keys go on', async () => {
		const { key } = await make();
		const other = (await (
			await admin.post(KEYS, { name: 'Library', scopes: ['library:read'] })
		).json()) as CreateKeyResponse;
		expect((await ask(key, '/api/admin/status')).status).toBe(200);
		await userStub(testEnv, admin.id).endAllSessions();
		expect((await ask(key, '/api/admin/status')).status).toBe(401);
		expect((await ask(other.key, '/api/account/docs/script')).status).toBe(200);
	});

	it('stops when its account is no longer an admin’s', async () => {
		admin = await signedIn(ADMIN_EMAIL);
		const { key, info } = await make();
		const url = new URL(`${SITE}/api/admin/status`);
		const use = (env: typeof testEnv) =>
			handleAdminKey(new Request(url, { headers: { Authorization: `Bearer ${key}` } }), env, url);
		expect((await use(testEnv))?.status).toBe(200);
		// Admin accounts count for nothing where sign-in codes are shown on screen.
		expect((await use({ ...testEnv, ADMINS_TRUST_PREVIEW_SIGN_IN: undefined }))?.status).toBe(401);
		const player = await signedIn('former-admin@example.com');
		const made = await userStub(testEnv, player.id).createKey(
			{ ...request(), items: null, addresses: null, startsAt: null } as KeyRequest,
			Date.now()
		);
		expect((await ask(made!.key, '/api/admin/status')).status).toBe(401);
		await revoke(info.id);
	});
});

it('the admin key email says what the key may do and when it ends', () => {
	const key: Pick<AccountKey, 'name' | 'scopes' | 'expiresAt'> = {
		name: 'Triage agent',
		scopes: ['admin.server:read', 'admin.feedback:write'],
		expiresAt: Date.UTC(2027, 0, 23)
	};
	const { subject, text } = adminKeyEmail('to@example.com', key, 'trevor', true);
	expect(subject).toContain('admin key made: Triage agent');
	expect(text).toContain('Server, Feedback');
	expect(text).toContain('@trevor');
	expect(text).toContain('January 23, 2027');
});
