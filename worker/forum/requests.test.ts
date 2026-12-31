import { runInDurableObject } from 'cloudflare:test';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
	FORUM_LIST_API,
	FORUM_POSTS_API,
	FORUM_RULES_API,
	FORUM_RULES_AT,
	postPath,
	requestPath,
	type ForumAction,
	type ForumList,
	type ForumListRequest,
	type ForumThread
} from '../../src/lib/core/forum/forum.ts';
import { ADMIN_ACT_API } from '../../src/lib/core/protocol/admin/act-protocol.ts';
import {
	REPORTS_API,
	reportScriptPath,
	type CreatedReport,
	type ReportList
} from '../../src/lib/core/protocol/reports/reports-protocol.ts';
import { accountExport } from '../account/export.ts';
import { endOldData } from '../time-limits.ts';
import { ADMIN_EMAIL, Device, signedIn, testEnv } from '../testing/client.ts';

/** App requests (Trevor, 2026-12-25: "one board for every request"), through the real routes. */
type Person = Device & { id: string; name: string };
let people = 0;
async function newPerson(email?: string): Promise<Person> {
	const name = `asker${++people}`;
	const person = Object.assign(await signedIn(email ?? `${name}@example.com`, name), { name });
	await person.put('/api/account/adult', { adult: true });
	await person.post(FORUM_RULES_API, { at: FORUM_RULES_AT });
	return person;
}

const words = { title: 'The timer rings on', text: 'I paused it and it rang.' };
const sent = {
	page: '/game',
	build: 'v2',
	device: 'A tablet',
	details: 'Problem log',
	script: '["chef"]',
	scriptName: 'My script'
};
const json = async <T>(answer: Response | Promise<Response>) => (await (await answer).json()) as T;

async function post(who: Device, change: object = {}): Promise<number> {
	const body = { board: 'requests', ask: 'fix', ...words, sent, ...change };
	return (await json<ForumThread>(who.post(FORUM_POSTS_API, body))).post.n;
}
const keep = async (who: Device, change: object = {}) =>
	(
		await json<CreatedReport>(
			who.post(REPORTS_API, {
				kind: 'bug',
				title: words.title,
				body: words.text,
				contact: 'me@example.com',
				...sent,
				...change
			})
		)
	).id;
const open = (who: Device, path: string) => json<ForumThread>(who.get(path));
const act = (who: Device, id: number, action: ForumAction, body: object = {}) =>
	who.post(requestPath(id, action), body);
const list = (who: Device, asked: Partial<ForumListRequest> = {}) =>
	json<ForumList>(who.post(FORUM_LIST_API, { page: 1, board: 'requests', ...asked }));
const titles = async (who: Device, asked?: Partial<ForumListRequest>) =>
	(await list(who, asked)).posts.map((each) => each.title);
const box = () => testEnv.REPORTS.get(testEnv.REPORTS.idFromName('all'));

let ann: Person, ben: Person, admin: Person;
beforeAll(async () => {
	admin = await newPerson(ADMIN_EMAIL);
}, 60_000);
beforeEach(async () => {
	[ann, ben] = [await newPerson(), await newPerson()];
});

