/**
 * Public games are played with strangers, so they are for people 18 or over (Trevor,
 * 2026-12-22). The first time someone lists or joins one, `ensureAdult` asks in
 * `AdultDialog.svelte`, mounted once by the root layout; the account keeps the answer, and the
 * server checks it (worker/room-listing.ts, worker/schedule-routes.ts).
 *
 * Being recorded is for people 18 or over too (Trevor, 2026-12-22, picked "18 or over"), asked
 * the same way the first time a Record switch is turned on (`sayAdult`). Someone with no
 * account answers for that one game only.
 */
import { toast } from '#lib/ui/primitives/toaster.ts';
import { account } from './account.svelte.ts';
import { accountApi, AccountApiError } from './account-api.ts';
import { t } from '#lib/i18n/locale.svelte.ts';

/** Why it is asked, which the dialog says: a public game, or being recorded. */
export type AdultReason = 'public' | 'record';

let answer = $state.raw<((adult: boolean) => void) | undefined>(undefined);
let reason = $state<AdultReason>('public');

export const adultCheck = {
	/** Whether the question is on screen. */
	get asking(): boolean {
		return answer !== undefined;
	},
	get reason(): AdultReason {
		return reason;
	},
	answer(adult: boolean): void {
		const asked = answer;
		answer = undefined;
		asked?.(adult);
	}
};

function ask(why: AdultReason): Promise<boolean> {
	adultCheck.answer(false);
	reason = why;
	return new Promise<boolean>((resolve) => (answer = resolve));
}

/** True when the signed-in account said it is 18 or over, asking now if it hasn't yet. */
export async function ensureAdult(why: AdultReason = 'public'): Promise<boolean> {
	if (account.user?.adult) return true;
	if (!(await ask(why))) return false;
	try {
		account.updated(await accountApi.confirmAdult());
		return true;
	} catch (e) {
		toast(e instanceof AccountApiError ? e.message : t('account.offline'));
		return false;
	}
}

/**
 * True when this person says they are 18 or over: the account's answer when signed in (asking
 * and keeping it if there is none yet), or else a question each time, nothing kept.
 */
export function sayAdult(why: AdultReason): Promise<boolean> {
	return account.user ? ensureAdult(why) : ask(why);
}
