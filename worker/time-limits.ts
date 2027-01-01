/**
 * The nightly job that ends what is kept with a name or a person behind it (Trevor,
 * 2026-12-22, from the GDPR review; the privacy page says the same times): closed reports a
 * year after they closed, requests two years after they came, what admins did after a year, the admins' game history after two
 * years, forum posts two years after their last reply, codes admins handed out and who used them a year
 * after they stopped working, answers to surveys and who got a gift for one after a year, ratings of a Storyteller after two years,
 * events that are over, or that no admin looked at for 90 days,
 * and accounts nobody used for two years, after an email. An account with items in the Workshop
 * stays, because other people use them, and so does one that is paid for. It also erases what an
 * admin deleted a week ago (account/closed.ts), and reminds people whose free trial is about to be
 * paid for (payments/trials.ts).
 */
import { SITE_URL } from '../src/lib/core/brand.ts';
import { sweptTonight, unusedStep } from '../src/lib/core/protocol/account/unused-accounts.ts';
import { unusedAccountEmail, emailSender } from './account/email.ts';
import { directoryStub, userStub } from './account/objects.ts';
import { eraseClosed } from './account/closed.ts';
import { deleteAccount } from './account/delete.ts';
import type { Env } from './account/routes.ts';
import { currentSubscriptions, pays } from '../src/lib/core/payments/subscriptions.ts';
import { endOldEvents } from './events/store.ts';
import { forum } from './forum/api.ts';
import { friendGroup } from './friends/groups.ts';
import { gameLedger } from './game-ledger.ts';
import { paymentProviders } from './payments/providers.ts';
import { followTrials } from './payments/trials.ts';
import { promoBook } from './promo/api.ts';
import { reportBox } from './report-box.ts';
import { surveyBook } from './surveys/api.ts';
import { workshop } from './workshop-api.ts';

const DAY_MS = 24 * 60 * 60 * 1000;
const MONTH_MS = 30 * DAY_MS;
const YEAR_MS = 365 * 24 * 60 * 60 * 1000;

export async function endOldData(env: Env, now: number): Promise<void> {
	const jobs: [string, Promise<unknown> | undefined][] = [
		['reports', reportBox(env).dropClosed(now - YEAR_MS)],
		['requests', reportBox(env).dropUnclosed(now - 2 * YEAR_MS)],
		['admin log', reportBox(env).dropLog(now - YEAR_MS)],
		['game history', gameLedger(env)?.dropBefore(now - 2 * YEAR_MS)],
		['forum', forum(env)?.dropBefore(now - 2 * YEAR_MS)],
		['codes', promoBook(env)?.dropBefore(now - YEAR_MS, now)],
		['surveys', surveyBook(env)?.dropBefore(now - YEAR_MS)],
		['group licenses', endGroupLicenses(env, now)],
		['trials', followTrials(env, now)],
		['events', env.BUILD_FILES && endOldEvents(env.BUILD_FILES, now)],
		['pictures checked', reportBox(env).dropCheckedPictures(now - YEAR_MS)],
		// A year from reporting it to the authorities, which may be some days after locking it.
		['pictures locked', reportBox(env).dropLockedPictures(now - YEAR_MS - MONTH_MS)],
		['gifts left behind', reportBox(env).dropLeftGifts(now - MONTH_MS)],
		// A day early, so an address is gone within the 30 days its email says.
		['gifts by link', reportBox(env).dropOldOpenGifts(now - MONTH_MS + DAY_MS)],
		['accounts', endUnusedAccounts(env, now)],
		['closed', eraseClosed(env, now)]
	];
	const done = await Promise.allSettled(jobs.map(([, job]) => job));
	done.forEach((job, i) => {
		if (job.status === 'rejected') console.error(`Time limit: ${jobs[i][0]}`, job.reason);
	});
}

/** A group forgets its Pro licenses, and who held one, the night after they end. */
async function endGroupLicenses(env: Env, now: number): Promise<void> {
	const box = reportBox(env);
	for (const code of await box.licensedGroups()) {
		if (!(await friendGroup(env, code).licenses(now))) await box.groupLicensed(code, false);
	}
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
	// What its files hold now, for the admins' Usage (usage/book.ts): each account's once a month.
	await directoryStub(env)?.setStored('files', [[id, await user.fileBytes()]], now);
	const step = unusedStep(await user.use(now), now);
	if (step === 'keep' || (await workshop(env)?.mine(id, null))?.published.length) return;
	const site = new URL(SITE_URL);
	const paid = await currentSubscriptions(paymentProviders(env, site), user, now);
	if (paid.some((each) => pays(each, now))) return;
	if (step === 'delete') {
		// Left as it is when it can't all be deleted: the next round tries again.
		await deleteAccount(env, site, id);
		return;
	}
	// Marked only once the email went out: an account is never deleted without it.
	await emailSender(env, site).send(unusedAccountEmail(profile.email));
	await user.warned(now);
}
