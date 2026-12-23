import { describe, expect, it } from 'vitest';
import type { AdminAccountList } from '../src/lib/features/account/admin-accounts-protocol.ts';
import type { AdminStatus } from '../src/lib/features/admin/admin-status-protocol.ts';
import type {
	CreatedReport,
	ReportKind,
	ReportList
} from '../src/lib/features/reports/reports-protocol.ts';
import { reportEmail } from './account/email.ts';
import { localReports } from './report-box.ts';
import { ADMIN_EMAIL, Device, goPro, openRoom, signedIn, testEnv } from './testing/client.ts';
import { isAdminAccount } from './admins.ts';

const ACCOUNTS = '/api/admin/accounts/list';

/** Signed in once for every test here: an address gets only so many codes an hour. */
let admin: ReturnType<typeof signedIn> | undefined;
const theAdmin = () => (admin ??= signedIn(ADMIN_EMAIL));

describe('admin routes', () => {
	it('answer 404 to everyone who is not an admin, changing nothing', async () => {
		const target = await signedIn('kept@example.com', 'Kept');
		const visitors = [new Device(), await signedIn('player@example.com')];
		const { code } = await openRoom();
		for (const visitor of visitors) {
			const answers = await Promise.all([
				visitor.post(ACCOUNTS),
				visitor.delete(`/api/admin/accounts/${target.id}`),
				visitor.post(`/api/admin/accounts/${target.id}/sign-out`),
				visitor.post(`/api/admin/accounts/${target.id}/remove-username`),
				visitor.post(`/api/admin/accounts/${target.id}/clear-profile`),
				visitor.post('/api/admin/status'),
				visitor.get('/api/admin/games'),
				visitor.get('/api/admin/history'),
				visitor.get(`/api/admin/games/${code}`, { Upgrade: 'websocket' })
			]);
			expect(answers.map((a) => a.status)).toEqual(answers.map(() => 404));
		}
		expect((await target.session()).user).toMatchObject({ id: target.id, username: 'Kept' });
	});

	it('list accounts, sign one out, free its username and delete it', async () => {
		const admin = await theAdmin();
		const target = await signedIn('target@example.com', 'Target');
		const list = async () =>
			((await (await admin.post(ACCOUNTS)).json()) as AdminAccountList).accounts;
		expect((await list()).find((a) => a.id === target.id)).toMatchObject({
			email: 'target@example.com',
			username: 'Target',
			devices: 1,
			hasProfile: false,
			admin: false,
			pro: false
		});
		expect((await list()).find((a) => a.id === admin.id)?.admin).toBe(true);
		await goPro(target);
		expect((await list()).find((a) => a.id === target.id)?.pro).toBe(true);
		expect(await target.session()).toMatchObject({ admin: false, pro: true });

		await admin.post(`/api/admin/accounts/${target.id}/sign-out`);
		expect((await target.session()).user).toBeNull();
		await admin.post(`/api/admin/accounts/${target.id}/remove-username`);
		await signedIn('next@example.com', 'Target');
		expect((await admin.delete(`/api/admin/accounts/${target.id}`)).status).toBe(204);
		expect((await list()).some((a) => a.id === target.id)).toBe(false);
	});

	it('clear a reported profile, which its devices then hear of', async () => {
		const admin = await theAdmin();
		const target = await signedIn('reported@example.com', 'Reported');
		const profile = (item: object, baseRev: number) =>
			target.put('/api/account/docs/profile/player', { baseRev, body: { store: 'player', item } });
		const words = {
			pronouns: 'they/them',
			flavour: 'Something cruel',
			details: [{ label: 'Playing since', text: '2023' }],
			links: ['https://cruel.example/'],
			flags: { ids: ['pirate'], place: 'name', agreed: '2023-01-01T00:00:00.000Z' }
		};
		await profile({ ...words, avatar: 'initials', publicProfile: true }, 0);
		const picture = { ref: 'picture:player', type: 'application/json', text: '{"picture":""}' };
		await target.put('/api/account/docs/media/picture-1', { baseRev: 0, body: picture });

		const answer = await admin.post(`/api/admin/accounts/${target.id}/clear-profile`);
		expect(((await answer.json()) as { account: object }).account).toMatchObject({
			hasProfile: false,
			username: 'Reported'
		});
		// Both documents move on a revision, so a device that changed nothing takes them as they are.
		const synced = await target.post('/api/account/sync', {
			since: 0,
			kinds: ['profile', 'media'],
			changes: []
		});
		const { changes } = (await synced.json()) as { changes: { body?: unknown }[] };
		expect(changes).toMatchObject([
			{ kind: 'profile', rev: 2, body: { item: { avatar: 'initials', publicProfile: true } } },
			{ kind: 'media', rev: 2, deleted: true }
		]);
		// The bodies alone: the time a change was made can have 2023 among its digits.
		expect(JSON.stringify(changes.map(({ body }) => body))).not.toMatch(/they|cruel|2023|pirate/);
	});

	it('tell an admin the limits on call data, and nothing it could not read', async () => {
		const answer = await (await theAdmin()).post('/api/admin/status');
		const status = (await answer.json()) as AdminStatus;
		expect(status.calls).toEqual({ audioOnlyGb: 800, stopGb: 950 });
	});

	it('refuse a request another site makes with the cookie of an admin', async () => {
		const admin = await theAdmin();
		const elsewhere = { Origin: 'https://example.net' };
		expect((await admin.post(ACCOUNTS, {}, elsewhere)).status).toBe(403);
		const { code } = await openRoom();
		const watch = { ...elsewhere, Upgrade: 'websocket' };
		expect((await admin.get(`/api/admin/games/${code}`, watch)).status).toBe(403);
	});

	it('trust no admin where sign-in codes are shown on screen', async () => {
		const env = { ...testEnv, ADMINS_TRUST_PREVIEW_SIGN_IN: undefined };
		const local = new URL('http://localhost/');
		expect(await isAdminAccount(env, local, ADMIN_EMAIL)).toBe(false);
		expect(await isAdminAccount(testEnv, local, ADMIN_EMAIL)).toBe(true);
	});
});

