import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { SecondStepKey } from '../src/lib/core/protocol/account/account-protocol.ts';
import {
	ADMIN_ACT_API,
	ADMIN_LOG_API,
	type AdminLog
} from '../src/lib/core/protocol/admin/act-protocol.ts';
import {
	MODERATOR_ACT_API,
	MODERATOR_AGREE_API,
	SUSPENSIONS_PER_HOUR,
	type ModeratorAct
} from '../src/lib/core/protocol/admin/moderator-protocol.ts';
import {
	TEAM_API,
	TEAM_CHANGE_API,
	type TeamChange
} from '../src/lib/core/protocol/admin/team-protocol.ts';
import {
	REPORTS_API,
	type CreatedReport,
	type Report,
	type ReportList
} from '../src/lib/core/protocol/reports/reports-protocol.ts';
import { readableReports } from './moderator-view.ts';
import type { StoredReport } from './report-box.ts';
import { totpCode, totpStep } from './account/totp.ts';
import { ADMIN_EMAIL, Device, signedIn } from './testing/client.ts';
import { published } from './testing/publish.ts';

// Moderators (Trevor, 2026-12-27): they answer reports of what people wrote or showed, and
// nothing else of the admins'.

type Person = Device & { id: string };
let admin: Person;
let mod: Person;
let ann: Person;
let ben: Person;

const change = (by: Device, asked: TeamChange) => by.post(TEAM_CHANGE_API, asked);
const broke = { rule: 'harassment', reason: 'Vile words.' } as const;
const act = (by: Device, asked: ModeratorAct) => by.post(MODERATOR_ACT_API, asked);
const list = async (who: Device) => (await (await who.get(REPORTS_API)).json()) as ReportList;
const seen = async (who: Device, id: number): Promise<Report | undefined> =>
	(await list(who)).reports.find((each) => each.id === id);

let addresses = 0;
/** From an address of its own each time, as only a few are taken from one a minute. */
async function report(who: Device, draft: object): Promise<number> {
	const answer = await who.post(
		REPORTS_API,
		{
			kind: 'removal',
			title: 'Look',
			body: 'At this',
			rule: 'harassment',
			contact: 'secret@example.com',
			device: 'A browser',
			...draft
		},
		{ 'CF-Connecting-IP': `198.51.100.${++addresses}` }
	);
	expect(answer.status).toBe(201);
	return ((await answer.json()) as CreatedReport).id;
}
const aboutAnn = (draft: object = {}) =>
	report(ben, { about: { kind: 'account', id: 'ModAnn' }, ...draft });

async function moderator(email: string, username: string): Promise<Person> {
	const who = await signedIn(email, username);
	await who.put('/api/account/adult', { adult: true });
	expect((await change(admin, { action: 'add', who: username, role: 'moderator' })).status).toBe(
		200
	);
	expect((await who.post(MODERATOR_AGREE_API)).status).toBe(204);
	return who;
}

beforeAll(async () => {
	vi.spyOn(console, 'log').mockImplementation(() => {});
	admin = await signedIn(ADMIN_EMAIL);
	ann = await signedIn('mod-ann@example.com', 'ModAnn');
	ben = await signedIn('mod-ben@example.com', 'ModBen');
	mod = await moderator('mod@example.com', 'TheMod');
});

