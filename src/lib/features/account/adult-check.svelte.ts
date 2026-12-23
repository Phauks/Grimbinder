/**
 * Public games are played with strangers, so they are for people 18 or over (Trevor,
 * 2026-12-22). The first time someone lists or joins one, `ensureAdult` asks in
 * `AdultDialog.svelte`, mounted once by the root layout; the account keeps the answer, and the
 * server checks it (worker/room-listing.ts, worker/schedule-routes.ts). Writing in the forum
 * asks the same (worker/forum/routes.ts, 2026-12-23), so whoever answered once isn't asked again.
 */
import { toast } from '#lib/ui/primitives/toaster.ts';
import { account } from './account.svelte.ts';
import { accountApi, AccountApiError } from './account-api.ts';
import { t } from '#lib/i18n/locale.svelte.ts';

/** What the person is about to do, which the question names. */
export type AdultFor = 'games' | 'forum';

let asker = $state<AdultFor>('games');
let answer = $state.raw<((adult: boolean) => void) | undefined>(undefined);

export const adultCheck = {
	/** Whether the question is on screen. */
	get asking(): boolean {
		return answer !== undefined;
	},
	/** What it is asked for. */
	get reason(): AdultFor {
		return asker;
	},
	answer(adult: boolean): void {
		const asked = answer;
		answer = undefined;
		asked?.(adult);
	}
};

/** True when the signed-in account said it is 18 or over, asking now if it hasn't yet. */
export async function ensureAdult(reason: AdultFor = 'games'): Promise<boolean> {
	if (account.user?.adult) return true;
	adultCheck.answer(false);
	asker = reason;
	if (!(await new Promise<boolean>((resolve) => (answer = resolve)))) return false;
	try {
		account.updated(await accountApi.confirmAdult());
		return true;
	} catch (e) {
		toast(e instanceof AccountApiError ? e.message : t('account.offline'));
		return false;
	}
}
