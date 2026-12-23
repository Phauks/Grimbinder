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

/** Keeps or takes back the account's answer; false, with the reason shown, when it couldn't. */
export async function saveAdult(adult: boolean): Promise<boolean> {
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
 * It waits for the session check, so a page opened by link asks once, with the account known,
 * and keeps the answer on the account. Untracked, so an effect may ask (Join game, when a listed
 * room turns them away): the question reads and replaces its own state, which in an effect ran
 * it again until Svelte stopped it.
 */
export async function ensureAdult(feature: AdultFeature): Promise<boolean> {
	if (untrack(() => account.status) === 'checking') await account.refresh();
	const said = untrack(() => (account.user ? account.user.adult : deviceAge.atLeast(ADULT_AGE)));
	if (said) return true;
	const asked = new Promise<boolean>((answer) =>
		untrack(() => {
			adultCheck.answer(false);
			question = { feature, answer };
		})
	);
	if (!(await asked)) return false;
	if (untrack(() => account.user)) return saveAdult(true);
	deviceAge.say(ADULT_AGE);
	return true;
}
