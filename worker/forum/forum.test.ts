import { runInDurableObject } from 'cloudflare:test';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
	FORUM_LIST_API,
	FORUM_POSTS_API,
	FORUM_RULES_API,
	FORUM_CHAT,
	FORUM_RULES_AT,
	forumLine,
	POSTS_A_DAY,
	postPath,
	type ForumAction,
	type ForumList,
	type ForumListRequest,
	type ForumPlace,
	type ForumThread
} from '../../src/lib/core/forum/forum.ts';
import * as core from '../../src/lib/core/forum/forum.ts';
import {
	REPORTS_API,
	type CreatedReport,
	type ReportList
} from '../../src/lib/core/protocol/reports/reports-protocol.ts';
import { ADMIN_ACT_API } from '../../src/lib/core/protocol/admin/act-protocol.ts';
import { endOldData } from '../time-limits.ts';
import { ADMIN_EMAIL, Device, signedIn, testEnv } from '../testing/client.ts';

/** The forum (Trevor, 2026-12-23), through the real routes and object, open to everyone. */
vi.mock(import('../../src/lib/core/forum/forum.ts'), async (original) => ({
	...(await original()),
	FORUM_OPEN: true
}));

type Person = Device & { id: string; name: string };

let people = 0;
/** Someone who may write: named, 18 or over, and with the rules accepted. */
async function newPerson(email?: string): Promise<Person> {
	const name = `writer${++people}`;
	const person = Object.assign(await signedIn(email ?? `${name}@example.com`, name), { name });
	expect((await person.put('/api/account/adult', { adult: true })).status).toBe(200);
	expect((await person.post(FORUM_RULES_API, { at: FORUM_RULES_AT })).status).toBe(200);
	return person;
}

const post = { board: 'rulings', title: 'Two votes tie', text: 'Who dies?', game: 'werewolf' };

async function start(who: Device, change: object = {}): Promise<number> {
	const answer = await who.post(FORUM_POSTS_API, { ...post, ...change });
	expect(answer.status).toBe(200);
	return ((await answer.json()) as ForumThread).post.n;
}
const act = (who: Device, n: number, action: ForumAction, body: object = {}) =>
	who.post(postPath(n, action), body);
async function done(who: Device, n: number, action: ForumAction, body: object = {}) {
	const answer = await act(who, n, action, body);
	expect(answer.status, action).toBe(200);
	return (await answer.json()) as ForumThread;
}
const open = async (who: Device, n: number) =>
	(await (await who.get(postPath(n))).json()) as ForumThread;
async function list(who: Device, asked: Partial<ForumListRequest> = {}): Promise<ForumList> {
	return (await who.post(FORUM_LIST_API, { page: 1, ...asked })).json();
}
const numbers = async (who: Device, asked?: Partial<ForumListRequest>) =>
	(await list(who, asked)).posts.map((p) => p.n);
const texts = (thread: ForumThread) => thread.replies.map((r) => r.text);

/** What someone was told, without when. */
async function notices(who: Device): Promise<object[]> {
	const { user } = await who.session();
	return (user?.notices ?? []).map((notice) =>
		Object.fromEntries(Object.entries(notice).filter(([key]) => key !== 'at' && key !== 'id'))
	);
}

const stub = () => testEnv.FORUMS.get(testEnv.FORUMS.idFromName('all'));

let ann: Person, ben: Person, admin: Person;
beforeAll(async () => {
	admin = await newPerson(ADMIN_EMAIL);
}, 60_000);
// New people for each test, so what one writes never counts against the next one's limits.
beforeEach(async () => {
	[ann, ben] = [await newPerson(), await newPerson()];
});

