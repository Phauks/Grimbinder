/** Calls to `/api/codes/*` and, for admins, `/api/admin/codes` (core/promo/promo.ts). */
import {
	ADMIN_PROMO_API,
	PROMO_LOOK_API,
	PROMO_USE_API,
	type AdminPromos,
	type PromoAsk,
	type PromoDetails,
	type PromoLook,
	type PromoUsed
} from '#lib/core/promo/promo.ts';
import { AccountApiError, call } from '#lib/features/account/account-api.ts';

export const lookAtCode = (code: string): Promise<PromoLook> =>
	call(PROMO_LOOK_API, 'POST', { code });

/** `choice`: the reward they picked, of a code that gives one of several. */
export const useCode = (code: string, choice?: number): Promise<PromoUsed> =>
	call(PROMO_USE_API, 'POST', { code, choice });

export const askCodes = (ask: Exclude<PromoAsk, { ask: 'one' }>): Promise<AdminPromos> =>
	call(ADMIN_PROMO_API, 'POST', ask);
export const codeDetails = (id: string): Promise<PromoDetails> =>
	call(ADMIN_PROMO_API, 'POST', { ask: 'one', id } satisfies PromoAsk);

/** Why the server said no, when it said so with a 409. */
export function refusalOf<T extends string>(error: unknown): T | undefined {
	if (!(error instanceof AccountApiError) || error.status !== 409) return undefined;
	return (error.body as { refusal?: T } | undefined)?.refusal;
}
