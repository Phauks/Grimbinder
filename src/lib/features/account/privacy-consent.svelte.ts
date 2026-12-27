/**
 * Accepting the privacy policy before signing in (Trevor, 2026-10-18: "when creating an
 * account, require a user to accept the privacy policy"). The server answers a sign-in that
 * needs it with `PrivacyRequired`; `withPrivacyConsent` then asks in `PrivacyConsent.svelte`
 * and, once accepted, sends the same request again with the accepted version.
 */
import { t } from '#lib/i18n/locale.svelte.ts';
import { AccountApiError } from './account-api.ts';
import { isPrivacyRequired } from '#lib/core/protocol/account/account-protocol.ts';

/**
 * Who is asked: someone making an account, signing in to theirs, joining a room without one, or
 * signed in when the policies changed (`PolicyChanged.svelte`).
 */
export type PolicyAsk = 'creating' | 'signIn' | 'guest' | 'changed';

interface Question {
	asked: PolicyAsk;
	answer: (accepted: boolean) => void;
}

let question = $state<Question | undefined>(undefined);
/** Asked this visit, so the dialog's code is loaded and stays for its closing animation. */
let wanted = $state(false);

export const privacyConsent = {
	/** What the dialog is asking now, if anything. */
	get question(): Question | undefined {
		return question;
	},
	/** Whether the root layout loads the dialog. */
	get wanted(): boolean {
		return wanted;
	},
	answer(accepted: boolean): void {
		const asked = question;
		question = undefined;
		asked?.answer(accepted);
	}
};

/** Asks someone to accept the Terms and privacy policy, in `PrivacyConsent.svelte`. */
export function askPolicies(asked: PolicyAsk): Promise<boolean> {
	question?.answer(false);
	wanted = true;
	return new Promise((resolve) => (question = { asked, answer: resolve }));
}

/**
 * Runs a sign-in, asking for the privacy policy first when the server says it is needed.
 * `already` is the version the form itself had accepted, when making an account; the server may
 * have a newer one, as it updates before the app does, and then asks for that.
 */
export async function withPrivacyConsent<T>(
	signIn: (accepted?: string) => Promise<T>,
	already?: string
): Promise<T> {
	try {
		return await signIn(already);
	} catch (e) {
		if (!(e instanceof AccountApiError && e.status === 403 && isPrivacyRequired(e.body))) throw e;
		const { version, creating } = e.body.privacy;
		if (!(await askPolicies(creating ? 'creating' : 'signIn')))
			throw new Error(t('account.privacy.declined'), { cause: e });
		return signIn(version);
	}
}