describe('a moderator', () => {
	it('starts once they are 18 or over and said yes to the rules, with their second step', async () => {
		const fresh = await signedIn('fresh-mod@example.com', 'FreshMod');
		const id = await aboutAnn();
		await change(admin, { action: 'add', who: 'FreshMod', role: 'moderator' });
		expect(await fresh.session()).toMatchObject({ admin: false, moderator: 'agree' });
		expect(await seen(fresh, id)).toBeUndefined();
		expect((await act(fresh, { action: 'nothing', report: id })).status).toBe(404);
		expect((await fresh.post(MODERATOR_AGREE_API)).status).toBe(409);
		await fresh.put('/api/account/adult', { adult: true });
		expect((await fresh.post(MODERATOR_AGREE_API)).status).toBe(204);
		expect(await fresh.session()).toMatchObject({ moderator: 'ready' });
		expect(await seen(fresh, id)).toBeDefined();
		// Their own copy says which rules they said yes to.
		const copy = await (await fresh.get('/api/account/export')).json();
		expect(copy).toMatchObject({
			teamRole: { role: 'moderator', agreed: { at: expect.any(Number) } }
		});

		// On another device the second step comes first.
		const { key } = (await (
			await fresh.post('/api/account/second-step/start')
		).json()) as SecondStepKey;
		const code = await totpCode(key, totpStep(Date.now()));
		await fresh.post('/api/account/second-step/finish', { code });
		const elsewhere = new Device();
		await elsewhere.signIn('fresh-mod@example.com');
		expect(await elsewhere.session()).toMatchObject({ moderator: 'step', secondStep: 'enter' });
		expect(await seen(elsewhere, id)).toBeUndefined();

		await change(admin, { action: 'remove', account: fresh.id });
		expect((await fresh.session()).moderator).toBeUndefined();
		expect((await act(fresh, { action: 'nothing', report: id })).status).toBe(404);
	});

	it('reads what was reported and the username, and nothing of who sent it', async () => {
		const id = await aboutAnn();
		const { reports, admin: triages, moderator: moderates } = await list(mod);
		expect([triages, moderates]).toEqual([false, true]);
		const one = reports.find((each) => each.id === id)!;
		expect(one).toMatchObject({
			title: 'Look',
			about: { kind: 'account', id: '', name: 'ModAnn', account: { username: 'ModAnn' } }
		});
		const all = JSON.stringify(reports);
		for (const secret of [ann.id, ben.id, 'ModBen', 'secret@example.com', 'A browser', '@example'])
			expect(all).not.toContain(secret);
	});

	it('never sees reports of children, intimate pictures, the team, themselves or the app', async () => {
		const other = await moderator('other-mod@example.com', 'OtherMod');
		for (const name of ['ModCat', 'ModDee']) await signedIn(`${name}@example.com`, name);
		const kept = await Promise.all([
			report(ben, { about: { kind: 'account', id: 'ModCat' }, rule: 'minors' }),
			report(ben, { about: { kind: 'account', id: 'ModDee' }, rule: 'intimate' }),
			// The same profile, whatever rule someone else chose.
			report(ann, { about: { kind: 'account', id: 'ModCat' } }),
			// Nothing in the app: perhaps a legal request, with a name in it.
			report(ben, { title: 'Please take this down', body: 'I am Dana.' }),
			report(ben, { kind: 'security', rule: undefined }),
			report(ben, { kind: 'bug', rule: undefined }),
			report(ben, { about: { kind: 'account', id: 'OtherMod' } }),
			report(ben, { about: { kind: 'account', id: 'TheMod' } }),
			report(mod, { about: { kind: 'account', id: 'ModAnn' } })
		]);
		for (const id of kept) {
			const one = await seen(mod, id);
			// What they sent is theirs to read, like anyone's, and not to answer.
			expect(one === undefined || one.mine).toBe(true);
			for (const action of ['nothing', 'send-to-admin'] as const)
				expect((await act(mod, { action, report: id })).status).toBe(404);
			const suspend = { action: 'suspend', report: id, days: 1, ...broke } as const;
			expect((await act(mod, suspend)).status).toBe(404);
		}
		expect(await seen(other, kept[8])).toBeDefined();
		await change(admin, { action: 'remove', account: other.id });
	});

	const one = (id: number, rest: Partial<StoredReport>): StoredReport => ({
		id,
		kind: 'removal',
		title: '',
		body: '',
		status: 'new',
		createdAt: 1,
		...rest
	});
	const read = (...all: StoredReport[]) => [
		...readableReports(
			all,
			'me',
			new Set(['admin']),
			new Map([
				['a', 'someone'],
				['b', 'admin']
			])
		)
	];

	it('leaves unpublished drafts, and the team’s or lost items, to the admins', () => {
		const item = (id: string) => ({ kind: 'item', id, name: 'A' }) as const;
		expect(read(one(1, { about: item('a') }))).toEqual([1]);
		expect(read(one(1, { about: { ...item('a'), draft: true } }))).toEqual([]);
		expect(read(one(1, { about: item('b') }))).toEqual([]);
		expect(read(one(1, { about: item('gone') }))).toEqual([]);
	});

	it('reads no report of the same words as one that is for the admins', () => {
		const about = { kind: 'account', id: 'x', name: 'X', account: 'x' } as const;
		const said = (id: number, words: string, rest: Partial<StoredReport> = {}) =>
			one(id, { words, message: { text: 'Hi' }, about, ...rest });
		expect(read(said(1, 'c/1'), said(2, 'c/1'), said(3, 'c/2'), one(4, { about }))).toEqual([
			1, 2, 3, 4
		]);
		// Other words of the same person, and their profile, are still a moderator's.
		for (const kept of [{ rule: 'minors' }, { rule: 'intimate' }, { forAdmins: true }] as const)
			expect(read(said(1, 'c/1', kept), said(2, 'c/1'), said(3, 'c/2'), one(4, { about }))).toEqual(
				[3, 4]
			);
		// Closed ones too.
		expect(read(said(1, 'c/1', { rule: 'minors', status: 'done' }), said(2, 'c/1'))).toEqual([]);
		// What a deleted account was reported for can't be told apart any more.
		expect(read(one(1, { about: { kind: 'account', id: '', name: '' } }))).toEqual([]);
	});

	it('never gets a report about a Workshop item of someone on the team', async () => {
		const byMod = await published(mod);
		const byAnn = await published(ann);
		const about = (id: string) => report(ben, { about: { kind: 'item', id } });
		const [teams, anns] = [await about(byMod.id), await about(byAnn.id)];
		expect(await seen(mod, anns)).toBeDefined();
		expect(await seen(mod, teams)).toBeUndefined();
		expect((await act(mod, { action: 'hide-item', report: teams, ...broke })).status).toBe(404);
		expect(await seen(admin, teams)).toBeDefined();
	});

	it('reaches none of the admins’ own routes', async () => {
		for (const path of [ADMIN_LOG_API, ADMIN_ACT_API, TEAM_API, '/api/admin/accounts'])
			expect(
				(await mod.post(path, { action: 'suspend', account: ann.id, days: 1, ...broke })).status
			).toBe(404);
		const id = await aboutAnn();
		const path = `${REPORTS_API}/${id}`;
		expect((await mod.fetch(path, { method: 'PATCH', body: { status: 'done' } })).status).toBe(404);
		expect((await mod.delete(path)).status).toBe(404);
		expect((await act(ann, { action: 'nothing', report: id })).status).toBe(404);
	});

	it('suspends for 7 days at most, on whoever the report is about', async () => {
		const id = await aboutAnn();
		const suspend = { action: 'suspend', report: id, ...broke } as const;
		expect((await mod.post(MODERATOR_ACT_API, { ...suspend, days: 30 })).status).toBe(400);
		expect((await mod.post(MODERATOR_ACT_API, { ...suspend, days: null })).status).toBe(400);
		// An account the app names is not looked at.
		const named = { ...suspend, days: 7, account: ben.id };
		expect((await mod.post(MODERATOR_ACT_API, named)).status).toBe(200);
		expect((await ann.session()).user?.suspended).toMatchObject(broke);
		expect((await ben.session()).user?.suspended).toBeFalsy();
		expect((await seen(mod, id))?.status).toBe('done');
		const { lines } = (await (await admin.post(ADMIN_LOG_API)).json()) as AdminLog;
		expect(lines[0]).toMatchObject({
			action: 'suspend',
			admin: mod.id,
			moderator: true,
			report: id
		});
		await admin.post(ADMIN_ACT_API, { action: 'lift', account: ann.id });
	});

	it('does only what the report is about', async () => {
		const id = await aboutAnn();
		for (const action of ['end-listing', 'hide-item', 'delete-message'] as const)
			expect((await act(mod, { action, report: id, ...broke })).status).toBe(409);
		const rename = { action: 'rename-group', report: id, name: 'New', ...broke } as const;
		expect((await act(mod, rename)).status).toBe(409);
		expect((await seen(mod, id))?.status).toBe('new');

		const made = await ann.post('/api/friends/groups/create', { name: 'Rude Name' });
		const { code } = (await made.json()) as { code: string };
		const about = await report(ben, { about: { kind: 'group', id: code } });
		expect((await act(mod, { ...rename, report: about })).status).toBe(200);
		expect((await seen(admin, about))?.status).toBe('done');
	});

	it('hands one to the admins, which no moderator sees again', async () => {
		await signedIn('mod-eve@example.com', 'ModEve');
		const about = { kind: 'account', id: 'ModEve' };
		const [id, another] = [await report(ben, { about }), await report(ann, { about })];
		expect((await act(mod, { action: 'send-to-admin', report: id })).status).toBe(200);
		for (const each of [id, another]) {
			expect(await seen(mod, each)).toBeUndefined();
			expect((await act(mod, { action: 'nothing', report: each })).status).toBe(404);
		}
		expect(await seen(admin, id)).toMatchObject({ forAdmins: true, status: 'new' });
	});

	it('is stopped after so many suspensions in an hour', async () => {
		const busy = await moderator('busy-mod@example.com', 'BusyMod');
		const suspend = { action: 'suspend', days: 1, ...broke } as const;
		const ids = [];
		for (let i = 0; i <= SUSPENSIONS_PER_HOUR; i++) ids.push(await aboutAnn());
		for (const id of ids.slice(1))
			expect((await act(busy, { ...suspend, report: id })).status).toBe(200);
		expect((await act(busy, { ...suspend, report: ids[0] })).status).toBe(429);
		const { lines } = (await (await admin.post(ADMIN_LOG_API)).json()) as AdminLog;
		expect(lines[0]).toMatchObject({ action: 'suspend-stopped', admin: busy.id });
	});
});

describe('who chooses moderators', () => {
	it('is any admin, who can’t make an admin of one', async () => {
		const { id } = await signedIn('chosen@example.com', 'Chosen');
		expect((await change(admin, { action: 'add', who: 'Chosen', role: 'moderator' })).status).toBe(
			200
		);
		expect((await change(admin, { action: 'role', account: id, role: 'admin' })).status).toBe(409);
		const owner = await signedIn('owner-1@example.com', 'ModOwner');
		expect((await change(owner, { action: 'role', account: id, role: 'admin' })).status).toBe(200);
		expect((await change(admin, { action: 'role', account: id, role: 'moderator' })).status).toBe(
			409
		);
		expect((await change(admin, { action: 'remove', account: id })).status).toBe(409);
		expect((await change(owner, { action: 'role', account: id, role: 'moderator' })).status).toBe(
			200
		);
		expect((await change(mod, { action: 'remove', account: id })).status).toBe(404);
		expect((await change(admin, { action: 'remove', account: id })).status).toBe(200);
	});
});