describe('who may read and write', () => {
	it('is closed to signed-out people', async () => {
		expect((await new Device().post(FORUM_LIST_API, { page: 1 })).status).toBe(401);
	});

	// Trevor, 2026-12-23, asked whether to block suspended people here too: "Yes, block those too".
	it('takes no writing from a suspended account, which still reads and deletes its own', async () => {
		const n = await start(ann);
		const id = (await ann.session()).user!.id;
		const suspend = {
			action: 'suspend',
			account: id,
			days: 1,
			rule: 'harassment',
			reason: 'Rude.'
		};
		expect((await admin.post(ADMIN_ACT_API, suspend)).status).toBe(200);
		expect((await ann.post(FORUM_POSTS_API, post)).status).toBe(403);
		expect((await act(ann, n, 'reply', { text: 'Me again' })).status).toBe(403);
		expect((await act(ann, n, 'edit', { ...post, text: 'Changed' })).status).toBe(403);
		expect((await open(ann, n)).words.text).toBe('Who dies?');
		expect((await act(ann, n, 'remove')).status).toBe(200);
	});

	it('takes 18 or over to read, and a name and the rules as well to write', async () => {
		const cat = await signedIn('cat@example.com');
		const n = await start(ann);
		expect((await cat.get(postPath(n))).status).toBe(403);
		expect((await cat.post(FORUM_LIST_API, { page: 1 })).status).toBe(403);
		await cat.put('/api/account/adult', { adult: true });
		expect((await open(cat, n)).words.text).toBe('Who dies?');
		const attempt = async () => (await cat.post(FORUM_POSTS_API, post)).status;
		expect(await attempt()).toBe(409);
		await cat.put('/api/account/username', { username: 'cat' });
		expect(await attempt()).toBe(409);
		expect((await list(cat)).accepted).toBe(false);
		// Rules read before they last changed don't count.
		expect((await cat.post(FORUM_RULES_API, { at: FORUM_RULES_AT - 1 })).status).toBe(409);
		await cat.post(FORUM_RULES_API, { at: FORUM_RULES_AT });
		expect(await attempt()).toBe(200);
	});

	it('takes only so many posts a day from one account', async () => {
		const dan = await newPerson();
		for (let i = 0; i < POSTS_A_DAY; i++) await start(dan);
		expect((await dan.post(FORUM_POSTS_API, post)).status).toBe(429);
	});

	it('leaves News to admins', async () => {
		expect((await ann.post(FORUM_POSTS_API, { ...post, board: 'news' })).status).toBe(403);
		const n = await start(ann);
		expect((await act(ann, n, 'edit', { ...post, board: 'news' })).status).toBe(403);
		expect((await open(ann, await start(admin, { board: 'news' }))).post.board).toBe('news');
	});

	it('never sends an account id', async () => {
		const n = await start(ann);
		await done(ben, n, 'reply', { text: 'Nobody.' });
		for (const answer of [
			await ben.get(postPath(n)),
			await ben.post(FORUM_LIST_API, { page: 1 })
		]) {
			const sent = await answer.text();
			expect(sent).toContain(ann.name);
			expect(sent).not.toContain(ann.id);
			expect(sent).not.toContain(ben.id);
		}
	});

	it('shows web addresses as links only from accounts a week old', async () => {
		const n = await start(ann);
		expect((await open(ben, n)).words.links).toBe(false);
	});
});

