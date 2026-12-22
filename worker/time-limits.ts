/**
 * The nightly job that ends what is kept with a name or a person behind it (Trevor,
 * 2026-12-22, from the GDPR review; the privacy page says the same times): closed reports a
 * year after they closed, the admins' game history after two years, and accounts nobody used
 * for two years, after an email. An account with items in the Workshop stays, because other
 * people use them.
 */
import { SITE_URL } from '../src/lib/core/brand.ts';
import { sweptTonight, unusedStep } from '../src/lib/features/account/unused-accounts.ts';
import { unusedAccountEmail, emailSender } from './account/email.ts';
import { directoryStub, userStub } from './account/objects.ts';
import { deleteAccount, type Env } from './account/routes.ts';
import { gameLedger } from './game-ledger.ts';
import { reportBox } from './report-box.ts';
import { workshop } from './workshop-api.ts';

const YEAR_MS = 365 * 24 * 60 * 60 * 1000;

export async function endOldData(env: Env, now: number): Promise<void> {
	const jobs: [string, Promise<unknown> | undefined][] = [
		['reports', reportBox(env).dropClosed(now - YEAR_MS)],
		['game history', gameLedger(env)?.dropBefore(now - 2 * YEAR_MS)],
		['accounts', endUnusedAccounts(env, now)]
	];
	const done = await Promise.allSettled(jobs.map(([, job]) => job));
	done.forEach((job, i) => {
		if (job.status === 'rejected') console.error(`Time limit: ${jobs[i][0]}`, job.reason);
	});
}

async function endUnusedAccounts(env: Env, now: number): Promise<void> {
	const ids = (await directoryStub(env)?.ids()) ?? [];
	for (const id of ids.filter((each) => sweptTonight(each, now))) {
		try {
			await endUnusedAccount(env, id, now);
		} catch (e) {
			// The next round tries again; one account's trouble doesn't stop the others.
			console.error('Time limit: an account', e);
		}
	}
}

async function endUnusedAccount(env: Env, id: string, now: number): Promise<void> {
	const user = userStub(env, id);
	const profile = await user.profile();
	if (!profile) return;
	const step = unusedStep(await user.use(now), now);
	if (step === 'keep' || (await workshop(env)?.mine(id, null))?.published.length) return;
	if (step === 'delete') return deleteAccount(env, id);
	// Marked only once the email went out: an account is never deleted without it.
	await emailSender(env, new URL(SITE_URL)).send(unusedAccountEmail(profile.email));
	await user.warned(now);
}
