/** Called once when the app shell mounts: checks who is signed in on this device. */
import { account } from './account.svelte.ts';
// Follow a sign-in: sync loads every kind it knows (signed-in.ts) before its first request.
import './first-sign-in.svelte.ts';
import './sync/sync.svelte.ts';

export function startAccount(): Promise<void> {
	return account.refresh();
}
