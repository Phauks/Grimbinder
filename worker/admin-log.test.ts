import { beforeAll, describe, expect, it } from 'vitest';
import {
	FORUM_CHAT,
	FORUM_POSTS_API,
	FORUM_RULES_API,
	FORUM_RULES_AT,
	forumLine,
	postPath,
	requestPath,
	type ForumThread
} from '../src/lib/core/forum/forum.ts';
import {
	ADMIN_COPIES_API,
	ADMIN_COPIES_TAKE,
	type ServerCopy
} from '../src/lib/core/protocol/account/admin-copies-protocol.ts';
import {
	ADMIN_LOG_API,
	sourceOf,
	type AdminLog,
	type LogLine
} from '../src/lib/core/protocol/admin/act-protocol.ts';
import { PICTURE_CHECK_API } from '../src/lib/core/protocol/pictures/picture-check.ts';
import {
	REPORTS_API,
	type CreatedReport
} from '../src/lib/core/protocol/reports/reports-protocol.ts';
import { issuePath, type WorkshopIssueThread } from '../src/lib/core/workshop/workshop-issues.ts';
import { itemPath, type WorkshopPage } from '../src/lib/core/workshop/workshop.ts';
import { ADMIN_EMAIL, Device, signedIn } from './testing/client.ts';
import { HELD_MARK } from './testing/picture-checker.ts';
import { published } from './testing/publish.ts';

/** The Admin log (Trevor, 2026-12-27: "log all admin actions and sources"), through the routes. */
let admin: Device & { id: string };
beforeAll(async () => {
	admin = await signedIn(ADMIN_EMAIL, 'LogAdmin');
	await mayWrite(admin);
}, 60_000);

const everyLine = async () => ((await (await admin.post(ADMIN_LOG_API)).json()) as AdminLog).lines;

/** What `work` adds to the log, the oldest first. */
async function linesOf(work: () => Promise<unknown>): Promise<LogLine[]> {
	const last = (await everyLine())[0]?.id ?? 0;
	await work();
	return (await everyLine()).filter(({ id }) => id > last).reverse();
}
const actions = (lines: LogLine[]) => lines.map(({ action }) => action);

async function ok(answer: Promise<Response>): Promise<Response> {
	const done = await answer;
	expect([200, 201, 204]).toContain(done.status);
	return done;
}

async function mayWrite(who: Device) {
	await ok(who.put('/api/account/adult', { adult: true }));
	await ok(who.post(FORUM_RULES_API, { at: FORUM_RULES_AT }));
}
const writer = async (name: string) => {
	const who = await signedIn(`${name}@example.com`, name);
	await mayWrite(who);
	return who;
};

