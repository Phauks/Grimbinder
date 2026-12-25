/**
 * Some parts of the app are for people 18 or over (core/ages.ts). The first time someone uses
 * one, `ensureAdult` asks in `AdultDialog.svelte`, mounted once by the root layout, and says why;
 * that one yes covers them all. The account keeps it and the server checks it
 * (worker/room-listing.ts, worker/schedule-routes.ts); without an account, this device does.
 */
import { untrack } from 'svelte';
import { ADULT_AGE, type AdultFeature } from '#lib/core/ages.ts';
import { toast } from '#lib/ui/primitives/toaster.ts';
import { account } from './account.svelte.ts';
import { accountApi, AccountApiError } from './account-api.ts';
import { deviceAge } from './device-age.svelte.ts';
import { t } from '#lib/i18n/locale.svelte.ts';

interface Question {
	feature: AdultFeature;
	answer: (adult: boolean) => void;
}
let question = $state.raw<Question | undefined>(undefined);

export const adultCheck = {
	/** What the question on screen is asked for; undefined while there is none. */
	get asking(): AdultFeature | undefined {
		return question?.feature;
	},
	answer(adult: boolean): void {
		const asked = question;
		question = undefined;
		asked?.answer(adult);
	}
};

/**
 * Keeps or takes back the answer, on the account or, without one, on this device; false, with the
 * reason shown, when it couldn't.
 */
export async function saveAdult(adult: boolean): Promise<boolean> {
	if (!account.user) {
		if (adult) deviceAge.say(ADULT_AGE);
		else deviceAge.forget();
		return true;
	}
	try {
		account.updated(await accountApi.setAdult(adult));
		return true;
	} catch (e) {
		toast(e instanceof AccountApiError ? e.message : t('account.offline'));
		return false;
	}
}

/**
 * True when this person said they are 18 or over, asking now, for `feature`, if they haven't yet.
 * Untracked: an effect that asks (a room that turned this phone away) must not run again because
 * of what is read here; the question it had just put up froze Join game (2026-12-23).
 */
export function ensureAdult(feature: AdultFeature): Promise<boolean> {
	return untrack(() => askAdult(feature));
}

async function askAdult(feature: AdultFeature): Promise<boolean> {
	await account.checked();
	if (account.user ? account.user.adult : deviceAge.atLeast(ADULT_AGE)) return true;
	adultCheck.answer(false);
	if (!(await new Promise<boolean>((answer) => (question = { feature, answer })))) return false;
	return saveAdult(true);
}
