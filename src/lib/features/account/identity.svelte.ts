/**
 * Confirming it's you before a big change to the account (Trevor, 2026-12-22: a fresh code or the
 * password before changing the email or password, deleting the account or making an API key), and
 * before the page with its cards and receipts, so someone holding a signed-in device can't take
 * the account over. The server answers such a
 * request with `ConfirmRequired` unless this device signed in or confirmed in the last minutes
 * (CONFIRMED_MS), and an admin's with `SecondStepRequired` until the second step is entered;
 * `withIdentity` then asks in `IdentityDialog.svelte` or `SecondStepDialog.svelte`, both mounted
 * once by the root layout, and sends the same request again.
 */
import { t } from '#lib/i18n/locale.svelte.ts';
import { createQuestion, type Question } from '#lib/ui/question.svelte.ts';
import { AccountApiError } from './account-api.ts';
import {
	isConfirmRequired,
	isSecondStepRequired
} from '#lib/core/protocol/account/account-protocol.ts';

/** "Confirm it's you" (IdentityDialog.svelte). */
export const identity = createQuestion();
/** Setting up or entering an admin's second step (SecondStepDialog.svelte); yes once passed. */
export const secondStep = createQuestion();

function questionFor(error: unknown): Question | undefined {
	if (!(error instanceof AccountApiError) || error.status !== 403) return undefined;
	if (isConfirmRequired(error.body)) return identity;
	return isSecondStepRequired(error.body) ? secondStep : undefined;
}

/** Runs a change to the account, answering first what the server wants to know. */
export async function withIdentity<T>(change: () => Promise<T>): Promise<T> {
	const asked: Question[] = [];
	for (;;) {
		try {
			return await change();
		} catch (e) {
			const question = questionFor(e);
			// Each is asked once: a server that still wants it after a yes is a fault to show.
			if (!question || asked.includes(question)) throw e;
			asked.push(question);
			if (!(await question.ask())) throw new Error(t('account.identity.declined'), { cause: e });
		}
	}
}
