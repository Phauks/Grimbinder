import { runDurableObjectAlarm, runInDurableObject } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';
import { MAX_KEPT_POLLS, MAX_OPEN_POLLS, POLL_KEPT_MS } from '../../src/lib/core/polls/polls.ts';
import {
	pollChat,
	type GroupChangeResponse,
	type GroupPollsResponse
} from '../../src/lib/core/protocol/groups/groups-protocol.ts';
import type { ReportList } from '../../src/lib/core/protocol/reports/reports-protocol.ts';
import { ADMIN_ACT_API } from '../../src/lib/core/protocol/admin/act-protocol.ts';
import { signedIn, testEnv, type Device } from '../testing/client.ts';

/** Polls in a group (Trevor, 2026-12-22), through the real routes and objects. */
type Person = Device & { id: string };
const post = (who: Device, action: string, body: object) =>
	who.post(`/api/friends/groups/${action}`, body);
const QUESTION = { question: 'Snacks?', kind: 'words', answers: ['Yes', 'No'], days: 3 };

let groups = 0;
/** Ann's group, with Bob in it. */
async function group(): Promise<{ ann: Person; bob: Person; code: string }> {
	const n = ++groups;
	const [ann, bob] = [
		await signedIn(`ann-poll${n}@example.com`, `ann-poll${n}`),
		await signedIn(`bob-poll${n}@example.com`, `bob-poll${n}`)
	];
	const { code } = (await (await post(ann, 'create', { name: 'Cafe' })).json()) as Extract<
		GroupChangeResponse,
		{ ok: true }
	>;
	await post(bob, 'join', { code });
	await post(ann, 'approve', { code, id: bob.id });
	await bob.get('/api/friends/groups');
	return { ann, bob, code };
}
const pollsOf = async (answer: Response) => {
	expect(answer.status).toBe(200);
	return ((await answer.json()) as GroupPollsResponse).polls;
};
const seen = async (who: Device, code: string) => pollsOf(await post(who, 'polls', { code }));