describe('a request everyone reads', () => {
	it('shows what it was sent with to its writer and the admins alone', async () => {
		const n = await post(ann);
		const seen = await open(ben, postPath(n));
		expect(seen.post.request).toEqual({ ask: 'fix', status: 'new' });
		expect(seen.words.text).toBe(words.text);
		expect(JSON.stringify(seen)).not.toContain('A tablet');
		for (const who of [ann, admin]) {
			const { sent: part } = await open(who, postPath(n));
			expect(part).toMatchObject({ page: '/game', details: 'Problem log', hasScript: true });
			expect((await who.get(reportScriptPath(part!.report))).status).toBe(200);
		}
		const { sent: part } = await open(ann, postPath(n));
		expect((await ben.get(reportScriptPath(part!.report))).status).toBe(404);
	});

	it('keeps none of its words with the reports, so a nightly copy has none', async () => {
		const n = await post(ann, { title: 'Only in the forum' });
		const row = await box().sentWith({ post: n });
		expect([row?.title, row?.body]).toEqual(['', '']);
		expect(await box().reportIds()).not.toContain(row!.id);
	});

	it('is refused for a stopped word others would read, not for one only admins do', async () => {
		const bad = { board: 'requests', ask: 'fix', ...words, text: 'you f4ggot', sent };
		expect((await ann.post(FORUM_POSTS_API, bad)).status).toBe(422);
		const n = await post(ann, { sent: { ...sent, details: 'Typed: f4ggot' } });
		expect((await open(ann, postPath(n))).sent?.details).toBe('Typed: f4ggot');
	});

	it('takes its status from an admin, and is found by it', async () => {
		const n = await post(ann, { title: 'Almost there' });
		expect((await ann.post(postPath(n, 'status'), { status: 'done' })).status).toBe(403);
		expect((await admin.post(postPath(n, 'status'), { status: 'sold' })).status).toBe(400);
		const marked = await json<ForumThread>(
			admin.post(postPath(n, 'status'), { status: 'in-progress' })
		);
		expect(marked.post.request?.status).toBe('in-progress');
		expect((await box().sentWith({ post: n }))?.status).toBe('in-progress');
		expect(await titles(ben, { status: 'in-progress' })).toContain('Almost there');
		expect(await titles(ben, { status: 'new' })).not.toContain('Almost there');
	});

	it('asks for something, and stays on its board', async () => {
		expect((await ann.post(FORUM_POSTS_API, { board: 'requests', ...words })).status).toBe(400);
		const n = await post(ann);
		const moved = { ...words, board: 'general' };
		expect((await ann.post(postPath(n, 'edit'), moved)).status).toBe(404);
		const edited = { ...words, board: 'requests', ask: 'feature' };
		const { post: after } = await json<ForumThread>(ann.post(postPath(n, 'edit'), edited));
		expect(after.request?.ask).toBe('feature');
	});

	it('takes what it was sent with along when it is deleted, by its writer or an admin', async () => {
		const [mine, theirs] = [await post(ann), await post(ann)];
		await ann.post(postPath(mine, 'remove'));
		const deleted = { action: 'delete-post', post: String(theirs), rule: 'spam', reason: 'Advert' };
		expect((await admin.post(ADMIN_ACT_API, deleted)).status).toBe(200);
		expect(await box().sentWith({ post: mine })).toBeUndefined();
		expect(await box().sentWith({ post: theirs })).toBeUndefined();
	});
});

