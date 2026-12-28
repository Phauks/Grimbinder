import { runInDurableObject } from 'cloudflare:test';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
	CONFIRMED_MS,
	STEP_FRESH_MS,
	type SecondStepKey
} from '../src/lib/core/protocol/account/account-protocol.ts';
import {
	ADMIN_COPIES_TAKE,
	adminCopyPath,
	type ServerCopy
} from '../src/lib/core/protocol/account/admin-copies-protocol.ts';
import {
	ADMIN_ACT_API,
	ADMIN_LOG_API,
	DELETIONS_PER_DAY,
	DELETIONS_PER_HOUR,
	type AdminLog
} from '../src/lib/core/protocol/admin/act-protocol.ts';
import { totpCode, totpStep } from './account/totp.ts';
import { returnDeletion, takeDeletion } from './admin-turns.ts';
import { localReports } from './report-box.ts';
import { type Device, FIRST_PASSWORD, signedIn, testEnv } from './testing/client.ts';

// What keeps a stolen admin account from doing much (Trevor, 2026-12-27): a code again before a
// deletion or a restore, a limit on deletions, and an email to every admin.

const HOUR = 60 * 60 * 1000;
const STEP = '/api/account/second-step';

const later = (ms: number) => vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + ms });
const appCode = (key: string) => totpCode(key, totpStep(Date.now()));

/** An address of its own for each test: one gets only so many sign-in codes an hour. */
let admins = 0;
let email = '';
let log: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
	email = `admin-${++admins}@example.com`;
	later(0);
	log = vi.spyOn(console, 'log').mockImplementation(() => {});
});
afterEach(() => {
	vi.useRealTimers();
	vi.restoreAllMocks();
});

/** Who was emailed something whose subject holds `subject`, and what one said. */
function emailed(subject: string): { to: string[]; text: string } {
	const sent = log.mock.calls
		.map(([line]: unknown[]) => String(line))
		.filter((line: string) => line.startsWith('[preview email]') && line.includes(subject));
	return {
		to: sent.map((line: string) => /^\[preview email\] ([^:]+):/.exec(line)![1]).sort(),
		text: sent[0] ?? ''
	};
}
const everyAdmin = [testEnv.OWNER_EMAILS, testEnv.ADMIN_EMAILS]
	.flatMap((l) => l!.split(','))
	.sort();

/** An admin with the second step set up on this device just now. */
async function adminWithStep(): Promise<{ admin: Device & { id: string }; key: string }> {
	const admin = await signedIn(email, `Boss${admins}`);
	const { key } = (await (await admin.post(`${STEP}/start`)).json()) as SecondStepKey;
	const done = await admin.post(`${STEP}/finish`, { code: await appCode(key) });
	expect(done.status).toBe(200);
	return { admin, key };
}

const deletion = (account: string) =>
	({ action: 'delete-account', account, rule: 'spam', reason: 'Adverts.' }) as const;

describe('an act that can’t be taken back', () => {
	it('asks for a code once the last one is ten minutes old, and takes each once', async () => {
		const { admin, key } = await adminWithStep();
		const target = await signedIn('first-target@example.com', 'FirstTarget');
		later(STEP_FRESH_MS + 1000);

		const asked = await admin.post(ADMIN_ACT_API, deletion(target.id));
		expect(asked.status).toBe(403);
		expect(await asked.json()).toMatchObject({ code: true });
		const code = await appCode(key);
		const wrong = code === '000000' ? '000001' : '000000';
		const refused = await admin.post(ADMIN_ACT_API, { ...deletion(target.id), code: wrong });
		expect(refused.status).toBe(403);
		expect((await target.session()).user).not.toBeNull();
		// Nothing else asks for one.
		const cleared = { action: 'remove-username', account: target.id, rule: 'asked' };
		expect((await admin.post(ADMIN_ACT_API, cleared)).status).toBe(200);

		expect((await admin.post(ADMIN_ACT_API, { ...deletion(target.id), code })).status).toBe(200);
		expect((await target.session()).user).toBeNull();
		// The code counts for the next ten minutes, and then is used.
		const next = await signedIn('second-target@example.com');
		expect((await admin.post(ADMIN_ACT_API, deletion(next.id))).status).toBe(200);
		later(STEP_FRESH_MS + 1000);
		const last = await signedIn('third-target@example.com');
		expect((await admin.post(ADMIN_ACT_API, { ...deletion(last.id), code })).status).toBe(403);
	});

	it('asks before a group is deleted and a backup restored, and emails every admin', async () => {
		const { admin, key } = await adminWithStep();
		const owner = await signedIn('circle@example.com', 'Circle');
		const made = await owner.post('/api/friends/groups/create', { name: 'Rude Circle' });
		const { code: group } = (await made.json()) as { code: string };
		const taken = await admin.post(ADMIN_COPIES_TAKE);
		const { copy } = (await taken.json()) as { copy: ServerCopy };
		later(STEP_FRESH_MS + 1000);

		const close = { action: 'delete-group', group, rule: 'spam', reason: 'Adverts.' };
		const restore = { accounts: [], items: [], reports: [], games: true, replace: false };
		const restoring = adminCopyPath(copy.id, 'restore');
		expect((await admin.post(ADMIN_ACT_API, close)).status).toBe(403);
		expect((await admin.post(restoring, restore)).status).toBe(403);
		expect(emailed('was deleted').to).toEqual([]);
		expect(emailed('was restored').to).toEqual([]);

		const code = await appCode(key);
		expect((await admin.post(restoring, { ...restore, code })).status).toBe(200);
		expect((await admin.post(ADMIN_ACT_API, close)).status).toBe(200);
		expect(emailed('was restored').to).toEqual(everyAdmin);
		expect(emailed('a group was deleted').to).toEqual(everyAdmin);
		// Which one by its code, so no mailbox keeps its name.
		expect(emailed('a group was deleted').text).toContain(group);
		expect(emailed('a group was deleted').text).not.toContain('Rude Circle');
	});

	it('is replacing the second step too, which also confirms it’s them and is emailed', async () => {
		const { admin, key } = await adminWithStep();
		later(CONFIRMED_MS + STEP_FRESH_MS);
		const start = () => admin.post(`${STEP}/start`);
		expect(await (await start()).json()).toMatchObject({ confirm: true });
		await admin.post('/api/account/confirm', { password: FIRST_PASSWORD });
		const asked = await start();
		expect(asked.status).toBe(403);
		expect(await asked.json()).toMatchObject({ code: true });

		expect((await admin.post(`${STEP}/enter`, { code: await appCode(key) })).status).toBe(200);
		const { key: next } = (await (await start()).json()) as SecondStepKey;
		expect(emailed('replaced their 2-Factor').to).toEqual([]);
		const done = await admin.post(`${STEP}/finish`, { code: await appCode(next) });
		expect(done.status).toBe(200);
		expect(emailed('replaced their 2-Factor').to).toEqual(everyAdmin);
	});
});