describe('the admin log', () => {
	it('has a line for each report an admin marks or deletes while signed in', async () => {
		const sent = await new Device().post(REPORTS_API, {
			kind: 'bug',
			title: 'Stuck',
			body: 'It is'
		});
		const { id } = (await sent.json()) as CreatedReport;
		const path = `${REPORTS_API}/${id}`;
		const lines = await linesOf(async () => {
			await ok(admin.fetch(path, { method: 'PATCH', body: { status: 'done' } }));
			await ok(admin.delete(path));
			expect((await admin.delete(path)).status).toBe(404);
		});
		expect(lines).toMatchObject([
			{
				action: 'report-status',
				status: 'done',
				report: id,
				admin: admin.id,
				adminName: 'LogAdmin'
			},
			{ action: 'report-deleted', report: id, admin: admin.id }
		]);
		expect(lines.map(sourceOf)).toEqual(['person', 'person']);
		// The report alone: a line about an account shows in that account's data.
		expect(lines.some((line) => 'account' in line)).toBe(false);
	});

	it('names the account an admin signs out', async () => {
		const target = await signedIn('log-out@example.com', 'LogOut');
		const lines = await linesOf(() => ok(admin.post(`/api/admin/accounts/${target.id}/sign-out`)));
		expect(lines).toMatchObject([
			{ action: 'signed-out', account: target.id, accountName: 'LogOut' }
		]);
	});

	it('has what an admin does in the Workshop, and nothing people do to their own', async () => {
		const [author, reader] = [await writer('LogAuthor'), await writer('LogReader')];
		const { id } = await published(author, { name: 'Bone Orchard' });
		const on = (action: Parameters<typeof itemPath>[1], body: object) =>
			ok(admin.post(itemPath(id, action), body));
		const review = { recommend: false, text: 'No', version: 1 };
		const reviewed = async () => {
			await ok(reader.post(itemPath(id, 'review'), review));
			const page = (await (await reader.get(itemPath(id))).json()) as WorkshopPage;
			return { review: page.reviews.mine!.id };
		};
		const issue = async () => {
			const opened = await ok(
				reader.post(issuePath(id), { title: 'Wrong', text: 'It is', version: 1 })
			);
			return ((await opened.json()) as WorkshopIssueThread).issue.n;
		};

		const theirs = await linesOf(async () => {
			await ok(reader.post(itemPath(id, 'remove-review'), await reviewed()));
			await ok(author.post(issuePath(id, await issue(), 'state'), { open: false }));
		});
		expect(theirs).toEqual([]);

		const [toDelete, n] = [await reviewed(), await issue()];
		const lines = await linesOf(async () => {
			await on('pick', { picked: true });
			await on('pick', { picked: false });
			await on('ai', { parts: [] });
			await on('remove-review', toDelete);
			await ok(admin.post(issuePath(id, n, 'state'), { open: false }));
			await ok(admin.post(issuePath(id, n, 'state'), { open: true }));
			await ok(admin.post(issuePath(id, n, 'remove'), {}));
			await on('hide', { hidden: true });
			await on('hide', { hidden: false });
		});
		expect(actions(lines)).toEqual([
			'item-picked',
			'item-unpicked',
			'item-ai',
			'review-deleted',
			'issue-closed',
			'issue-opened',
			'issue-deleted',
			'item-hidden',
			'item-shown'
		]);
		for (const line of lines) {
			expect(line).toMatchObject({ admin: admin.id, item: id, itemName: 'Bone Orchard' });
			// What someone else wrote on the item isn't about its owner.
			const words = /^(review|issue)/.test(line.action);
			expect(line.account, line.action).toBe(words ? undefined : author.id);
		}
		// Once it is gone, only its number and whose it was are left.
		expect(await linesOf(() => on('remove', {}))).toMatchObject([
			{ action: 'item-removed', item: id, itemName: null, accountName: 'LogAuthor' }
		]);
	});

	it('has what an admin does in the forum, and the post reports hid', async () => {
		const ann = await writer('LogAnn');
		const start = async (who: Device, extra: object = {}) => {
			const words = { board: 'rulings', title: 'Two votes tie', text: 'Who dies?', ...extra };
			const started = await ok(who.post(FORUM_POSTS_API, words));
			return ((await started.json()) as ForumThread).post.n;
		};
		const n = await start(ann);
		const lines = await linesOf(async () => {
			for (const action of ['pin', 'close'] as const) {
				for (const on of [true, false]) await ok(admin.post(postPath(n, action), { on }));
			}
			await start(admin, { board: 'news', title: 'Hello' });
			// A post of their own on another board is no admin action.
			await start(admin);
		});
		expect(actions(lines)).toEqual([
			'post-pinned',
			'post-unpinned',
			'post-closed',
			'post-opened',
			'post-news'
		]);
		expect(lines[0]).toMatchObject({ post: n, postTitle: 'Two votes tie' });

		const hiding = await linesOf(async () => {
			for (const name of ['LogOne', 'LogTwo', 'LogThree']) {
				const message = { chat: FORUM_CHAT, line: forumLine({ n }) };
				const report = { kind: 'removal', title: 'Rude', body: 'It is', message };
				await ok((await writer(name)).post(REPORTS_API, report));
			}
		});
		expect(hiding).toMatchObject([{ action: 'post-hidden', post: n, accountName: 'LogAnn' }]);
		expect(hiding.map(sourceOf)).toEqual(['app']);
		expect(hiding[0].adminName).toBeUndefined();
	});

	it('has what an admin does with a private request, and nothing its writer does', async () => {
		const sent = await signedIn('log-ask@example.com', 'LogAsk');
		const draft = { kind: 'bug', title: 'Stuck', body: 'It is' };
		const { id } = (await (await sent.post(REPORTS_API, draft)).json()) as CreatedReport;
		const theirs = await linesOf(() => ok(sent.post(requestPath(id, 'reply'), { text: 'Still' })));
		expect(theirs).toEqual([]);
		const lines = await linesOf(async () => {
			await ok(admin.post(requestPath(id, 'reply'), { text: 'Looking' }));
			await ok(admin.post(requestPath(id, 'status'), { status: 'done' }));
			await admin.post(requestPath(id, 'remove'), {});
		});
		expect(actions(lines)).toEqual(['request-answered', 'report-status', 'report-deleted']);
		expect(lines.every(({ report }) => report === id)).toBe(true);
	});

	it('has each backup made and restored, with how much came back', async () => {
		let copy: ServerCopy | undefined;
		const lines = await linesOf(async () => {
			const made = await ok(admin.post(ADMIN_COPIES_TAKE));
			copy = ((await made.json()) as { copy: ServerCopy }).copy;
			const nothing = { accounts: [], items: [], reports: [], games: true, replace: false };
			await ok(admin.post(`${ADMIN_COPIES_API}/${copy.id}/restore`, nothing));
		});
		expect(lines).toMatchObject([
			{ action: 'backup-made' },
			{
				action: 'backup-restored',
				backup: copy?.at,
				restored: { accounts: 0, items: 0, reports: 0, games: 0 }
			}
		]);
	});

	it('has a picture the check hid, once, and not whose it is', async () => {
		const raw = Uint8Array.from(`\x89PNG\r\n\x1a\nlog ${HELD_MARK}`, (c) => c.charCodeAt(0));
		const guest = new Device();
		const check = () =>
			ok(
				guest.fetch(PICTURE_CHECK_API, {
					method: 'POST',
					raw,
					headers: { 'Content-Type': 'image/png' }
				})
			);
		const lines = await linesOf(async () => {
			await check();
			await check();
		});
		expect(lines).toEqual([
			{ id: expect.any(Number), at: expect.any(Number), action: 'picture-held' }
		]);
	});
});