describe('a poll in a group', () => {
	it('counts what members pick, and says what only you picked', async () => {
		const { ann, bob, code } = await group();
		const [{ id }] = await pollsOf(await post(bob, 'polls/post', { code, draft: QUESTION }));
		const pick = (who: Device, answer: number, on = true) =>
			post(who, 'polls/pick', { code, poll: id, answer, on });
		await pick(ann, 0);
		await pick(ann, 0);
		await pick(ann, 1);
		await pick(bob, 0);
		await pick(ann, 1, false);
		const [poll] = await seen(bob, code);
		expect(poll).toMatchObject({ question: 'Snacks?', voted: 2, ended: false, mayEnd: true });
		expect(poll.by?.id).toBe(bob.id);
		expect(poll.answers).toEqual([
			{ value: 'Yes', picks: 2, mine: true },
			{ value: 'No', picks: 0, mine: false }
		]);
		// Nobody is told who picked what.
		expect(JSON.stringify(poll)).not.toContain(ann.id);
		expect((await pick(ann, 2)).status).toBe(404);
	});

	it('is ended, then deleted, by who posted it or the owner', async () => {
		const { ann, bob, code } = await group();
		const [{ id }] = await pollsOf(await post(ann, 'polls/post', { code, draft: QUESTION }));
		expect((await seen(bob, code))[0].mayEnd).toBeUndefined();
		const end = (who: Device) => post(who, 'polls/end', { code, poll: id });
		expect((await end(bob)).status).toBe(404);
		expect((await pollsOf(await end(ann)))[0].ended).toBe(true);
		const late = await post(bob, 'polls/pick', { code, poll: id, answer: 0, on: true });
		expect(late.status).toBe(404);
		// Ending it twice changes nothing; deleting it takes it away.
		expect(await pollsOf(await end(ann))).toHaveLength(1);
		const remove = (who: Device) => post(who, 'polls/delete', { code, poll: id });
		expect((await remove(bob)).status).toBe(404);
		expect(await pollsOf(await remove(ann))).toEqual([]);
	});

	it('is for members alone, and goes with who posted it', async () => {
		const { ann, bob, code } = await group();
		const cat = await signedIn(`cat-poll${groups}@example.com`, `cat-poll${groups}`);
		await post(ann, 'polls/post', { code, draft: QUESTION });
		await post(bob, 'polls/post', { code, draft: QUESTION });
		const [, { id }] = await seen(bob, code);
		await post(bob, 'polls/pick', { code, poll: id, answer: 0, on: true });
		for (const [action, body] of [
			['polls', {}],
			['polls/post', { draft: QUESTION }],
			['polls/pick', { poll: id, answer: 0, on: true }],
			['polls/end', { poll: id }],
			['polls/delete', { poll: id }]
		] as const) {
			expect((await post(cat, action, { code, ...body })).status, action).toBe(404);
		}
		await post(bob, 'leave', { code });
		const left = await seen(ann, code);
		expect(left.map((poll) => [poll.id, poll.voted])).toEqual([[id, 0]]);
	});

	it('is hidden from someone who blocks who posted it', async () => {
		const { ann, bob, code } = await group();
		await post(ann, 'polls/post', { code, draft: QUESTION });
		await bob.post('/api/friends/block', { username: `ann-poll${groups}` });
		expect(await seen(bob, code)).toEqual([]);
	});

	it('is refused when wrong, or with too many open', async () => {
		const { ann, code } = await group();
		const wrong = await post(ann, 'polls/post', { code, draft: { ...QUESTION, answers: ['A'] } });
		expect(wrong.status).toBe(400);
		for (let i = 0; i < MAX_OPEN_POLLS; i++)
			await post(ann, 'polls/post', { code, draft: QUESTION });
		expect((await post(ann, 'polls/post', { code, draft: QUESTION })).status).toBe(409);
	});

	it('makes room by deleting the oldest that ended', async () => {
		const { ann, code } = await group();
		for (let i = 0; i <= MAX_KEPT_POLLS; i++) {
			const [{ id }] = await pollsOf(await post(ann, 'polls/post', { code, draft: QUESTION }));
			await post(ann, 'polls/end', { code, poll: id });
		}
		const kept = await seen(ann, code);
		expect(kept).toHaveLength(MAX_KEPT_POLLS);
		expect(kept.at(-1)?.id).toBe(2);
	});

	it('is deleted a week after it ends', async () => {
		const { ann, code } = await group();
		const [{ id }] = await pollsOf(await post(ann, 'polls/post', { code, draft: QUESTION }));
		await post(ann, 'polls/pick', { code, poll: id, answer: 0, on: true });
		const stub = testEnv.FRIEND_GROUPS.get(testEnv.FRIEND_GROUPS.idFromName(code));
		await runInDurableObject(stub, (_, { storage }) => {
			storage.sql.exec('UPDATE poll SET ends_at = ?', Date.now() - POLL_KEPT_MS);
		});
		expect(await runDurableObjectAlarm(stub)).toBe(true);
		await runInDurableObject(stub, (_, { storage }) => {
			for (const table of ['poll', 'pick']) {
				expect(storage.sql.exec(`SELECT * FROM ${table}`).toArray()).toEqual([]);
			}
		});
	});

	it('is in what an account downloads: what it posted and picked', async () => {
		const { ann, bob, code } = await group();
		const [{ id }] = await pollsOf(await post(ann, 'polls/post', { code, draft: QUESTION }));
		await post(bob, 'polls/pick', { code, poll: id, answer: 1, on: true });
		const mine = async (who: Device) =>
			((await (await who.get('/api/account/export')).json()) as { polls: object[] }).polls;
		expect(await mine(ann)).toMatchObject([{ posted: true, answers: ['Yes', 'No'], picked: [] }]);
		const [his] = await mine(bob);
		expect(his).toMatchObject({ question: 'Snacks?', picked: ['No'] });
		expect(his).not.toHaveProperty('posted');
	});

	it('reaches the admins with its words when reported, and they can delete it', async () => {
		const { ann, bob, code } = await group();
		const [{ id }] = await pollsOf(await post(ann, 'polls/post', { code, draft: QUESTION }));
		const message = { chat: pollChat(code), line: String(id) };
		const report = (who: Device) =>
			who.post('/api/reports', { kind: 'removal', title: 'Poll', body: 'Look', message });
		expect((await report(bob)).status).toBe(201);
		const cat = await signedIn(`cat-poll${groups}@example.com`, `cat-poll${groups}`);
		expect((await report(cat)).status).toBe(201);
		const admin = await signedIn('admin@example.com');
		const { reports } = (await (await admin.get('/api/reports')).json()) as ReportList;
		// Its words come from the group, and only for someone in it.
		const [cats, bobs] = reports;
		expect(cats.message).toBeUndefined();
		expect(bobs.message).toEqual({ text: 'Snacks?\nYes\nNo', about: 'poll' });
		// So does who posted it.
		expect(cats.about).toBeUndefined();
		expect(bobs.about?.account).toMatchObject({ id: ann.id });
		const broke = { rule: 'harassment', reason: 'Rude snacks.' };
		const deleted = { action: 'delete-message', report: bobs.id, ...broke };
		expect((await admin.post(ADMIN_ACT_API, deleted)).status).toBe(200);
		expect(await seen(bob, code)).toEqual([]);
		expect((await ann.session()).user?.notices).toMatchObject([
			{ action: 'delete-message', ...broke, reported: true }
		]);

		// Suspended, they post no more.
		await admin.post(ADMIN_ACT_API, { action: 'suspend', account: ann.id, days: 1, ...broke });
		const again = await post(ann, 'polls/post', { code, draft: QUESTION });
		expect(again.status).toBe(403);
	});
});
