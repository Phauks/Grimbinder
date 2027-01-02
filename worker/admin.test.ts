import { describe, expect, it } from 'vitest';
import type { AdminAccountList } from '../src/lib/core/protocol/account/admin-accounts-protocol.ts';
import type { AdminStatus } from '../src/lib/core/protocol/admin/admin-status-protocol.ts';
import type {
	CreatedReport,
	ReportKind,
	ReportList
} from '../src/lib/core/protocol/reports/reports-protocol.ts';
import {
	ADMIN_ACT_API,
	ADMIN_LOG_API,
	type ActRequest,
	type AdminLog
} from '../src/lib/core/protocol/admin/act-protocol.ts';
import { NOTICE_SEEN_API } from '../src/lib/core/protocol/account/notices.ts';
import type { AccountRecord } from '../src/lib/core/protocol/account/admin-accounts-protocol.ts';
import { itemPath } from '../src/lib/core/workshop/workshop.ts';
import { issuePath } from '../src/lib/core/workshop/workshop-issues.ts';
import { publish, published } from './testing/publish.ts';
import { deleteAccount } from './account/delete.ts';
import { deletedEmail, reportEmail, suspendedEmail } from './account/email.ts';
import { ownedKey, peopleKey } from '../src/lib/core/record/recording.ts';
import { RECORDING_CHAT } from '../src/lib/core/protocol/reports/reports-protocol.ts';
import { FILE_ROOM } from '../src/lib/core/payments/plans.ts';
import { fileRoom, hasPlan, type PaymentEnv } from './payments/providers.ts';
import { handleAdminAct } from './admin-act.ts';
import { localReports, reportBox } from './report-box.ts';
import {
	ADMIN_EMAIL,
	Device,
	goPro,
	openRoom,
	RoomPhone,
	SITE,
	signedIn,
	testEnv
} from './testing/client.ts';
import { isAdminAccount } from './admins.ts';

const ACCOUNTS = '/api/admin/accounts/list';
const UNTIL = Date.UTC(2027, 0, 4, 4, 17);

/** Signed in once for every test here: an address gets only so many codes an hour. */
let admin: ReturnType<typeof signedIn> | undefined;
const theAdmin = () => (admin ??= signedIn(ADMIN_EMAIL));

async function act(admin: Device, request: ActRequest): Promise<void> {
	const answer = await admin.post(ADMIN_ACT_API, request);
	expect([answer.status, await answer.json()]).toEqual([200, { emailed: true }]);
}

