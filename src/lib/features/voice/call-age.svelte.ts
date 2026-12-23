/**
 * A call is for people 13 or over (core/ages.ts; Trevor, 2026-12-22). An account said so when it
 * was made; without one, someone says it once on this device, in the call's set-up (CallSetup).
 */
import { AGES } from '#lib/core/ages.ts';
import { account } from '#lib/features/account/account.svelte.ts';
import { deviceAge } from '#lib/features/account/device-age.svelte.ts';

export const callAge = {
	/** Not known yet: who is signed in is still being asked. */
	get checking(): boolean {
		return account.status === 'checking' && !deviceAge.atLeast(AGES.call);
	},
	/** Nobody has said it here yet. */
	get needed(): boolean {
		return !account.user && !deviceAge.atLeast(AGES.call);
	},
	say(): void {
		deviceAge.say(AGES.call);
	}
};
