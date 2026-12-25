/**
 * What waits for an admin, for the counts on the menu's admin rows and the Server page. Asked
 * for once someone is signed in as an admin, and again when they come back to the app after a
 * while; nobody else's device asks.
 */
import { untrack } from 'svelte';
import { account } from '#lib/features/account/account.svelte.ts';
import { fetchWithTimeout } from '#lib/ui/fetch.ts';
import {
	ADMIN_STATUS_API,
	serverProblems,
	type AdminStatus
} from '#lib/core/protocol/admin/admin-status-protocol.ts';

/** How old an answer may be before coming back to the app asks again. */
const FRESH_MS = 5 * 60 * 1000;

let status = $state.raw<AdminStatus>();
let askedAt = 0;

async function load(): Promise<void> {
	if (!account.admin) {
		status = undefined;
		return;
	}
	askedAt = Date.now();
	const response = await fetchWithTimeout(ADMIN_STATUS_API, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: '{}'
	});
	if (!response.ok) throw new Error(`HTTP ${response.status}`);
	const answer = (await response.json()) as AdminStatus;
	// Signed out while it was on its way.
	status = account.admin ? answer : undefined;
}

/** The counts are a help, not a page: without an answer they stay as they were. */
const loadQuietly = () => void load().catch(() => undefined);

// Signing in as an admin, signing out, and passing the second step, which leaves the user as it was.
$effect.root(() => {
	$effect(() => {
		if (account.admin) untrack(loadQuietly);
		else status = undefined;
	});
});
if (typeof document !== 'undefined') {
	document.addEventListener('visibilitychange', () => {
		if (document.visibilityState === 'visible' && Date.now() - askedAt > FRESH_MS) loadQuietly();
	});
}

export const adminStatus = {
	/** Undefined until the first answer, and for anyone who is not an admin. */
	get current(): AdminStatus | undefined {
		return status;
	},
	get serverCount(): number {
		return serverProblems(status);
	},
	get reportCount(): number {
		return status?.safetyReports ?? 0;
	},
	get hiddenPosts(): number {
		return status?.hiddenPosts ?? 0;
	},
	/** Asks again now; throws when there is no answer. */
	refresh: load
};
