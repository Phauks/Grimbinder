import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
	FORUM_POSTS_API,
	FORUM_RULES_API,
	FORUM_RULES_AT,
	postPath,
	type ForumThread
} from '../src/lib/core/forum/forum.ts';
import type { AdminAccountList } from '../src/lib/core/protocol/account/admin-accounts-protocol.ts';
import {
	adminCopyPath,
	type RestoreResult
} from '../src/lib/core/protocol/account/admin-copies-protocol.ts';
import { CLOSED_DAYS, erasedAt } from '../src/lib/core/protocol/account/closing.ts';
import { ADMIN_ACT_API, type ActRequest } from '../src/lib/core/protocol/admin/act-protocol.ts';
import {
	MESSAGES_API,
	messageActionApi,
	type MessageAction,
	type MessagesResponse,
	type OpenedChat,
	type SentLine,
	type StartedChat
} from '../src/lib/core/protocol/messages/messages-protocol.ts';
import {
	RECORDING_CHAT,
	type CreatedReport
} from '../src/lib/core/protocol/reports/reports-protocol.ts';
import { sha256Hex } from '../src/lib/core/codes/hash.ts';
import { peopleKey } from '../src/lib/core/record/recording.ts';
import {
	TABLE_PICTURES_API,
	type TablePictureAnswer
} from '../src/lib/core/tabletop-simulator/pictures.ts';
import { itemPath } from '../src/lib/core/workshop/workshop.ts';
import { directoryStub, userStub } from './account/objects.ts';
import { ADMIN_COPIES_TAKE } from '../src/lib/core/protocol/account/admin-copies-protocol.ts';
import { utcText } from '../src/lib/core/text/dates.ts';
import { Device, FIRST_PASSWORD, signedIn, testEnv } from './testing/client.ts';
import { published } from './testing/publish.ts';
import { endOldData } from './time-limits.ts';

/** What an admin deletes: gone at once for everyone else, back if one of them keeps it, and
 * erased a week later (Trevor, 2026-12-27). */
vi.mock(import('../src/lib/core/forum/forum.ts'), async (original) => ({
	...(await original()),
	FORUM_OPEN: true
}));

type Person = Device & { id: string; name: string };

