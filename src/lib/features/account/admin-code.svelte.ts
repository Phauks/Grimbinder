/**
 * The code an admin types again before deleting someone's account or a group, or restoring a
 * backup (worker/admin-code.ts). The server decides; this only knows whether this page typed one
 * so lately that asking again would be for nothing.
 */
import { isCodeRequired, STEP_FRESH_MS } from '#lib/core/protocol/account/account-protocol.ts';
import { account } from './account.svelte.ts';

/** Asked for this much sooner than the server would, so none runs out while a sheet is filled in. */
const MARGIN_MS = 2 * 60 * 1000;

let last: { account: string | undefined; at: number } | undefined;

export const adminCode = {
	/** Whether to ask for one. An account with no second step is the local server's. */
	needed(): boolean {
		const fresh =
			last?.account === account.user?.id && Date.now() - last!.at < STEP_FRESH_MS - MARGIN_MS;
		return account.secondStep === 'done' && !(last && fresh);
	},
	/** The server took a code. */
	taken(): void {
		last = { account: account.user?.id, at: Date.now() };
	}
};

/** The server wants a code, or didn't take the one it got; the message says which. */
export class CodeRefused extends Error {
	override name = 'CodeRefused';
}

/** Why an admin's request failed, in the server's words. */
export async function refusalOf(response: Response): Promise<Error> {
	const text = await response.text();
	let body: unknown;
	try {
		body = JSON.parse(text);
	} catch {
		return new Error(text || `HTTP ${response.status}`);
	}
	if (!isCodeRequired(body)) return new Error(`HTTP ${response.status}`);
	last = undefined;
	return new CodeRefused(body.error);
}
