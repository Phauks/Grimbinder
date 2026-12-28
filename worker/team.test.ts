import { runInDurableObject } from 'cloudflare:test';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SecondStepKey } from '../src/lib/core/protocol/account/account-protocol.ts';
import { ADMIN_LOG_API, type AdminLog } from '../src/lib/core/protocol/admin/act-protocol.ts';
import { MODERATOR_AGREE_API } from '../src/lib/core/protocol/admin/moderator-protocol.ts';
import {
	TEAM_API,
	TEAM_CHANGE_API,
	type Team,
	type TeamChange,
	type TeamMember
} from '../src/lib/core/protocol/admin/team-protocol.ts';
import { directoryStub } from './account/objects.ts';
import { TeamStore, type TeamSettings } from './account/objects/team.ts';
import { totpCode, totpStep } from './account/totp.ts';
import {
	ADMIN_EMAIL,
	type Device,
	openRoom,
	RoomPhone,
	signedIn,
	testEnv
} from './testing/client.ts';

// Who runs the site (Trevor, 2026-12-27): owners named in Cloudflare, who choose the admins.
// owner-1 and owner-2 are in OWNER_EMAILS (vitest-project.ts).

const STEP = '/api/account/second-step';
const STEP_MS = 30_000;

/** Signed in once for every test here: an address gets only so many codes an hour. */
let first: ReturnType<typeof signedIn> | undefined;
const ownerOne = () => (first ??= signedIn('owner-1@example.com', 'OwnerOne'));

let log: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
	vi.useFakeTimers({ toFake: ['Date'], now: Date.now() });
	log = vi.spyOn(console, 'log').mockImplementation(() => {});
});
afterEach(() => {
	vi.useRealTimers();
	vi.restoreAllMocks();
});

const emailed = (subject: string): string[] =>
	log.mock.calls
		.map(([line]: unknown[]) => String(line))
		.filter((line: string) => line.startsWith('[preview email]') && line.includes(subject))
		.map((line: string) => /^\[preview email\] ([^:]+):/.exec(line)![1]);

const change = (by: Device, asked: TeamChange, code?: string) =>
	by.post(TEAM_CHANGE_API, { ...asked, code });
async function team(by: Device): Promise<Team> {
	const answer = await by.post(TEAM_API);
	expect(answer.status).toBe(200);
	return (await answer.json()) as Team;
}
const memberOf = async (by: Device, email: string): Promise<TeamMember | undefined> =>
	(await team(by)).members.find((member) => member.email === email);
const isAdmin = async (who: Device) => (await who.session()).admin;
/** What a new admin does first: says they are 18 or over and yes to the rules. */
async function agree(who: Device): Promise<void> {
	await who.put('/api/account/adult', { adult: true });
	expect((await who.post(MODERATOR_AGREE_API)).status).toBe(204);
}

async function withStep(who: Device): Promise<() => Promise<string>> {
	const { key } = (await (await who.post(`${STEP}/start`)).json()) as SecondStepKey;
	const done = await who.post(`${STEP}/finish`, {
		code: await totpCode(key, totpStep(Date.now()))
	});
	expect(done.status).toBe(200);
	/** The app's next code, as each is good once. */
	return () => {
		vi.setSystemTime(Date.now() + STEP_MS);
		return totpCode(key, totpStep(Date.now()));
	};
}