describe('the list', () => {
	it('puts the latest activity first, under what is pinned, and finds by board, game and words', async () => {
		const eve = await newPerson();
		const first = await start(eve, {
			title: 'Harbour Town 100%',
			board: 'workshop',
			game: undefined
		});
		const second = await start(eve, { title: 'Harbour Lane', game: 'mafia' });
		expect(await numbers(ann, { search: 'harbour' })).toEqual([second, first]);
		await done(ben, first, 'reply', { text: 'Nice.' });
		expect(await numbers(ann, { search: 'harbour' })).toEqual([first, second]);
		expect((await act(ann, second, 'pin', { on: true })).status).toBe(403);
		await done(admin, second, 'pin', { on: true });
		expect(await numbers(ann, { search: 'harbour' })).toEqual([second, first]);
		expect(await numbers(ann, { search: 'harbour', board: 'workshop' })).toEqual([first]);
		expect(await numbers(ann, { search: 'harbour', game: 'mafia' })).toEqual([second]);
		expect(await numbers(ann, { search: '0%' })).toEqual([first]);
		expect(await numbers(ann, { search: 'h_rbour' })).toEqual([]);
		await done(admin, second, 'pin', { on: false });
	});

	it('comes in pages, and a page past the end is the last', async () => {
		await runInDurableObject(stub(), (_, state) => {
			for (let i = 0; i < 25; i++) {
				state.storage.sql.exec(
					`INSERT INTO post (account, username, board, title, text, links, at, last_at)
						VALUES ('x', 'x', 'general', 'Paged', '', 0, 1, 1)`
				);
			}
		});
		expect((await list(ann, { search: 'paged' })).posts).toHaveLength(core.POSTS_A_PAGE);
		const last = await list(ann, { search: 'paged', page: 9 });
		expect(last).toMatchObject({ page: 2, pages: 2, count: 25 });
		expect(last.posts).toHaveLength(5);
	});

	it('holds the later pages as they were when the first came, whoever writes since', async () => {
		const at = Date.now() - 60_000;
		await runInDurableObject(stub(), (_, state) => {
			for (let i = 0; i < 30; i++) {
				state.storage.sql.exec(
					`INSERT INTO post (account, username, board, title, text, links, at, last_at)
						VALUES ('x', 'x', 'general', 'Held', '', 0, ?, ?)`,
					at - i,
					at - i
				);
			}
		});
		const first = await list(ann, { search: 'held' });
		const next = await list(ann, { search: 'held', page: 2, asOf: first.asOf });
		// The last post there is answered, and a new one comes: both would push the pages along.
		await done(ben, next.posts.at(-1)!.n, 'reply', { text: 'Up it goes.' });
		const fresh = await start(ben, { title: 'Held too' });
		const again = await list(ann, { search: 'held', page: 2, asOf: first.asOf });
		expect(again.posts.map((p) => p.n)).toEqual(next.posts.map((p) => p.n));
		expect(again).toMatchObject({ count: 30, asOf: first.asOf });
		expect(again.posts.at(-1)!.replies).toBe(1);
		// The first page always shows what is new.
		const now = await numbers(ann, { search: 'held', asOf: first.asOf });
		expect(now.slice(0, 2)).toEqual([fresh, next.posts.at(-1)!.n]);
	});

	it('finds someone’s own posts, and nobody else’s', async () => {
		const [mine, theirs] = [await start(ann), await start(ben)];
		expect(await numbers(ann, { mine: true })).toEqual([mine]);
		expect(await numbers(ben, { mine: true, board: 'rulings' })).toEqual([theirs]);
		expect(await numbers(ben, { mine: true, board: 'workshop' })).toEqual([]);
	});
});

describe('a post', () => {
	it('keeps replies one level deep, and its writer marks the answer', async () => {
		const n = await start(ann);
		await done(ben, n, 'reply', { text: 'one' });
		const thread = await done(ann, n, 'reply', { text: 'two' });
		const [one] = thread.replies;
		await done(ann, n, 'reply', { text: 'under one', under: one.id });
		const under = (await open(ann, n)).replies[1];
		const all = await done(ben, n, 'reply', { text: 'also under one', under: under.id });
		expect(texts(all)).toEqual(['one', 'under one', 'also under one', 'two']);
		expect(all.replies.map((r) => r.under)).toEqual([undefined, one.id, one.id, undefined]);

		expect((await act(ben, n, 'settle', { reply: one.id })).status).toBe(404);
		expect((await done(ann, n, 'settle', { reply: one.id })).post.settled).toBe(true);
		expect((await open(ben, n)).replies.map((r) => r.settled)).toEqual([true, false, false, false]);
		expect((await done(ann, n, 'settle', { reply: null })).post.settled).toBe(false);
	});

	it('is edited only by whoever wrote it', async () => {
		const n = await start(ann);
		const [reply] = (await done(ben, n, 'reply', { text: 'first' })).replies;
		expect((await act(ben, n, 'edit', { ...post, text: 'mine now' })).status).toBe(404);
		expect((await act(ann, n, 'edit', { reply: reply.id, text: 'mine now' })).status).toBe(404);
		await done(ann, n, 'edit', { ...post, title: 'Three votes tie' });
		const after = await done(ben, n, 'edit', { reply: reply.id, text: 'second' });
		expect(after.post.title).toBe('Three votes tie');
		expect(texts(after)).toEqual(['second']);
		expect(after.replies[0].editedAt).toBeGreaterThan(0);
	});

	it('never takes a reply id it cannot read for the post itself', async () => {
		const n = await start(ann);
		expect((await act(ann, n, 'remove', { reply: 'nonsense' })).status).toBe(400);
		expect((await open(ann, n)).words.text).toBe('Who dies?');
	});

	it('closed by an admin, takes no replies', async () => {
		const n = await start(ann);
		expect((await act(ann, n, 'close', { on: true })).status).toBe(403);
		await done(admin, n, 'close', { on: true });
		expect((await act(ben, n, 'reply', { text: 'late' })).status).toBe(409);
		await done(admin, n, 'close', { on: false });
		await done(ben, n, 'reply', { text: 'in time' });
	});
});