/** Another for each test, since an admin may delete only so many an hour. */
let admin: Device & { id: string };
let admins = 0;
let log: ReturnType<typeof vi.spyOn>;
beforeEach(async () => {
	admin = await signedIn(`admin-${++admins}@example.com`);
	log = vi.spyOn(console, 'log').mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

let people = 0;
async function newPerson(): Promise<Person> {
	const name = `closing${++people}`;
	const person = Object.assign(await signedIn(`${name}@example.com`, name), { name });
	await ok(person.put('/api/account/adult', { adult: true }));
	await ok(person.post(FORUM_RULES_API, { at: FORUM_RULES_AT }));
	return person;
}

async function ok<T>(asked: Promise<Response>): Promise<T> {
	const answer = await asked;
	expect(answer.ok, answer.url).toBe(true);
	return (await answer.json()) as T;
}

const act = (request: ActRequest) => ok<{ emailed: boolean }>(admin.post(ADMIN_ACT_API, request));
const spam = { rule: 'spam', reason: 'Adverts.' } as const;
const remove = (account: string, more: Partial<ActRequest> = {}) =>
	act({ action: 'delete-account', account, ...spam, ...more } as ActRequest);
const keep = (account: string) => act({ action: 'keep-account', account });

async function befriend(a: Person, b: Person): Promise<void> {
	await ok(a.post('/api/friends/requests', { username: b.name }));
	await ok(b.post('/api/friends/accept', { id: a.id }));
}
const message = <T>(who: Device, action: MessageAction, body: object) =>
	ok<T>(who.post(messageActionApi(action), body));
const said = async (who: Device, chat: string) =>
	(await message<OpenedChat>(who, 'open', { chat })).lines
		.filter((l) => !l.event)
		.map((l) => l.text);

/** Friends with a chat of three and one of two, and a post and a Workshop item of the first, which the other answered. */
async function together() {
	const [ann, ben, cat] = [await newPerson(), await newPerson(), await newPerson()];
	await befriend(ann, ben);
	await befriend(ann, cat);
	const { chat } = await message<StartedChat>(ann, 'start', { ids: [ben.id, cat.id] });
	for (const who of [ben, cat]) await message(who, 'answer', { chat, join: true });
	const { chat: pair } = await message<StartedChat>(ann, 'start', { ids: [ben.id] });
	await message(ann, 'send', { chat: pair, text: 'Just us' });
	const { line } = await message<SentLine>(ann, 'send', { chat, text: 'From Ann' });
	await message(ben, 'send', { chat, text: 'From Ben' });
	const words = { board: 'rulings', title: 'Two votes tie', text: 'Who dies?', game: 'werewolf' };
	const { post } = await ok<ForumThread>(ann.post(FORUM_POSTS_API, words));
	await ok(ben.post(postPath(post.n, 'reply'), { text: 'Nobody' }));
	const { id: item } = await published(ann);
	return { ann, ben, chat, pair, line: line.id, post: post.n, item };
}

const accounts = async () =>
	(await ok<AdminAccountList>(admin.post('/api/admin/accounts/list'))).accounts;
const signInAgain = async (person: Person) => {
	const device = new Device();
	const email = `${person.name}@example.com`;
	const answer = await device.post('/api/auth/password', { email, password: FIRST_PASSWORD });
	return { status: answer.status, words: await answer.text() };
};
const emails = (subject: string) =>
	log.mock.calls
		.map(([line]: unknown[]) => String(line))
		.filter((line: string) => line.startsWith('[preview email]') && line.includes(subject));

describe('an account an admin deleted', () => {
	it('is gone for everyone else, with what it wrote, and can’t be signed in to', async () => {
		const { ann, ben, chat, pair, post, item } = await together();
		await remove(ann.id);

		expect((await ann.session()).user).toBeNull();
		const again = await signInAgain(ann);
		expect(again.status).toBe(403);
		expect(again.words).toContain('This account is closed');
		expect((await ben.get(postPath(post))).status).toBe(200);
		const thread = (await (await ben.get(postPath(post))).json()) as ForumThread;
		expect(JSON.stringify(thread)).not.toMatch(new RegExp(`Who dies|Two votes|${ann.name}`));
		expect(thread.replies.map((r) => r.text)).toEqual(['Nobody']);
		expect((await ben.get(itemPath(item))).status).toBe(404);
		expect(await said(ben, chat)).toEqual(['From Ben']);
		// A chat with nobody else in it waits too.
		const { chats } = await ok<MessagesResponse>(ben.get(MESSAGES_API));
		expect(chats.map((each) => each.id)).not.toContain(pair);
		expect(JSON.stringify(chats)).not.toContain(ann.name);
		expect(await (await ben.get('/api/friends')).text()).not.toContain(ann.name);

		// Its person hears the day, and an admin sees whose it was and who did it.
		const until = erasedAt(Date.now());
		expect(emails('account was deleted')[0]).toContain(utcText(until));
		expect((await accounts()).find((a) => a.id === ann.id)).toMatchObject({
			username: ann.name,
			closing: { until, rule: 'spam' }
		});
	});

	it('comes back whole when an admin keeps it', async () => {
		const { ann, ben, chat, pair, post, item } = await together();
		const before = await (await ben.get(postPath(post))).json();
		await remove(ann.id);
		await message(ben, 'send', { chat, text: 'Are you there?' });
		await keep(ann.id);

		const { status } = await signInAgain(ann);
		expect(status).toBe(200);
		expect(await said(ben, chat)).toEqual(['From Ann', 'From Ben', 'Are you there?']);
		expect(await (await ben.get(postPath(post))).json()).toEqual(before);
		expect(await said(ben, pair)).toEqual(['Just us']);
		expect((await ben.get(itemPath(item))).status).toBe(200);
		expect(await (await ben.get('/api/friends')).text()).toContain(ann.name);
		expect((await accounts()).find((a) => a.id === ann.id)?.closing).toBeUndefined();
		expect(await directoryStub(testEnv)!.closing()).not.toContainEqual(
			expect.objectContaining({ id: ann.id })
		);
		expect(emails('account is open again')).toHaveLength(1);
		const twice = await admin.post(ADMIN_ACT_API, { action: 'keep-account', account: ann.id });
		expect(twice.status).toBe(409);
	});

	it('is erased a week later, and not before', async () => {
		const { ann, ben, chat, pair, post, item } = await together();
		await remove(ann.id);
		const until = erasedAt(Date.now());
		expect(until - Date.now()).toBeGreaterThanOrEqual(CLOSED_DAYS * 86_400_000 - 1000);
		await endOldData(testEnv, until - 1);
		expect((await userStub(testEnv, ann.id).standing()).state).toBe('closed');

		await endOldData(testEnv, until);
		expect((await userStub(testEnv, ann.id).standing()).state).toBe('gone');
		expect((await accounts()).some((a) => a.id === ann.id)).toBe(false);
		expect(await directoryStub(testEnv)!.closing()).not.toContainEqual(
			expect.objectContaining({ id: ann.id })
		);
		expect(
			(await admin.post(ADMIN_ACT_API, { action: 'keep-account', account: ann.id })).status
		).toBe(404);
		expect(await said(ben, chat)).toEqual(['From Ben']);
		expect((await ben.post(messageActionApi('open'), { chat: pair })).status).toBe(404);
		expect((await ben.get(postPath(post))).status).toBe(200);
		expect((await ben.get(itemPath(item))).status).toBe(404);
		// Its name and email are free again.
		const next = await signedIn(`${ann.name}@example.com`, ann.name);
		expect(next.id).not.toBe(ann.id);
	});

	it('never gets back what it was reported for', async () => {
		const { ann, ben, chat, line } = await together();
		const report = async (id: string) => {
			const draft = { kind: 'removal', title: 'This', body: 'Words', message: { chat, line: id } };
			return (await ok<CreatedReport>(ben.post('/api/reports', { ...draft, rule: 'spam' }))).id;
		};
		const { line: second } = await message<SentLine>(ann, 'send', { chat, text: 'Worse' });
		const first = await report(line);
		await remove(ann.id, { report: first });
		await keep(ann.id);
		expect(await said(ben, chat)).not.toContain('From Ann');
		expect(await said(ben, chat)).toContain('Worse');

		// The worst rules take down everything still reported.
		await report(second.id);
		await remove(ann.id, { rule: 'minors' });
		await keep(ann.id);
		expect(await said(ben, chat)).toEqual(expect.not.arrayContaining(['From Ann', 'Worse']));
	});

	/** Reports something of theirs; the report's number. */
	const reported = async (who: Person, draft: object) =>
		(
			await ok<CreatedReport>(
				who.post('/api/reports', {
					kind: 'removal',
					title: 'This',
					body: 'Words',
					rule: 'spam',
					...draft
				})
			)
		).id;

	it('gets a reported Workshop item back hidden, and none for the worst rules', async () => {
		const { ann, ben, item } = await together();
		const { id: other } = await published(ann, { name: 'Fine' });
		const { id: answered } = await published(ann, { name: 'Answered' });
		const about = (id: string) => ({ kind: 'workshop', about: { kind: 'item', id } });
		const nothing = { action: 'nothing', report: await reported(ben, about(answered)) } as const;
		await act(nothing);
		await reported(ben, about(item));
		await remove(ann.id);
		await keep(ann.id);
		const open = async (id: string) => (await ben.get(itemPath(id))).status;
		expect([await open(item), await open(other), await open(answered)]).toEqual([404, 200, 200]);
		// An admin decides about it.
		await ok(admin.post(`${itemPath(item)}/hide`, { hidden: false }));
		expect(await open(item)).toBe(200);

		await remove(ann.id, { rule: 'minors' });
		await keep(ann.id);
		expect([await open(item), await open(other)]).toEqual([404, 200]);
		expect((await admin.post(`${itemPath(item)}/hide`, { hidden: false })).status).toBe(404);
	});

	it('loses a reported recording first, and stays open when that can’t go', async () => {
		const { ann, ben } = await together();
		const RECORDINGS = testEnv.RECORDINGS!;
		const id = 'e'.repeat(64);
		const people = { keys: {}, names: {}, startedAt: 1, ownerAccount: ann.id };
		const put = (more: object = {}) =>
			RECORDINGS.put(peopleKey(id), JSON.stringify({ ...people, ...more }));
		await put();
		await reported(ben, { message: { chat: RECORDING_CHAT, line: id } });
		// The game that made it can't be told to stop.
		await put({ room: 'nowhere' });
		const asked = { action: 'delete-account', account: ann.id, rule: 'intimate', reason: 'Words' };
		expect((await admin.post(ADMIN_ACT_API, asked)).status).toBe(503);
		expect((await ann.session()).user?.id).toBe(ann.id);
		expect(await RECORDINGS.head(peopleKey(id))).not.toBeNull();

		await put();
		await act(asked as ActRequest);
		expect(await RECORDINGS.head(peopleKey(id))).toBeNull();
		await keep(ann.id);
		expect(await RECORDINGS.head(peopleKey(id))).toBeNull();
	});

	it('has no pictures online while it is closed, or ever for the worst rules', async () => {
		const { ann } = await together();
		const bytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]);
		const { path } = await ok<TablePictureAnswer>(
			ann.fetch(`${TABLE_PICTURES_API}/${await sha256Hex(bytes)}`, {
				method: 'PUT',
				raw: bytes,
				headers: { 'Content-Type': 'application/octet-stream' }
			})
		);
		const open = async () => (await new Device().get(path)).status;
		expect(await open()).toBe(200);
		await remove(ann.id);
		expect(await open()).toBe(404);
		await keep(ann.id);
		expect(await open()).toBe(200);
		await remove(ann.id, { rule: 'intimate' });
		await keep(ann.id);
		expect(await open()).toBe(404);
	});

	it('isn’t put back from a backup, which would leave two of it', async () => {
		const { ann, item } = await together();
		const { copy } = await ok<{ copy: { id: string } }>(admin.post(ADMIN_COPIES_TAKE));
		await remove(ann.id);
		const asked = { accounts: [ann.id], items: [item], reports: [], games: false, replace: false };
		const { problems } = await ok<RestoreResult>(
			admin.post(adminCopyPath(copy.id, 'restore'), asked)
		);
		expect(problems).toEqual([
			{ id: ann.id, problem: 'closed' },
			{ id: item, problem: 'closed' }
		]);
	});
});