describe('the team', () => {
	it('is seen by admins and changed by owners alone', async () => {
		const owner = await ownerOne();
		const admin = await signedIn(ADMIN_EMAIL);
		const person = await signedIn('person@example.com', 'Person');

		expect((await person.post(TEAM_API)).status).toBe(404);
		expect((await change(person, { action: 'add', who: 'Person', role: 'admin' })).status).toBe(
			404
		);
		expect(await team(admin)).toMatchObject({ owned: true, mine: 'admin' });
		expect((await change(admin, { action: 'add', who: 'Person', role: 'admin' })).status).toBe(409);
		expect(await isAdmin(person)).toBe(false);

		const { members, mine } = await team(owner);
		expect(mine).toBe('owner');
		// Owners first, the one with no account too.
		expect(members.map(({ role }) => role).lastIndexOf('owner')).toBe(1);
		expect(members.find(({ email }) => email === 'owner-2@example.com')).not.toHaveProperty('id');
		// Cloudflare named this one, so nobody gave the role.
		expect(members.find(({ email }) => email === ADMIN_EMAIL)).not.toHaveProperty('by');
	});

	it('gets an admin by username or email, who stops being one when removed', async () => {
		const owner = await ownerOne();
		const tenth = await signedIn('tenth@example.com', 'TheTenth');

		const added = await change(owner, { action: 'add', who: '@thetenth', role: 'admin' });
		expect(added.status).toBe(200);
		// Nothing of the admins' before they agree to the rules.
		expect(await tenth.session()).toMatchObject({ admin: false, agrees: true });
		expect((await tenth.post(TEAM_API)).status).toBe(404);
		expect((await tenth.post(MODERATOR_AGREE_API)).status).toBe(409);
		await agree(tenth);
		expect(await isAdmin(tenth)).toBe(true);
		expect(await tenth.session()).not.toHaveProperty('agrees');
		expect(await memberOf(owner, 'tenth@example.com')).toMatchObject({
			id: tenth.id,
			role: 'admin',
			by: 'OwnerOne',
			secondStep: false
		});
		expect(emailed('someone is now an admin')).toEqual(
			expect.arrayContaining(['owner-2@example.com', ADMIN_EMAIL, 'tenth@example.com'])
		);
		expect(
			(await change(owner, { action: 'add', who: 'tenth@example.com', role: 'admin' })).status
		).toBe(409);
		// Their own copy says so, without who.
		const { data } = await runExport(tenth);
		expect(data).toMatchObject({ teamRole: { role: 'admin' } });
		expect(JSON.stringify(data)).not.toContain(owner.id);

		const removed = await change(owner, { action: 'remove', account: tenth.id });
		expect(removed.status).toBe(200);
		expect(await isAdmin(tenth)).toBe(false);
		expect((await tenth.post(TEAM_API)).status).toBe(404);
		expect(await memberOf(owner, 'tenth@example.com')).toBeUndefined();
		expect(emailed('someone is no longer an admin')).toContain('tenth@example.com');

		const { lines } = (await (await owner.post(ADMIN_LOG_API)).json()) as AdminLog;
		const about = lines.filter(({ account }) => account === tenth.id);
		expect(about.map(({ action }) => action)).toEqual(['role-ended', 'role-admin']);
		expect(about[0].admin).toBe(owner.id);
	});

	it('leaves owners, accounts it can’t find and suspended ones as they are', async () => {
		const owner = await ownerOne();
		const other = await signedIn('owner-2@example.com', 'OwnerTwo');
		expect((await change(owner, { action: 'remove', account: other.id })).status).toBe(409);
		expect(await isAdmin(other)).toBe(true);
		expect(
			(await change(owner, { action: 'add', who: 'nobody-at-all', role: 'admin' })).status
		).toBe(409);
		expect((await change(owner, { action: 'add', who: ' ', role: 'admin' })).status).toBe(400);

		const rude = await signedIn('rude@example.com', 'Rude');
		const suspend = { action: 'suspend', account: rude.id, rule: 'spam', reason: 'Ads.', days: 7 };
		expect((await owner.post('/api/admin/act', suspend)).status).toBe(200);
		expect((await change(owner, { action: 'add', who: 'Rude', role: 'admin' })).status).toBe(409);
		// Nobody suspends an admin before the role is gone.
		const act = { ...suspend, account: other.id };
		expect((await owner.post('/api/admin/act', act)).status).toBe(409);
	});

	it('takes a code for each change, whatever was typed lately', async () => {
		const owner = await signedIn('owner-2@example.com', 'OwnerTwo');
		const next = await withStep(owner);
		await signedIn('coded@example.com', 'Coded');
		const add = { action: 'add', who: 'Coded', role: 'admin' } as const;
		// It set the step up a moment ago, which is enough for a deletion and not for this.
		expect((await change(owner, add)).status).toBe(403);
		const code = await next();
		expect((await change(owner, add, code)).status).toBe(200);
		const { id } = (await memberOf(owner, 'coded@example.com'))!;
		const remove = { action: 'remove', account: id! } as const;
		expect((await change(owner, remove)).status).toBe(403);
		expect((await change(owner, remove, code)).status).toBe(403);
		expect((await change(owner, remove, await next())).status).toBe(200);
	});

	it('clears a lost second step, which signs them out until they set it up again', async () => {
		const owner = await ownerOne();
		const lost = await signedIn('admin-9@example.com', 'LostPhone');
		await withStep(lost);
		expect(await memberOf(owner, 'admin-9@example.com')).toMatchObject({ secondStep: true });
		const reset = { action: 'reset-step', account: lost.id } as const;
		expect((await change(owner, reset)).status).toBe(200);
		expect((await lost.session()).user).toBeNull();
		expect(await memberOf(owner, 'admin-9@example.com')).toMatchObject({ secondStep: false });
		expect(emailed('2-Factor Authentication was reset')).toContain('admin-9@example.com');
		expect((await change(owner, { ...reset, account: owner.id })).status).toBe(409);
	});

	it('closes the games someone was watching when their rights end', async () => {
		const owner = await ownerOne();
		const other = await signedIn(ADMIN_EMAIL);
		const { code, host } = await openRoom();
		const told = () => host.last('admin-watching')?.on;
		const kept = await RoomPhone.watch(code, other);
		const ended: Record<string, (id: string) => Promise<Response>> = {
			removed: (account) => change(owner, { action: 'remove', account }),
			reset: (account) => change(owner, { action: 'reset-step', account }),
			out: (account) => other.post(`/api/admin/accounts/${account}/sign-out`)
		};
		for (const [name, end] of Object.entries(ended)) {
			const watcher = await signedIn(`watch-${name}@example.com`, `Watch${name}`);
			expect(
				(await change(owner, { action: 'add', who: `Watch${name}`, role: 'admin' })).status
			).toBe(200);
			await agree(watcher);
			const watching = await RoomPhone.watch(code, watcher);
			expect((await end(watcher.id)).status).toBe(200);
			await watching.until(() => watching.closed, `${name}: the game to close`);
			expect(watching.closed?.code).toBe(4404);
		}
		// Someone else's watching goes on, and the room knows when nobody does.
		expect(kept.closed).toBeUndefined();
		expect(told()).toBe(true);
		await other.post(`/api/admin/accounts/${other.id}/sign-out`);
		await host.until(() => told() === false, 'nobody watching');
	});

	it('keeps an owner’s email until Cloudflare names the new one', async () => {
		const owner = await ownerOne();
		const away = await owner.post('/api/account/email/start', { email: 'away@example.com' });
		expect(away.status).toBe(409);
		expect(await away.text()).toContain('OWNER_EMAILS');
	});
});