describe('admin routes', () => {
	it('answer 404 to everyone who is not an admin, changing nothing', async () => {
		const target = await signedIn('kept@example.com', 'Kept');
		const visitors = [new Device(), await signedIn('player@example.com')];
		const { code } = await openRoom();
		for (const visitor of visitors) {
			const answers = await Promise.all([
				visitor.post(ACCOUNTS),
				visitor.post(`/api/admin/accounts/${target.id}/sign-out`),
				visitor.post(`/api/admin/accounts/${target.id}/record`),
				visitor.post(ADMIN_ACT_API, {
					action: 'remove-username',
					account: target.id,
					rule: 'asked'
				}),
				visitor.post(ADMIN_LOG_API),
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
			pro: false
		});
		expect((await list()).find((a) => a.id === target.id)).not.toHaveProperty('role');
		expect((await list()).find((a) => a.id === admin.id)?.role).toBe('admin');
		await goPro(target);
		expect((await list()).find((a) => a.id === target.id)?.pro).toBe(true);
		expect(await target.session()).toMatchObject({ admin: false, pro: true });

		await admin.post(`/api/admin/accounts/${target.id}/sign-out`);
		expect((await target.session()).user).toBeNull();
		await act(admin, { action: 'remove-username', account: target.id, rule: 'asked' });
		await signedIn('next@example.com', 'Target');
		await act(admin, { action: 'delete-account', account: target.id, rule: 'asked' });
		// Closed until it is erased (closed.test.ts), so an admin can still find it.
		const left = (await list()).find((a) => a.id === target.id);
		expect(left).toMatchObject({ devices: 0, pro: false, closing: { rule: 'asked' } });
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
			// A laurel with a shape they drew (plan M245).
			frame: 'l;p0;#M100L1GGL1a0Z1-gold',
			flags: { ids: ['pirate'], place: 'name', agreed: '2023-01-01T00:00:00.000Z' }
		};
		await profile({ ...words, avatar: 'initials', publicProfile: true }, 0);
		const picture = { ref: 'picture:player', type: 'application/json', text: '{"picture":""}' };
		await target.put('/api/account/docs/media/picture-1', { baseRev: 0, body: picture });

		await act(admin, { action: 'clear-profile', account: target.id, rule: 'asked' });
		const { accounts } = (await (await admin.post(ACCOUNTS)).json()) as AdminAccountList;
		expect(accounts.find((a) => a.id === target.id)).toMatchObject({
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
		const admin = { id: (await theAdmin()).id, email: ADMIN_EMAIL };
		expect(await isAdminAccount(env, local, admin)).toBe(false);
		expect(await isAdminAccount(testEnv, local, admin)).toBe(true);
	});
});

describe('reports', () => {
	const send = async (device: Device, title: string, extra: Record<string, unknown> = {}) => {
		const answer = await device.post('/api/reports', {
			kind: 'security',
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

	it('are read by their sender and the admins alone', async () => {
		const sender = await signedIn('sender@example.com', 'Sender');
		const id = await send(sender, 'Mine', {
			details: 'private details',
			contact: 'sender@example.com',
			script: '["imp"]',
			game: '{"saved":{}}'
		});
		await send(new Device(), 'Signed out');

		const reader = await signedIn('reader@example.com');
		expect(await list(reader)).toEqual([]);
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
		// Sent as a bug, it is a report all the same, and nobody else's to read.
		expect((await byId(admin, id))?.kind).toBe('removal');
		expect(await byId(cat, id)).toBeUndefined();
		// Who wrote it, for the admins alone.
		expect((await byId(admin, id))?.about?.account).toMatchObject({ id: ann.id });

		const remove = { action: 'delete-message', rule: 'harassment', reason: 'Vile.' } as const;
		expect((await admin.post(ADMIN_ACT_API, { ...remove, report: fromCat })).status).toBe(404);
		await act(admin, { ...remove, report: id });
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
		expect((await owner.delete('/api/account')).ok).toBe(true);
		expect((await byId(first))?.about).toEqual({ kind: 'account', id: '', name: '' });
		expect(JSON.stringify(await list(admin))).not.toContain(owner.id);
	});

	it('are emailed to the admins once, when only admins read them, and not in a flood', async () => {
		const box = localReports(testEnv, 'emails');
		const draft = { kind: 'removal', title: 'Harm', body: 'Words' } as const;
		const now = Date.now();
		const add = async (at: number, kind: ReportKind = 'removal', sendId?: string) =>
			(await box.add({ ...draft, kind, ...(sendId ? { sendId } : {}) }, at))!;
		const sent = await add(now, 'removal', 'send-id-1');
		expect(await box.worthTelling(sent, now)).toBe(true);
		// The same report again after a lost answer, and one everyone reads.
		expect(await add(now + 1, 'removal', 'send-id-1')).toBe(sent);
		expect(await box.worthTelling(sent, now + 1)).toBe(false);
		expect(await box.worthTelling(await add(now + 2, 'bug'), now + 2)).toBe(false);

		for (let i = 0; i < 9; i++) await add(now + 10 + i);
		const flood = now + 30;
		expect(await box.worthTelling(await add(flood), flood)).toBe(false);
		const later = flood + 2 * 60 * 60 * 1000;
		expect(await box.worthTelling(await add(later), later)).toBe(true);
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

describe('what an admin does about someone', () => {
	const DAY_MS = 24 * 60 * 60 * 1000;
	const broke = { rule: 'harassment', reason: 'You sent threats on 22 December.' } as const;
	const suspend = (account: string, days: ActRequest['days'] = 7) =>
		({ action: 'suspend', account, days, ...broke }) as const;
	const log = async (admin: Device) =>
		((await (await admin.post(ADMIN_LOG_API)).json()) as AdminLog).lines;
	const listing = { name: 'Rude Table', description: '', tags: [], language: 'en', talk: 'voice' };

	/** A room told by `who`, on Public games. */
	async function publicRoom(who: Device) {
		const { code, host } = await openRoom();
		await who.put('/api/account/adult', { adult: true });
		const teller = await RoomPhone.connect(code, 'host', host.key, who);
		await teller.until(() => teller.last('host-view'));
		teller.sendRaw(JSON.stringify({ type: 'listing', listing }));
		await teller.until(() => teller.last('listing')?.listing);
		return { code, teller };
	}

	it('suspends: no messages and no public games, and it is told why until it says it read it', async () => {
		const admin = await theAdmin();
		const [mara, friend] = await Promise.all([
			signedIn('mara@example.com', 'Mara'),
			signedIn('mara-friend@example.com', 'MaraFriend')
		]);
		await mara.post('/api/friends/requests', { username: 'MaraFriend' });
		await friend.post('/api/friends/accept', { id: mara.id });
		const started = await mara.post('/api/messages/start', { ids: [friend.id] });
		const { chat } = (await started.json()) as { chat: string };
		const write = () => mara.post('/api/messages/send', { chat, text: 'Hello' });
		expect((await write()).status).toBe(200);
		const { teller } = await publicRoom(mara);

		await act(admin, suspend(mara.id));
		expect((await write()).status).toBe(403);
		expect((await mara.post('/api/messages/open', { chat })).status).toBe(200);
		// Its game leaves Public games at once, and can't go back.
		await teller.until(() => teller.last('listing')?.listing === null);
		teller.sendRaw(JSON.stringify({ type: 'listing', listing }));
		await teller.until(() => teller.last('listing')?.refused === 'suspended');

		const { user } = await mara.session();
		expect(user?.suspended).toMatchObject(broke);
		expect(user!.suspended!.until! - Date.now()).toBeGreaterThan(6 * DAY_MS);
		expect(user?.notices).toMatchObject([{ action: 'suspend', ...broke }]);
		expect(user?.notices?.[0]).not.toHaveProperty('reported');
		const read = await mara.post(NOTICE_SEEN_API, { id: user!.notices![0].id });
		expect(((await read.json()) as { user: object }).user).not.toHaveProperty('notices');
		// What is theirs stays theirs.
		const kept = await (await mara.get('/api/account/export')).text();
		expect(kept).toContain(broke.reason);
		expect(kept).not.toContain(admin.id);

		await act(admin, { action: 'lift', account: mara.id });
		expect((await write()).status).toBe(200);
		expect((await mara.session()).user).not.toHaveProperty('suspended');
	});

	it('keeps someone suspended from posting in the Workshop', async () => {
		const admin = await signedIn(ADMIN_EMAIL);
		const mara = await signedIn('mara-w@example.com', 'MaraW');
		const { id } = await published(mara);
		const other = await published(await signedIn('olga-w@example.com', 'OlgaW'));
		await act(admin, suspend(mara.id));

		const posts = [
			await publish(mara),
			await publish(mara, { id }),
			await mara.post(itemPath(id, 'share'), { access: 'link' }),
			await mara.post(itemPath(id, 'people'), { action: 'invite', name: 'OlgaW', role: 'tester' }),
			await mara.post(itemPath(other.id, 'review'), { recommend: true, text: 'Hi', version: 1 }),
			await mara.post(issuePath(other.id), { title: 'Hi', text: 'Hi', version: 1 })
		];
		expect(posts.map((post) => post.status)).toEqual(posts.map(() => 403));
		// Fewer people may see it, and it can go.
		expect((await mara.post(itemPath(id, 'share'), { access: 'people' })).status).toBe(200);
		expect((await mara.post(itemPath(id, 'remove'), {})).status).toBe(200);

		await act(admin, { action: 'lift', account: mara.id });
		expect((await publish(mara)).status).toBe(200);
	});

	it('keeps someone suspended out of a public game’s chat', async () => {
		const [admin, host, guest] = await Promise.all([
			theAdmin(),
			signedIn('chat-host@example.com', 'ChatHost'),
			signedIn('chat-guest@example.com', 'ChatGuest')
		]);
		const { code, teller } = await publicRoom(host);
		teller.sendRaw(JSON.stringify({ type: 'voice-on', on: true, kind: 'chat' }));
		teller.sendRaw(JSON.stringify({ type: 'waiting-room', on: false }));
		await guest.put('/api/account/adult', { adult: true });
		const phone = await RoomPhone.connect(code, 'player', undefined, guest);
		await phone.until(() => phone.last('player-view'));
		phone.sendRaw(JSON.stringify({ type: 'voice-ready' }));
		await phone.until(() => phone.last('voice-view'));
		const say = () =>
			phone.sendRaw(JSON.stringify({ type: 'voice-chat', text: 'Hi', channel: 'spectators' }));
		say();
		await phone.until(() => phone.last('voice-chat'));

		await act(admin, suspend(guest.id));
		say();
		await phone.until(() => phone.last('voice-error'));
		expect(phone.messages.filter(({ type }) => type === 'voice-chat')).toHaveLength(1);
		// A room with friends is not a public game.
		await act(admin, { action: 'end-listing', room: code, ...broke });
		say();
		await phone.until(() => phone.messages.filter(({ type }) => type === 'voice-chat')[1]);
	});

	it('keeps someone suspended out of its waiting room’s chat, and lets nobody in', async () => {
		const [admin, host, guest] = await Promise.all([
			theAdmin(),
			signedIn('door-host@example.com', 'DoorHost'),
			signedIn('door-guest@example.com', 'DoorGuest')
		]);
		const { code } = await publicRoom(host);
		await guest.put('/api/account/adult', { adult: true });
		const phone = await RoomPhone.connect(code, 'player', undefined, guest);
		await phone.until(() => phone.last('waiting-view'));
		phone.sendRaw(JSON.stringify({ type: 'request', name: 'Dora' }));
		phone.sendRaw(JSON.stringify({ type: 'voice-ready' }));
		await phone.until(() => phone.last('voice-view'));
		const say = () => phone.sendRaw(JSON.stringify({ type: 'voice-chat', text: 'Hi' }));
		say();
		await phone.until(() => phone.last('voice-chat'));

		await act(admin, suspend(guest.id));
		say();
		await phone.until(() => phone.last('voice-error'));
		expect(phone.messages.filter(({ type }) => type === 'voice-chat')).toHaveLength(1);

		await act(admin, { action: 'end-listing', room: code, ...broke });
		say();
		await phone.until(() => phone.messages.filter(({ type }) => type === 'voice-chat')[1]);
		expect(phone.last('player-view')).toBeUndefined();
		await act(admin, { action: 'close-room', room: code, ...broke });
		await phone.until(() => phone.closed);
		expect(phone.last('closed')).toBeDefined();
	});

	it('ends a suspension by itself, and never suspends or deletes an admin', async () => {
		const target = await signedIn('short@example.com', 'Short');
		const user = testEnv.ACCOUNT_USERS.get(testEnv.ACCOUNT_USERS.idFromName(target.id));
		await user.moderate({ suspend: { until: Date.now() - 1, at: 0, ...broke } });
		expect((await target.session()).user).not.toHaveProperty('suspended');
		const admin = await theAdmin();
		expect((await admin.post(ADMIN_ACT_API, suspend(admin.id))).status).toBe(409);
		const gone = { action: 'delete-account', account: admin.id, rule: 'asked' };
		expect((await admin.post(ADMIN_ACT_API, gone)).status).toBe(409);
		expect((await admin.session()).user).not.toHaveProperty('suspended');
	});

	it('gives Pro free and takes it back, with payments on or off', async () => {
		const [admin, helper] = await Promise.all([
			theAdmin(),
			signedIn('gives-time@example.com', 'GivesTime')
		]);
		const user = testEnv.ACCOUNT_USERS.get(testEnv.ACCOUNT_USERS.idFromName(helper.id));
		const off = { ...testEnv, PAYMENT_PROVIDER: undefined };
		const plan = async (env: PaymentEnv) => [
			await hasPlan(env, new URL(SITE), user),
			await fileRoom(env, new URL(SITE), user)
		];
		const free = [false, FILE_ROOM.free];
		const pro = [true, FILE_ROOM.pro];
		expect([await plan(off), await plan(testEnv)]).toEqual([free, free]);

		const give = { action: 'give-pro', account: helper.id, days: 90, reason: 'Testing' } as const;
		expect((await helper.post(ADMIN_ACT_API, give)).status).toBe(404);
		await act(admin, give);
		expect([await plan(off), await plan(testEnv)]).toEqual([pro, pro]);
		const session = await helper.session();
		expect(session.pro).toBe(true);
		expect(session.user?.given?.reason).toBe('Testing');
		expect(session.user!.given!.until! - Date.now()).toBeGreaterThan(89 * DAY_MS);
		expect(session.user?.notices).toMatchObject([{ action: 'give-pro', reason: 'Testing' }]);
		const { accounts } = (await (await admin.post(ACCOUNTS)).json()) as AdminAccountList;
		expect(accounts.find(({ id }) => id === helper.id)).toMatchObject({
			pro: true,
			given: { reason: 'Testing' }
		});
		expect((await log(admin))[0]).toMatchObject({ ...give, accountName: 'GivesTime' });

		await act(admin, { action: 'take-pro', account: helper.id });
		expect(await plan(off)).toEqual(free);
		expect((await helper.session()).user).not.toHaveProperty('given');
	});

	it('ends given Pro by itself, and leaves a plan someone pays for alone', async () => {
		const admin = await theAdmin();
		const payer = await signedIn('gives-money@example.com', 'GivesMoney');
		const user = testEnv.ACCOUNT_USERS.get(testEnv.ACCOUNT_USERS.idFromName(payer.id));
		await user.moderate({ give: { until: Date.now() - 1, reason: 'Testing', at: 0 } });
		expect((await payer.session()).pro).toBe(false);
		await goPro(payer);
		await act(admin, { action: 'give-pro', account: payer.id, days: null, reason: 'Testing' });
		await act(admin, { action: 'take-pro', account: payer.id });
		expect((await payer.session()).pro).toBe(true);
	});

	it('ends a listing and closes a room, and tells who ran it', async () => {
		const admin = await theAdmin();
		const host = await signedIn('rude-host@example.com', 'RudeHost');
		const { code, teller } = await publicRoom(host);
		await act(admin, { action: 'end-listing', room: code, ...broke });
		await teller.until(() => teller.last('listing')?.listing === null);
		const again = await admin.post(ADMIN_ACT_API, { action: 'end-listing', room: code, ...broke });
		expect(again.status).toBe(404);

		await act(admin, { action: 'close-room', room: code, ...broke });
		await teller.until(() => teller.last('closed'));
		expect((await host.session()).user?.notices).toMatchObject([
			{ action: 'end-listing' },
			{ action: 'close-room', ...broke }
		]);
	});

	it('closes the report it answers, and tells its sender once that something was done', async () => {
		const admin = await theAdmin();
		const [sender, about] = await Promise.all([
			signedIn('told-sender@example.com', 'ToldSender'),
			signedIn('told-about@example.com', 'ToldAbout')
		]);
		const report = async () => {
			const answer = await sender.post('/api/reports', {
				kind: 'removal',
				title: 'Harm',
				body: 'Words',
				about: { kind: 'account', id: 'ToldAbout' }
			});
			return ((await answer.json()) as CreatedReport).id;
		};
		const first = await report();
		await act(admin, { ...suspend(about.id), report: first });
		expect((await about.session()).user?.notices).toMatchObject([{ reported: true }]);
		await act(admin, { action: 'clear-profile', account: about.id, report: first, ...broke });
		const second = await report();
		await act(admin, { action: 'nothing', report: second });
		const { user } = await sender.session();
		expect(user?.notices).toMatchObject([
			{ report: first, acted: true },
			{ report: second, acted: false }
		]);
		// Nothing of what was done to someone else.
		expect(JSON.stringify(user)).not.toMatch(/suspend|threats|harassment/);

		const record = await admin.post(`/api/admin/accounts/${about.id}/record`);
		const { reports, acts } = (await record.json()) as AccountRecord;
		expect(reports.map(({ id, status }) => [id, status])).toEqual([
			[second, 'declined'],
			[first, 'done']
		]);
		expect(acts.map(({ action }) => action)).toEqual(['clear-profile', 'suspend']);
	});

	it('renames or deletes a reported group, and tells its members only that it closed', async () => {
		const admin = await theAdmin();
		const [owner, member] = await Promise.all([
			signedIn('group-owner@example.com', 'GroupOwner'),
			signedIn('group-member@example.com', 'GroupMember')
		]);
		const made = await owner.post('/api/friends/groups/create', { name: 'Vile Table' });
		const { code } = (await made.json()) as { code: string };
		await member.post('/api/friends/groups/join', { code });
		await owner.post('/api/friends/groups/approve', { code, id: member.id });
		const report = async (title: string) => {
			const answer = await member.post('/api/reports', {
				kind: 'removal',
				rule: 'harassment',
				title,
				body: 'Words',
				about: { kind: 'group', id: code }
			});
			return ((await answer.json()) as CreatedReport).id;
		};
		const [first, second] = [await report('Name'), await report('Again')];
		const groupsOf = async (who: Device) =>
			((await (await who.get('/api/friends/groups')).json()) as { groups: unknown[] }).groups;

		const rename = { action: 'rename-group', group: code, ...broke } as const;
		expect((await member.post(ADMIN_ACT_API, { ...rename, name: 'Mine' })).status).toBe(404);
		expect((await admin.post(ADMIN_ACT_API, rename)).status).toBe(400);
		await act(admin, { ...rename, name: 'A Table' });
		expect(await groupsOf(member)).toMatchObject([{ name: 'A Table' }]);
		expect((await owner.session()).user?.notices).toMatchObject([
			{ action: 'rename-group', ...broke }
		]);

		await act(admin, { action: 'delete-group', group: code, report: first, ...broke });
		expect(await groupsOf(member)).toEqual([]);
		expect(await groupsOf(owner)).toEqual([]);
		expect((await owner.session()).user?.notices).toMatchObject([
			{ action: 'rename-group' },
			{ action: 'delete-group', reported: true, ...broke }
		]);
		// Both reports of it are answered, and the member hears nothing of why.
		const { user } = await member.session();
		expect(user?.notices).toMatchObject([
			{ closedGroup: 'A Table' },
			{ report: first, acted: true },
			{ report: second, acted: true }
		]);
		expect(JSON.stringify(user)).not.toMatch(/threats|harassment/);
		const gone = await admin.post(ADMIN_ACT_API, {
			action: 'delete-group',
			group: code,
			...broke
		});
		expect(gone.status).toBe(404);
	});

	it('lets a suspended account start no group, and change none', async () => {
		const admin = await theAdmin();
		const who = await signedIn('group-rude@example.com', 'GroupRude');
		const made = await who.post('/api/friends/groups/create', { name: 'Before' });
		const { code } = (await made.json()) as { code: string };
		await act(admin, suspend(who.id));
		const create = await who.post('/api/friends/groups/create', { name: 'After' });
		expect(create.status).toBe(403);
		expect((await who.post('/api/friends/groups/rename', { code, name: 'Rude' })).status).toBe(403);
		expect((await who.post('/api/friends/groups/set-rules', { code, rules: null })).status).toBe(
			403
		);
	});

	it('deletes a reported call recording whole, and tells whose it was', async () => {
		const [admin, owner] = [await theAdmin(), await signedIn('recorder@example.com')];
		const id = 'd'.repeat(64);
		const message = { chat: RECORDING_CHAT, line: id, text: '2026-12-23 14:05 UTC' };
		const box = reportBox(testEnv);
		const draft = { kind: 'removal', title: 'Recorded', body: 'Me', message } as const;
		const report = (await box.add(draft, Date.now(), undefined, message))!;
		const acting = { action: 'delete-recording', report, ...broke } as const;
		// Never deleted as if it were a line of a chat.
		const asLine = { ...acting, action: 'delete-message' };
		expect((await admin.post(ADMIN_ACT_API, asLine)).status).toBe(404);

		const RECORDINGS = testEnv.RECORDINGS!;
		const people = { keys: {}, names: {}, startedAt: 1, ownerAccount: owner.id };
		await RECORDINGS.put(peopleKey(id), JSON.stringify(people));
		await RECORDINGS.put(ownedKey(owner.id, id), '');
		const url = new URL(ADMIN_ACT_API, SITE);
		const remove = (env = testEnv) =>
			handleAdminAct(
				new Request(url, {
					method: 'POST',
					headers: { Origin: SITE, 'Content-Type': 'application/json', Cookie: admin.cookie! },
					body: JSON.stringify(acting)
				}),
				env,
				url
			);
		// A server with nowhere to keep recordings says so.
		expect((await remove({ ...testEnv, RECORDINGS: undefined }))?.status).toBe(503);
		// Its game can't be told to stop, so nothing is deleted and the admin can try again.
		await RECORDINGS.put(peopleKey(id), JSON.stringify({ ...people, room: 'nowhere' }));
		expect((await remove())?.status).toBe(503);
		expect((await RECORDINGS.list({ prefix: 'rec/' })).objects).toHaveLength(1);
		await RECORDINGS.put(peopleKey(id), JSON.stringify(people));
		expect((await remove())?.status).toBe(200);
		expect((await RECORDINGS.list({ prefix: 'rec/' })).objects).toEqual([]);
		expect((await RECORDINGS.list({ prefix: 'owned/' })).objects).toEqual([]);
		expect((await owner.session()).user?.notices).toMatchObject([
			{ action: 'delete-recording', ...broke, reported: true }
		]);
	});

	it('writes down who did what and why, which outlives the account and ends after a year', async () => {
		const admin = await theAdmin();
		const target = await signedIn('logged@example.com', 'Logged');
		await act(admin, { action: 'delete-account', account: target.id, ...broke });
		// Until it is erased, its name is there for whoever may want to keep it.
		expect((await log(admin))[0].accountName).toBe('Logged');
		await deleteAccount(testEnv, new URL(SITE), target.id);
		const line = (await log(admin))[0];
		expect(line).toMatchObject({
			action: 'delete-account',
			admin: admin.id,
			account: target.id,
			accountName: null,
			...broke
		});
		expect(JSON.stringify(line)).not.toMatch(/logged@example|Logged/);
		const box = localReports(testEnv, 'log');
		await box.addLog({ at: 1, admin: admin.id, action: 'nothing' });
		await box.addLog({ at: 5, admin: admin.id, action: 'nothing' });
		await box.dropLog(5);
		expect((await box.log()).map(({ at }) => at)).toEqual([5]);
	});

	it('emails which rule and what happened, and how to have it looked at again', () => {
		const until = Date.UTC(2026, 11, 29);
		const suspended = suspendedEmail('a@example.com', { until, ...broke }, true).text;
		expect(suspended).toContain('December 29, 2026');
		expect(suspended).toContain('Someone reported this.');
		const deleted = deletedEmail('a@example.com', 'spam', broke.reason, false, UNTIL).text;
		expect(deleted).toContain('We found this ourselves.');
		for (const text of [suspended, deleted]) {
			expect(text).toContain(broke.reason);
			expect(text).toContain('support@');
		}
		expect(deletedEmail('a@example.com', 'asked', '', false, UNTIL).text).toContain('as you asked');
	});
});