describe('deletions by one admin', () => {
	it('stop at the hour’s limit, which the other admins hear of once', async () => {
		const { admin } = await adminWithStep();
		// One that is gone already takes no turn.
		const gone = await signedIn('gone@example.com');
		expect((await gone.delete('/api/account')).ok).toBe(true);
		expect((await admin.post(ADMIN_ACT_API, deletion(gone.id))).status).toBe(404);
		for (let i = 0; i < DELETIONS_PER_HOUR; i++) {
			const target = await signedIn(`many-${i}@example.com`, i ? undefined : 'ManyOne');
			expect((await admin.post(ADMIN_ACT_API, deletion(target.id))).status).toBe(200);
		}
		expect(emailed('an account was deleted').text).toContain('Any admin can keep the account');
		expect(emailed('an account was deleted').text).not.toContain('ManyOne');
		const spared = await signedIn('spared@example.com');
		for (let i = 0; i < 2; i++) {
			expect((await admin.post(ADMIN_ACT_API, deletion(spared.id))).status).toBe(429);
		}
		expect((await spared.session()).user).not.toBeNull();
		expect(emailed('stopped from deleting').to).toEqual(everyAdmin);
		const { lines } = (await (await admin.post(ADMIN_LOG_API)).json()) as AdminLog;
		const stops = lines.filter(({ action }) => action === 'delete-stopped');
		expect(stops).toMatchObject([{ admin: admin.id }]);
	});

	it('are counted for each admin, by the hour and by the day', async () => {
		await runInDurableObject(localReports(testEnv, 'turns'), (_, { storage: { sql } }) => {
			const take = (now: number, by = 'a') => takeDeletion(sql, by, now);
			const start = 1_000_000_000;
			for (let i = 0; i < DELETIONS_PER_HOUR; i++) expect(take(start).ok).toBe(true);
			expect(take(start)).toEqual({ ok: false, tell: true });
			expect(take(start + 1)).toEqual({ ok: false, tell: false });
			expect(take(start, 'b').ok).toBe(true);
			// A turn given back can be taken again.
			const later = start + HOUR;
			const turn = take(later);
			if (turn.ok) returnDeletion(sql, turn.id);
			for (let i = DELETIONS_PER_HOUR; i < DELETIONS_PER_DAY; i++) {
				expect(take(later).ok).toBe(true);
			}
			expect(take(start + 3 * HOUR)).toEqual({ ok: false, tell: true });
			expect(take(start + 24 * HOUR).ok).toBe(true);
		});
	});
});

it('signing another admin out everywhere is emailed to every admin, and anyone else’s is not', async () => {
	const { admin } = await adminWithStep();
	const player = await signedIn('signed-out@example.com');
	const other = await signedIn('admin@example.com', 'OtherBoss');
	await admin.post(`/api/admin/accounts/${player.id}/sign-out`);
	expect(emailed('signed out everywhere').to).toEqual([]);
	await admin.post(`/api/admin/accounts/${other.id}/sign-out`);
	expect((await other.session()).user).toBeNull();
	expect(emailed('signed out everywhere').to).toEqual(everyAdmin);
	expect(emailed('signed out everywhere').text).toContain('@OtherBoss');
});