/** What the account's own Download my data holds. */
async function runExport(who: Device): Promise<{ data: object }> {
	const answer = await who.get('/api/account/export');
	expect(answer.status).toBe(200);
	return { data: (await answer.json()) as object };
}

describe('the list', () => {
	const emails: Record<string, string> = {
		'a@x.com': 'id-a',
		'b@x.com': 'id-b',
		'o@x.com': 'id-o'
	};
	/** A list of its own, with these settings. */
	const withStore = <T>(name: string, use: (as: (s: TeamSettings) => TeamStore) => Promise<T>) =>
		runInDurableObject(
			testEnv.ACCOUNT_DIRECTORY!.get(testEnv.ACCOUNT_DIRECTORY!.idFromName(name)),
			(_, state) => use((s) => new TeamStore(state.storage, s, async (email) => emails[email]))
		);
	const ADMIN_EMAILS = 'A@x.com, b@x.com,o@x.com,none@x.com';

	it('is ADMIN_EMAILS until an owner is named, then those accounts for good', () =>
		withStore('moving', async (as) => {
			const before = as({ ADMIN_EMAILS });
			expect(await before.roleOf('id-a', 'a@x.com')).toBe('admin');
			expect((await before.list()).listed).toEqual([]);
			expect((await before.list()).named).toHaveLength(4);
			expect(await as({}).roleOf('id-a', 'a@x.com')).toBeUndefined();

			const both = as({ ADMIN_EMAILS, OWNER_EMAILS: 'O@x.com' });
			expect(await both.roleOf('id-o', 'o@x.com')).toBe('owner');
			// One by coming here, the other by the list being read.
			expect(await both.roleOf('id-a', 'a@x.com')).toBe('admin');
			const list = await both.list();
			expect(list.owners).toEqual([{ email: 'o@x.com', id: 'id-o' }]);
			expect(list.listed.map(({ id }) => id).sort()).toEqual(['id-a', 'id-b']);
			expect(list.named).toEqual([{ email: 'none@x.com' }]);

			const after = as({ OWNER_EMAILS: 'o@x.com' });
			// By account, so a new address keeps the role.
			expect(await after.roleOf('id-b', 'new@x.com')).toBe('admin');
		}));

	it('doesn’t give a role back that was taken in the app or in Cloudflare', () =>
		withStore('removed', async (as) => {
			const both = as({ ADMIN_EMAILS, OWNER_EMAILS: 'o@x.com' });
			await both.list();
			expect(await both.end('id-a')).toBe(true);
			expect(await both.roleOf('id-a', 'a@x.com')).toBeUndefined();
			// An owner taken out of OWNER_EMAILS isn't an admin by the older setting.
			expect(await as({ ADMIN_EMAILS, OWNER_EMAILS: 'b@x.com' }).roleOf('id-o', 'o@x.com')).toBe(
				undefined
			);
		}));

	it('forgets who gave a role once their account is erased', () =>
		withStore('erased', async (as) => {
			const store = as({ OWNER_EMAILS: 'o@x.com' });
			await store.give('id-a', { role: 'admin', by: 'id-o', at: 1 });
			await store.give('id-b', { role: 'admin', by: 'id-a', at: 2 });
			await store.forget('id-a');
			expect((await store.list()).listed).toEqual([{ id: 'id-b', role: 'admin', by: null, at: 2 }]);
		}));

	it('lets owners in when it can’t be read, and nobody else', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		const broken = {
			get: () => Promise.reject(new Error('storage is down'))
		} as unknown as DurableObjectStorage;
		const store = new TeamStore(broken, { ADMIN_EMAILS, OWNER_EMAILS: 'o@x.com' }, async () => '');
		expect(await store.roleOf('id-o', 'o@x.com')).toBe('owner');
		expect(await store.roleOf('id-a', 'a@x.com')).toBeUndefined();
	});

	it('forgets a role with its account', async () => {
		const directory = directoryStub(testEnv)!;
		await directory.giveRole('gone-account', { role: 'admin', at: 1 });
		await directory.remove('gone-account');
		expect(await directory.listedRole('gone-account')).toBeUndefined();
	});
});