describe('a request kept private', () => {
	it('is listed and opened by its writer and the admins alone', async () => {
		const id = await keep(ann, { title: 'Paid twice' });
		expect(await titles(ann)).toContain('Paid twice');
		expect(await titles(admin)).toContain('Paid twice');
		expect(await titles(ben)).not.toContain('Paid twice');
		expect((await ben.get(requestPath(id))).status).toBe(404);
		expect((await act(ben, id, 'reply', { text: 'Hello' })).status).toBe(404);
		expect((await new Device().get(requestPath(id))).status).toBe(401);
		const thread = await open(ann, requestPath(id));
		expect(thread.post.request).toEqual({ ask: 'fix', status: 'new', private: true });
		expect(thread.sent?.contact).toBe('me@example.com');
		// The admins' list of reports has only what someone reported as harmful.
		const { reports } = await json<ReportList>(admin.get(REPORTS_API));
		expect(reports.map((each) => each.id)).not.toContain(id);
	});

	it('is answered by an admin, and changed by its writer', async () => {
		const id = await keep(ann);
		await act(admin, id, 'reply', { text: 'Which device?' });
		await act(ann, id, 'reply', { text: 'My tablet' });
		await act(ann, id, 'edit', { board: 'requests', ask: 'answer', title: 'Why?', text: 'So' });
		const { post: after, replies } = await open(admin, requestPath(id));
		expect(replies.map((reply) => reply.text)).toEqual(['Which device?', 'My tablet']);
		expect([after.title, after.request?.ask, after.replies]).toEqual(['Why?', 'answer', 2]);
		expect((await act(admin, id, 'edit', { reply: replies[1].id, text: 'No' })).status).toBe(404);
		expect((await act(ann, id, 'remove', { reply: replies[0].id })).status).toBe(404);
		expect((await act(ann, id, 'status', { status: 'done' })).status).toBe(403);
		expect((await act(admin, id, 'status', { status: 'done' })).status).toBe(200);
		expect((await act(ann, id, 'remove')).status).toBe(200);
		expect((await admin.get(requestPath(id))).status).toBe(404);
	});

	it('takes no age, no name and no rules, and comes from a suspended account too', async () => {
		const young = await signedIn('young@example.com');
		const id = await keep(young, { title: 'From someone younger' });
		expect(await titles(young)).toEqual(['From someone younger']);
		expect((await open(young, requestPath(id))).words.mine).toBe(true);
		expect((await young.post(FORUM_LIST_API, { page: 1 })).status).toBe(403);
		const suspend = { action: 'suspend', days: 1, rule: 'harassment', reason: 'Rude.' };
		await admin.post(ADMIN_ACT_API, { ...suspend, account: ann.id });
		expect(
			(await ann.post(FORUM_POSTS_API, { board: 'requests', ask: 'fix', ...words })).status
		).toBe(403);
		expect(await keep(ann)).toBeGreaterThan(0);
	});

	it('keeps an application to help as one, and takes it only from an account', async () => {
		const role = { kind: 'apply', title: 'Moderator application', contact: undefined };
		const nobody = new Device();
		expect((await nobody.post(REPORTS_API, { ...role, body: 'Me' })).status).toBe(401);
		const id = await keep(ann, role);
		expect((await open(admin, requestPath(id))).post.request).toEqual({
			ask: 'fix',
			status: 'new',
			private: true,
			application: true
		});
		expect((await ben.get(requestPath(id))).status).toBe(404);
		// Whatever the edit form asks, it stays an application.
		await act(ann, id, 'edit', { board: 'requests', ask: 'feature', title: 'Mod', text: 'More' });
		const { post: after } = await open(ann, requestPath(id));
		expect(after.request?.application).toBe(true);
	});

	it('says when it came without an account', async () => {
		const id = await keep(new Device(), { title: 'Nobody signed in' });
		expect((await open(admin, requestPath(id))).post.request?.signedOut).toBe(true);
	});

	it('is among its writer’s own posts, and not among an admin’s', async () => {
		await keep(ann, { title: 'Only ours' });
		const n = await post(ann, { title: 'Everyone’s' });
		const mine = { board: undefined, mine: true };
		expect(await list(ann, mine)).toMatchObject({ count: 2, pages: 1 });
		expect((await list(ann, mine)).posts[0].n).toBe(n);
		expect(await titles(admin, mine)).not.toContain('Only ours');
	});

	it('shares the pages of the list with the forum, the latest first', async () => {
		// Kept straight in the box: sending more than a few a minute is refused.
		const kept = { kind: 'bug', title: 'Kept', body: 'Words' } as const;
		const now = Date.now();
		for (let i = 0; i < 18; i++) {
			await box().add({ ...kept, title: `Kept ${i}` }, now + i * 1000, ann.id);
		}
		for (let i = 0; i < 4; i++) {
			await post(ann, { title: `Shared ${i}` });
			await post(ben, { title: `Shared ${i + 4}` });
		}
		const [first, second] = [await list(ann), await list(ann, { page: 2 })];
		expect(first.posts).toHaveLength(20);
		const both = [...first.posts, ...second.posts];
		const times = both.map((each) => each.lastAt);
		expect(times).toEqual([...times].sort((a, b) => b - a));
		const names = both.map((each) => each.title);
		expect(names.filter((name) => name.startsWith('Kept'))).toHaveLength(18);
		expect(new Set(names.filter((name) => name.startsWith('Shared'))).size).toBe(8);
		expect(await titles(ann, { search: 'Kept 11' })).toEqual(['Kept 11']);
	});
});

describe('how long requests are kept', () => {
	it('goes two years after it was sent when nobody closed it, and a year after it was', async () => {
		const [old, kept] = [await keep(ann), await keep(ann)];
		const n = await post(ann);
		await act(admin, old, 'reply', { text: 'Soon' });
		const DAY = 24 * 60 * 60 * 1000;
		await runInDurableObject(box(), (_, { storage }) => {
			storage.sql.exec(
				'UPDATE reports SET created_at = ? WHERE id = ? OR post = ?',
				Date.now() - 731 * DAY,
				old,
				n
			);
		});
		await endOldData(testEnv, Date.now());
		expect((await admin.get(requestPath(old))).status).toBe(404);
		expect((await admin.get(requestPath(kept))).status).toBe(200);
		// The post stays, without what it was sent with.
		const left = await open(ann, postPath(n));
		expect([left.words.text, left.sent]).toEqual([words.text, undefined]);
	});

	it('is in its sender’s own copy, both parts, and goes with the account', async () => {
		const [id, n] = [await keep(ann, { title: 'Kept' }), await post(ann)];
		await act(ann, id, 'reply', { text: 'One more thing' });
		const copy = JSON.stringify(await accountExport(testEnv, ann.id));
		for (const each of ['Kept', 'One more thing', 'Problem log', words.text])
			expect(copy).toContain(each);
		expect((await ann.fetch('/api/account', { method: 'DELETE', body: {} })).ok).toBe(true);
		expect((await admin.get(requestPath(id))).status).toBe(404);
		expect(await box().sentWith({ post: n })).toBeUndefined();
	});
});