describe('deleting', () => {
	it('takes the words away and leaves others’ replies, until none is left', async () => {
		const n = await start(ann);
		const [reply] = (await done(ben, n, 'reply', { text: 'theirs' })).replies;
		await done(ann, n, 'reply', { text: 'under', under: reply.id });
		expect((await act(ben, n, 'remove')).status).toBe(404);
		const left = await done(ann, n, 'remove');
		expect(left.post).toMatchObject({ title: '', replies: 2 });
		expect(left.post.writer).toBeUndefined();
		expect(left.words.text).toBe('');
		// Ben's reply goes; its place stays for Ann's under it.
		expect(texts(await done(ben, n, 'remove', { reply: reply.id }))).toEqual(['', 'under']);
		const last = (await open(ann, n)).replies[1];
		expect(await done(ann, n, 'remove', { reply: last.id })).toBeNull();
		expect((await ann.get(postPath(n))).status).toBe(404);
	});

	it('by an admin gives the writer the reason', async () => {
		const n = await start(ann);
		const [reply] = (await done(ben, n, 'reply', { text: 'spam' })).replies;
		expect((await act(admin, n, 'remove', { reply: reply.id })).status).toBe(404);
		const why = { rule: 'spam', reason: 'An advert.' };
		const remove = { action: 'delete-post', post: forumLine({ n, reply: reply.id }), ...why };
		expect((await ann.post(ADMIN_ACT_API, remove)).status).toBe(404);
		expect((await admin.post(ADMIN_ACT_API, { ...remove, reason: '' })).status).toBe(400);
		expect((await admin.post(ADMIN_ACT_API, remove)).status).toBe(200);
		expect(texts(await open(ann, n))).toEqual([]);
		expect(await notices(ben)).toEqual([{ action: 'delete-post', ...why }]);
		expect((await admin.post(ADMIN_ACT_API, remove)).status).toBe(404);
	});
});

