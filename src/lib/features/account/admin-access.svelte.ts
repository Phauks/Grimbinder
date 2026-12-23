/**
 * Whether an admin page may show itself. Someone who was an admin last time on this device gets
 * the page at once, empty until its list arrives (Trevor, 2026-12-23: "Improve checking
 * access"). That is only what shows: the server checks every admin request, and what it refuses
 * never reaches the page.
 */
import { account } from './account.svelte.ts';

export type AdminAccess = 'checking' | 'open' | 'refused' | 'failed';

export const adminAccess = {
	get current(): AdminAccess {
		if (account.admin) return 'open';
		if (account.status === 'checking') return account.adminHere ? 'open' : 'checking';
		return account.status === 'offline' ? 'failed' : 'refused';
	},
	/** After a list didn't come: asks who is signed in now, as an admin may no longer be one. */
	async stillAdmin(): Promise<boolean> {
		await account.refresh();
		return account.admin;
	}
};
