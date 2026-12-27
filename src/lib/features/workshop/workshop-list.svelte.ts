/**
 * The Workshop's listed items for Search, fetched when Search first shows them and again when
 * asked. Not kept on the device: the counts change all the time.
 */
import type { WorkshopItem } from '#lib/core/workshop/workshop.ts';
import { errorMessage } from '#lib/features/errors/app-error.ts';
import { fetchItems } from './workshop-api.ts';
import { outside } from './outside.svelte.ts';
import { workshopBlocked } from './workshop-blocked.svelte.ts';

class WorkshopList {
	#all = $state.raw<WorkshopItem[]>([]);
	/** Without what the people you block published. */
	readonly items = $derived(this.#all.filter((item) => !workshopBlocked.item(item.id)));
	status = $state<'idle' | 'loading' | 'ready' | 'failed'>('idle');
	/** Why the last load failed; empty otherwise. */
	error = $state('');

	#loading: Promise<void> | undefined;

	/**
	 * Fetches the list unless it is already here; `again` fetches it anyway. One already on its
	 * way is waited for, so whoever asks has it once this is done.
	 */
	load(again = false): Promise<void> {
		if (this.status === 'ready' && !again) return Promise.resolve();
		this.#loading ??= this.#fetch().finally(() => (this.#loading = undefined));
		return this.#loading;
	}

	async #fetch(): Promise<void> {
		this.status = 'loading';
		try {
			// Together, so nothing shows and then goes.
			[this.#all] = await Promise.all([fetchItems(), workshopBlocked.load(), outside.load()]);
			this.error = '';
			this.status = 'ready';
		} catch (e) {
			this.error = errorMessage(e);
			this.status = 'failed';
		}
	}

	/** The Workshop's own games, for the Game drop-down and for naming the game of an item: every one, so an item for a blocked person's game still says its game. */
	get games(): WorkshopItem[] {
		return this.#all.filter((item) => item.kind === 'game');
	}
}

export const workshopList = new WorkshopList();