describe('reports', () => {
	/** Reports a post or reply as the app does; the report's number. */
	async function report(who: Device, place: ForumPlace, change: object = {}): Promise<number> {
		const answer = await who.post(REPORTS_API, {
			kind: 'removal',
			title: 'Forum post',
			body: 'Look at this',
			rule: 'harassment',
			message: { chat: FORUM_CHAT, line: forumLine(place) },
			...change
		});
		expect(answer.status).toBe(201);
		return ((await answer.json()) as CreatedReport).id;
	}
	const reports = async () => ((await (await admin.get(REPORTS_API)).json()) as ReportList).reports;

	it('keep the words as they were, and say who wrote them and where', async () => {
		const n = await start(ann, { text: 'You are a fool' });
		const [reply] = (await done(ben, n, 'reply', { text: 'No, you' })).replies;
		const [about, under] = [await report(ben, { n }), await report(ann, { n, reply: reply.id })];
		await done(ann, n, 'edit', { ...post, text: 'Hello' });
		const all = await reports();
		expect(all.find((r) => r.id === about)).toMatchObject({
			message: { text: 'Two votes tie\n\nYou are a fool', about: 'post' },
			about: { kind: 'post', id: String(n), name: 'Two votes tie', account: { id: ann.id } }
		});
		expect(all.find((r) => r.id === under)).toMatchObject({
			message: { text: 'No, you' },
			about: { id: String(n), account: { id: ben.id } }
		});
	});

	it('by three people hide a post from everyone but its writer and the admins', async () => {
		const n = await start(ann);
		const [one, two, three] = [await newPerson(), await newPerson(), await newPerson()];
		await report(one, { n });
		await report(two, { n });
		// Neither the same person again nor its writer counts.
		await report(two, { n });
		await report(ann, { n });
		expect((await open(ben, n)).post.hidden).toBeUndefined();
		await report(three, { n });

		expect((await ben.get(postPath(n))).status).toBe(404);
		expect(await numbers(ben)).not.toContain(n);
		expect((await act(ben, n, 'reply', { text: 'more' })).status).toBe(409);
		expect((await list(ben, { hidden: true })).posts.map((p) => p.n)).not.toContain(n);
		for (const who of [ann, admin]) {
			expect(await numbers(who)).toContain(n);
			expect(await open(who, n)).toMatchObject({ post: { hidden: true }, words: { hidden: true } });
		}
		expect((await act(ann, n, 'reply', { text: 'why?' })).status).toBe(409);
		// Editing it doesn't bring it back.
		await done(ann, n, 'edit', { ...post, text: 'Hello' });
		expect((await ben.get(postPath(n))).status).toBe(404);
		expect(await numbers(admin, { hidden: true })).toContain(n);
	});

	/** A post three people reported; their report numbers. */
	async function hidden(place: ForumPlace) {
		const people = [await newPerson(), await newPerson(), await newPerson()];
		const ids: number[] = [];
		for (const who of people) ids.push(await report(who, place));
		return { people, ids };
	}
	const open3 = async (ids: number[]) =>
		(await reports()).filter((r) => ids.includes(r.id) && r.status === 'new').length;

	it('an admin finds nothing in put the post back, and one look answers all three', async () => {
		const n = await start(ann);
		const { people, ids } = await hidden({ n });
		expect(await notices(ann)).toEqual([{ hidden: n }]);
		expect(await open3(ids)).toBe(3);
		const nothing = { action: 'nothing', report: ids[1] };
		expect((await admin.post(ADMIN_ACT_API, nothing)).status).toBe(200);
		expect((await open(ben, n)).words.text).toBe('Who dies?');
		expect(await open3(ids)).toBe(0);
		expect(await notices(ann)).toEqual([{ hidden: n }, { action: 'put-back' }]);
		for (const [i, who] of people.entries()) {
			expect(await notices(who)).toEqual([{ report: ids[i], acted: false }]);
		}
		// More reports of words an admin looked at don't hide them again, until they change.
		await hidden({ n });
		expect((await open(ben, n)).post.hidden).toBeUndefined();
		await done(ann, n, 'edit', { ...post, text: 'New words' });
		await hidden({ n });
		expect((await ben.get(postPath(n))).status).toBe(404);
	});

	it('are answered from the post itself too: put back, or deleted with a reason', async () => {
		const n = await start(ann);
		const [reply] = (await done(ben, n, 'reply', { text: 'spam' })).replies;
		const place = { n, reply: reply.id };
		const putBack = { action: 'put-back', post: forumLine(place) };
		expect((await admin.post(ADMIN_ACT_API, putBack)).status).toBe(409);
		const first = await hidden(place);
		expect((await admin.post(ADMIN_ACT_API, putBack)).status).toBe(200);
		expect(texts(await open(ann, n))).toEqual(['spam']);
		expect(await open3(first.ids)).toBe(0);

		const { people, ids } = await hidden({ n });
		const why = { rule: 'harassment', reason: 'It insults someone.' };
		const remove = { action: 'delete-post', post: forumLine({ n }), ...why };
		expect((await admin.post(ADMIN_ACT_API, remove)).status).toBe(200);
		expect((await open(ann, n)).words.text).toBe('');
		const all = (await reports()).filter((r) => ids.includes(r.id));
		for (const each of all) {
			expect(each).toMatchObject({ status: 'done', message: { deleted: true } });
		}
		expect(await notices(ann)).toEqual([
			{ hidden: n },
			{ action: 'delete-post', ...why, reported: true }
		]);
		expect(await notices(people[0])).toEqual([{ report: ids[0], acted: true }]);
	});

	it('hide a reply alone, and reach an admin who blocked its writer', async () => {
		const [rude, one, two, boss] = [await newPerson(), await newPerson(), await newPerson(), admin];
		const n = await start(rude);
		const [reply] = (await done(rude, n, 'reply', { text: 'rude' })).replies;
		await done(ann, n, 'reply', { text: 'Calm down.', under: reply.id });
		for (const who of [one, two, ben]) await report(who, { n, reply: reply.id });
		expect((await open(ben, n)).replies).toMatchObject([
			{ text: '', hidden: true },
			{ text: 'Calm down.' }
		]);
		expect((await open(ben, n)).replies[0].writer).toBeUndefined();
		expect((await open(ben, n)).post.replies).toBe(1);

		await act(boss, n, 'block');
		expect(await numbers(boss)).not.toContain(n);
		expect(await numbers(boss, { hidden: true })).toContain(n);
		expect(texts(await open(boss, n))).toEqual(['rude', 'Calm down.']);
	});

	it('count only from people who may read the forum, of what they can see', async () => {
		const n = await start(ann);
		const young = await signedIn('young@example.com', 'young');
		const id = await report(young, { n });
		await report(new Device(), { n });
		await done(ben, n, 'block');
		const unseen = await report(ben, { n });
		const all = await reports();
		for (const each of [id, unseen]) {
			expect(all.find((r) => r.id === each)?.message).toBeUndefined();
		}
	});
});

