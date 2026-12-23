/** What the creators you follow published lately, for Updates (M172, Trevor, 2026-12-23). */
import type { WorkshopItem } from '#lib/core/workshop/workshop.ts';
import { account } from '#lib/features/account/account.svelte.ts';
import { errorMessage } from '#lib/features/errors/app-error.ts';
import { fetchFollowed } from './workshop-api.ts';
import { libraryVersion } from './workshop-library.svelte.ts';

class Followed {
	/**
	 * Those not in the Library when the list came: one downloaded since stays, so the rows
	 * don't move under your finger.
	 */
	items = $state.raw<WorkshopItem[]>([]);
	status = $state<'idle' | 'loading' | 'ready' | 'failed'>('idle');
	/** Why the last check failed; empty otherwise. */
	error = $state('');

	/** Asks again; signed out, you follow nobody. */
	async load(): Promise<void> {
		if (this.status === 'loading') return;
		this.status = 'loading';
		try {
			const items = account.status === 'signed-out' ? [] : await fetchFollowed();
			this.items = items.filter((item) => libraryVersion(item.id) === undefined);
			this.error = '';
			this.status = 'ready';
		} catch (e) {
			this.error = errorMessage(e);
			this.status = 'failed';
		}
	}
}

export const followed = new Followed();
