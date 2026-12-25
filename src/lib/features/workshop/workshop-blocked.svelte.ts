/**
 * What the people you block made in the Workshop (Trevor, 2026-12-25), by id: it leaves your
 * lists. The server says which, as a username on an item may be one its author no longer has.
 */
import { untrack } from 'svelte';
import type { BlockedWork } from '#lib/core/workshop/workshop-blocked.ts';
import { account } from '#lib/features/account/account.svelte.ts';
import { reportError } from '#lib/features/errors/report.svelte.ts';
import { friends } from '#lib/features/friends/friends.svelte.ts';
import { fetchBlocked } from './workshop-api.ts';

class WorkshopBlocked {
	#work = $state.raw<BlockedWork>({ items: [], reviews: [] });
	readonly #items = $derived<ReadonlySet<string>>(new Set(this.#work.items));
	readonly #reviews = $derived<ReadonlySet<string>>(new Set(this.#work.reviews));
	#turn = 0;
	/** A list or page of the Workshop asked: until then nothing here needs it. */
	asked = false;

	/** Asks again; a list still shows when this fails, with nothing left out. */
	async load(): Promise<void> {
		this.asked = true;
		const turn = ++this.#turn;
		let work: BlockedWork = { items: [], reviews: [] };
		if (account.status === 'signed-in') {
			try {
				work = await fetchBlocked();
			} catch (e) {
				reportError(e, { area: 'workshop', notify: false });
				return;
			}
		}
		if (turn === this.#turn) this.#work = work;
	}

	item = (id: string): boolean => this.#items.has(id);
	review = (id: string): boolean => this.#reviews.has(id);
}

export const workshopBlocked = new WorkshopBlocked();

// Someone blocked or unblocked, or another account signed in, with a list already here.
$effect.root(() => {
	const who = $derived(
		`${account.status} ${(friends.data?.blocked ?? []).map(({ id }) => id).join()}`
	);
	$effect(() => {
		void who;
		untrack(() => {
			if (workshopBlocked.asked) void workshopBlocked.load();
		});
	});
});