it('hides two people from each other once one blocks the other, and from nobody else', async () => {
	const [fay, gus] = [await newPerson(), await newPerson()];
	const theirs = await start(gus);
	const n = await start(ann);
	const [reply] = (await done(gus, n, 'reply', { text: 'rude' })).replies;
	expect(texts(await done(fay, n, 'block', { reply: reply.id }))).toEqual([]);
	expect(await numbers(fay)).not.toContain(theirs);
	expect((await fay.get(postPath(theirs))).status).toBe(404);
	expect(texts(await open(ben, n))).toEqual(['rude']);
	const mine = await start(fay);
	expect(await numbers(gus)).not.toContain(mine);
	expect((await act(gus, mine, 'reply', { text: 'found you' })).status).toBe(404);
	// Someone else's reply under it keeps its place, without their words.
	await done(ann, n, 'reply', { text: 'Calm down.', under: reply.id });
	expect(texts(await open(fay, n))).toEqual(['', 'Calm down.']);
});

it('gives an account its own words, and forgets them when it is deleted', async () => {
	const hal = await newPerson();
	const [own, other] = [await start(hal), await start(ann)];
	await done(ben, own, 'reply', { text: 'kept' });
	await done(hal, other, 'reply', { text: 'going' });
	const copy = (await (await hal.get('/api/account/export')).json()) as { forum: unknown };
	expect(copy.forum).toMatchObject({
		posts: [{ n: own, title: 'Two votes tie' }],
		replies: [{ post: other, text: 'going' }]
	});
	expect((await hal.delete('/api/account')).status).toBe(200);
	const left = await open(ann, own);
	expect(left.post.writer).toBeUndefined();
	expect(texts(left)).toEqual(['kept']);
	expect(texts(await open(ann, other))).toEqual([]);
});

it('drops a post two years after its last reply', async () => {
	const n = await start(admin);
	const year = 365 * 24 * 60 * 60 * 1000;
	await endOldData(testEnv, Date.now() + 2 * year - 60_000);
	expect((await admin.get(postPath(n))).status).toBe(200);
	await runInDurableObject(stub(), (_, state) => {
		state.storage.sql.exec('UPDATE post SET last_at = last_at - ? WHERE n = ?', 2 * year, n);
	});
	await endOldData(testEnv, Date.now() + 1000);
	expect((await admin.get(postPath(n))).status).toBe(404);
});
