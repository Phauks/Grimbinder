/**
 * Free trials of Pro on the server (src/lib/core/payments/trials.ts): who may start one, what
 * happens once a provider says one did, and each night the reminder before the first payment. Off
 * until `TRIAL_KEY` is set.
 */
import type { PaymentProvider, PlanOffer } from '../../src/lib/core/payments/payment-provider.ts';
import {
	RENEWAL_GRACE_MS,
	refresh,
	type KeptSubscription
} from '../../src/lib/core/payments/subscriptions.ts';
import {
	mailbox,
	monthStart,
	remindsNow,
	TRIAL_RECORD_MS,
	TRIALS_A_MONTH,
	type TrialOffer
} from '../../src/lib/core/payments/trials.ts';
import { SITE_URL } from '../../src/lib/core/brand.ts';
import { toHex } from '../../src/lib/core/codes/hash.ts';
import { emailSender, type Email, type EmailEnv } from '../account/email.ts';
import { userStub, type AccountEnv } from '../account/objects.ts';
import { reportBox, type ReportBoxEnv } from '../report-box.ts';
import { isLocal, paymentProviders, type PaymentEnv } from './providers.ts';
import { trialEndingEmail, trialStartedEmail, type FirstPayment } from './trial-emails.ts';
import type { TrialEmail } from './trial-records.ts';

export interface TrialEnv {
	/**
	 * A secret that scrambles the email addresses and cards that had a trial, so that a record can't
	 * be guessed back. Changing it forgets who had one; unset, there are no trials.
	 */
	TRIAL_KEY?: string;
	/** How many may start in a month, instead of `TRIALS_A_MONTH`; `0` for none. */
	TRIALS_A_MONTH?: string;
}
type Env = TrialEnv & PaymentEnv & AccountEnv & ReportBoxEnv & EmailEnv;

const keyOf = (env: TrialEnv, url: URL): string | undefined =>
	env.TRIAL_KEY || (isLocal(url) ? 'local' : undefined);

function most(env: TrialEnv): number {
	const set = env.TRIALS_A_MONTH?.trim();
	return set && /^\d+$/.test(set) ? Number(set) : TRIALS_A_MONTH;
}

async function scrambled(secret: string, kind: 'email' | 'card', value: string): Promise<string> {
	const text = new TextEncoder();
	const algorithm = { name: 'HMAC', hash: 'SHA-256' };
	const key = await crypto.subtle.importKey('raw', text.encode(secret), algorithm, false, ['sign']);
	const signed = await crypto.subtle.sign('HMAC', key, text.encode(`${kind}:${value}`));
	return toHex(new Uint8Array(signed));
}

/** Whether the account may start one now; undefined where there are none. */
export async function trialOffer(
	env: Env,
	url: URL,
	accountId: string,
	subscriptions: readonly KeptSubscription[],
	now: number
): Promise<TrialOffer | undefined> {
	const secret = keyOf(env, url);
	const limit = most(env);
	if (!secret || !limit) return undefined;
	const profile = await userStub(env, accountId).profile();
	// One that never started, such as a card refused at the start, was never Pro.
	const paid = subscriptions.some(({ state }) => state !== 'waiting');
	if (!profile || paid || profile.given || profile.gift) return 'used';
	const mail = await scrambled(secret, 'email', mailbox(profile.email));
	const { used, started } = await reportBox(env).trialsOf(mail, monthStart(now));
	if (used) return 'used';
	return started >= limit ? 'full' : 'open';
}

type Trial = KeptSubscription & { accountId: string };

/**
 * A provider says something happened to a subscription in its trial. The first time, the trial is
 * recorded and its person gets the email with the price, the date and how to cancel. If the card or
 * the email address had one before, it ends now, and nothing is charged.
 */
export async function settleTrial(
	env: Env,
	url: URL,
	provider: PaymentProvider,
	trial: Trial,
	now: number
): Promise<void> {
	const secret = keyOf(env, url);
	const { accountId: account, id } = trial;
	const user = userStub(env, account);
	const profile = await user.profile();
	if (!secret || !profile) return;
	const card = await provider.cardOf(id);
	const box = reportBox(env);
	const start = await box.startTrial({
		account,
		provider: provider.id,
		id,
		mail: await scrambled(secret, 'email', mailbox(profile.email)),
		card: card && (await scrambled(secret, 'card', card)),
		now,
		deleteAt: trial.paidUntil + TRIAL_RECORD_MS
	});
	if (start === 'used') {
		await provider.cancel(id, 'now');
		await refresh(provider, id, () => user);
		await user.moderate({ tell: { at: now, trial: 'used' } });
	} else if (!trial.cancels) {
		await sendOnce(env, url, account, 'welcomed', async () =>
			trialStartedEmail(profile.email, await firstPaymentOf(provider, trial))
		);
	}
}

/** Each night: reminds those whose first payment is near, and forgets the trials that are over. */
export async function followTrials(env: Env, now: number, site = new URL(SITE_URL)): Promise<void> {
	const box = reportBox(env);
	await box.dropTrialRecords(now);
	const providers = paymentProviders(env, site);
	for (const running of await box.runningTrials()) {
		const provider = providers.find(({ id }) => id === running.provider);
		if (!provider) continue;
		try {
			await followTrial(env, site, provider, running, now);
		} catch (error) {
			// Tomorrow tries again; one person's trouble doesn't stop the others.
			console.error('Trials: one', error);
		}
	}
}

async function followTrial(
	env: Env,
	site: URL,
	provider: PaymentProvider,
	{ account, id, reminded }: { account: string; id: string; reminded: boolean },
	now: number
): Promise<void> {
	const user = userStub(env, account);
	const trial = await refresh(provider, id, () => user);
	if (trial?.trial && trial.state === 'late' && now >= trial.paidUntil + RENEWAL_GRACE_MS) {
		// Its first payment never came through and Pro has stopped, so nothing may be charged later.
		await provider.cancel(id, 'now');
		await refresh(provider, id, () => user);
	} else if (trial?.trial) {
		if (reminded || trial.state !== 'active' || trial.cancels) return;
		if (!remindsNow(trial.paidUntil, now)) return;
		const profile = await user.profile();
		if (!profile) return;
		const first = await firstPaymentOf(provider, trial);
		const sent = await sendOnce(env, site, account, 'reminded', async () =>
			trialEndingEmail(profile.email, first)
		);
		if (sent) await user.moderate({ tell: { at: now, trial: 'ends', ...first } });
		return;
	}
	await reportBox(env).endTrial(account);
}

/** Marked before it goes, so two notices at once send one; unmarked when it couldn't be sent. */
async function sendOnce(
	env: Env,
	url: URL,
	account: string,
	which: TrialEmail,
	email: () => Promise<Email>
): Promise<boolean> {
	const box = reportBox(env);
	if (!(await box.markTrialEmail(account, which, true))) return false;
	try {
		await emailSender(env, url).send(await email());
	} catch (error) {
		await box.markTrialEmail(account, which, false);
		throw error;
	}
	return true;
}

/** What is paid when the trial ends, from the provider's own price. */
async function firstPaymentOf(provider: PaymentProvider, trial: Trial): Promise<FirstPayment> {
	const offer = (await provider.offers()).find(({ plan }) => plan === trial.plan);
	if (!offer) throw new Error(`No price for ${trial.plan}`);
	return { until: trial.paidUntil, ...priceOf(offer, trial.coversFees), every: offer.every };
}

const priceOf = ({ amount, currency, covering }: PlanOffer, covers: boolean) => ({
	amount: covers && covering ? covering.total : amount,
	currency
});