describe('a group an admin deleted', () => {
	const groups = async (who: Device) =>
		(await ok<{ groups: { name: string }[] }>(who.get('/api/friends/groups'))).groups;
	async function newGroup() {
		const [owner, member] = [await newPerson(), await newPerson()];
		const made = await ok<{ code: string }>(
			owner.post('/api/friends/groups/create', { name: 'The Circle' })
		);
		const { code } = made;
		await member.post('/api/friends/groups/join', { code });
		await owner.post('/api/friends/groups/approve', { code, id: member.id });
		return { owner, member, code };
	}

	it('comes back to its members when an admin keeps it, and its owner hears', async () => {
		const { owner, member, code } = await newGroup();
		await act({ action: 'delete-group', group: code, ...spam } as ActRequest);
		expect([await groups(owner), await groups(member)]).toEqual([[], []]);
		await act({ action: 'keep-group', group: code } as ActRequest);
		for (const who of [owner, member])
			expect(await groups(who)).toMatchObject([{ name: 'The Circle' }]);
		expect((await owner.session()).user?.notices).toMatchObject([
			{ action: 'delete-group' },
			{ action: 'keep-group' }
		]);
	});

	it('is erased a week later', async () => {
		const { member, code } = await newGroup();
		await act({ action: 'delete-group', group: code, ...spam } as ActRequest);
		await endOldData(testEnv, erasedAt(Date.now()));
		expect(await groups(member)).toEqual([]);
		const late = await admin.post(ADMIN_ACT_API, { action: 'keep-group', group: code });
		expect(late.status).toBe(404);
	});
});