describe('reports', () => {
	const send = async (device: Device, title: string, extra: Record<string, unknown> = {}) => {
		const answer = await device.post('/api/reports', {
			kind: 'bug',
			title,
			body: 'What happened',
			...extra
		});
		expect(answer.status).toBe(201);
		return ((await answer.json()) as CreatedReport).id;
	};
	const list = async (device: Device) =>
		((await (await device.get('/api/reports')).json()) as ReportList).reports;
	const safetyReports = async (device: Device) =>
		((await (await device.post('/api/admin/status')).json()) as AdminStatus).safetyReports;

	it('show another player neither what was sent with one nor those sent signed out', async () => {
		const sender = await signedIn('sender@example.com', 'Sender');
		const id = await send(sender, 'Mine', {
			details: 'private details',
			contact: 'sender@example.com',
			script: '["imp"]',
			game: '{"saved":{}}'
		});
		await send(new Device(), 'Signed out');

		const reader = await signedIn('reader@example.com');
		const seen = await list(reader);
		expect(seen).toMatchObject([{ id, title: 'Mine', reporter: 'Sender' }]);
		expect(JSON.stringify(seen)).not.toMatch(/private details|sender@example|hasScript|hasGame/);
		expect((await reader.get(`/api/reports/${id}/script`)).status).toBe(404);
		expect((await reader.get(`/api/reports/${id}/game`)).status).toBe(404);

		expect(await list(sender)).toMatchObject([{ details: 'private details', mine: true }]);
		expect((await sender.get(`/api/reports/${id}/script`)).status).toBe(200);
		const admin = await theAdmin();
		expect((await list(admin)).map((r) => r.title)).toEqual(['Signed out', 'Mine']);
		expect((await admin.get(`/api/reports/${id}/game`)).status).toBe(200);
	});

	it('of a message let an admin delete that message, and only one the sender could read', async () => {
		const [ann, ben, cat] = await Promise.all(
			['ann', 'ben', 'cat'].map((name) => signedIn(`${name}-report@example.com`, `${name}report`))
		);
		await ann.post('/api/friends/requests', { username: 'benreport' });
		await ben.post('/api/friends/accept', { id: ann.id });
		const started = await ann.post('/api/messages/start', { ids: [ben.id] });
		const { chat } = (await started.json()) as { chat: string };
		await ann.post('/api/messages/send', { chat, text: 'Something vile' });
		await ann.post('/api/messages/send', { chat, text: 'Something else' });
		const message = { chat, line: '1' };

		const fromCat = await send(cat, 'Not in the chat', { kind: 'removal', message });
		const id = await send(ben, 'Vile', { kind: 'bug', message });
		const admin = await theAdmin();
		const byId = async (who: Device, report: number) =>
			(await list(who)).find((each) => each.id === report);
		expect((await byId(admin, fromCat))?.message).toBeUndefined();
		expect((await byId(admin, id))?.message).toEqual({ text: 'Something vile' });
		// Sent as a bug, everyone signed in lists it, without the message.
		expect(await byId(cat, id)).toMatchObject({ title: 'Vile' });
		expect((await byId(cat, id))?.message).toBeUndefined();
		// Who wrote it, for the admins alone.
		expect((await byId(admin, id))?.about?.account).toMatchObject({ id: ann.id });
		expect((await byId(cat, id))?.about).toBeUndefined();

		expect((await ben.delete(`/api/reports/${id}/message`)).status).toBe(404);
		expect((await admin.delete(`/api/reports/${fromCat}/message`)).status).toBe(404);
		expect((await admin.delete(`/api/reports/${id}/message`)).status).toBe(204);
		const left = await ben.post('/api/messages/open', { chat });
		const { lines } = (await left.json()) as { lines: { text: string }[] };
		expect(lines.map((line) => line.text)).toEqual(['Something else']);
		expect((await byId(admin, id))?.message).toEqual({ text: 'Something vile', deleted: true });
	});

	it('open for an admin what they are about, as the server found it', async () => {
		const [sender, owner] = await Promise.all([
			signedIn('about-sender@example.com', 'AboutSender'),
			signedIn('about-owner@example.com', 'AboutOwner')
		]);
		const made = await owner.post('/api/friends/groups/create', { name: 'Loud Table' });
		const { code } = (await made.json()) as { code: string };
		const about = (kind: string, target: string) => ({
			kind: 'removal',
			rule: 'harassment',
			about: { kind, id: target, name: 'Not its name' }
		});
		const first = await send(sender, 'First', about('account', 'aboutowner'));
		const second = await send(sender, 'Second', about('group', code));
		const nobody = await send(sender, 'Nobody', about('account', 'no-one-at-all'));

		const admin = await theAdmin();
		const byId = async (id: number) => (await list(admin)).find((each) => each.id === id);
		const account = { id: owner.id, username: 'AboutOwner' };
		expect(await byId(first)).toMatchObject({
			rule: 'harassment',
			about: { kind: 'account', name: 'AboutOwner', account: { ...account, earlier: 0 } }
		});
		expect((await byId(second))?.about).toMatchObject({
			kind: 'group',
			id: code,
			name: 'Loud Table',
			account: { ...account, earlier: 1 }
		});
		expect((await byId(nobody))?.about).toBeUndefined();
		// Their sender sees the report, and nothing the server added to it.
		expect((await list(sender)).find((each) => each.id === first)?.about).toBeUndefined();

		const before = await safetyReports(admin);
		await admin.fetch(`/api/reports/${second}`, { method: 'PATCH', body: { status: 'done' } });
		expect(await safetyReports(admin)).toBe(before - 1);

		// An account that is gone is named nowhere, and the report stays.
		await admin.delete(`/api/admin/accounts/${owner.id}`);
		expect((await byId(first))?.about).toEqual({ kind: 'account', id: '', name: '' });
		expect(JSON.stringify(await list(admin))).not.toContain(owner.id);
	});

	it('are emailed to the admins once, when only admins read them, and not in a flood', async () => {
		const box = localReports(testEnv, 'emails');
		const draft = { kind: 'removal', title: 'Harm', body: 'Words' } as const;
		const now = Date.now();
		const admins = testEnv.ADMIN_EMAILS!.split(',');
		const add = async (at: number, kind: ReportKind = 'removal', sendId?: string) =>
			(await box.add({ ...draft, kind, ...(sendId ? { sendId } : {}) }, at))!;
		const sent = await add(now, 'removal', 'send-id-1');
		expect(await box.adminsToTell(sent, now)).toEqual(admins);
		// The same report again after a lost answer, and one everyone reads.
		expect(await add(now + 1, 'removal', 'send-id-1')).toBe(sent);
		expect(await box.adminsToTell(sent, now + 1)).toEqual([]);
		expect(await box.adminsToTell(await add(now + 2, 'bug'), now + 2)).toEqual([]);

		for (let i = 0; i < 9; i++) await add(now + 10 + i);
		const flood = now + 30;
		expect(await box.adminsToTell(await add(flood), flood)).toEqual([]);
		const later = flood + 2 * 60 * 60 * 1000;
		expect(await box.adminsToTell(await add(later), later)).toEqual(admins);
		// The email says which report, and nothing of what is in it.
		const { subject, text } = reportEmail(ADMIN_EMAIL, sent);
		expect(text).toContain(`/reports#${sent}`);
		expect(subject + text).not.toMatch(/Harm|Words/);
	});

	it('are changed and deleted by admins only', async () => {
		const sender = await signedIn('owner@example.com');
		const id = await send(sender, 'Triage me');
		const patch = { method: 'PATCH', body: { status: 'done' } };
		expect((await sender.fetch(`/api/reports/${id}`, patch)).status).toBe(404);
		expect((await sender.delete(`/api/reports/${id}`)).status).toBe(404);
		const admin = await theAdmin();
		expect((await admin.fetch(`/api/reports/${id}`, patch)).status).toBe(204);
		expect((await list(sender))[0].status).toBe('done');
		expect((await admin.delete(`/api/reports/${id}`)).status).toBe(204);
		expect((await list(sender)).some((r) => r.id === id)).toBe(false);
	});

	it('sent twice after a lost answer are stored once', async () => {
		const device = await signedIn('twice@example.com');
		const sendId = crypto.randomUUID();
		const first = await send(device, 'Once', { sendId });
		expect(await send(device, 'Once', { sendId })).toBe(first);
	});
});
