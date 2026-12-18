/**
 * The Workshop's listed items for Search, fetched when Search first shows them and again when
 * asked. Not kept on the device: the counts change all the time.
 */
import type { WorkshopItem } from '#lib/core/workshop/workshop.ts';
import { errorMessage } from '#lib/features/errors/app-error.ts';
import { fetchItems } from './workshop-api.ts';

class WorkshopList {
	items = $state.raw<WorkshopItem[]>([]);
	status = $state<'idle' | 'loading' | 'ready' | 'failed'>('idle');
	/** Why the last load failed; empty otherwise. */
	error = $state('');

	/** Fetches the list unless it is already here or on its way; `again` fetches it anyway. */
	async load(again = false): Promise<void> {
		if (this.status === 'loading' || (this.status === 'ready' && !again)) return;
		this.status = 'loading';
		try {
			this.items = await fetchItems();
			this.error = '';
			this.status = 'ready';
		} catch (e) {
			this.error = errorMessage(e);
			this.status = 'failed';
		}
	}

	/** The Workshop's own games, for the Game drop-down and for naming the game of an item. */
	get games(): WorkshopItem[] {
		return this.items.filter((item) => item.kind === 'game');
	}
}

export const workshopList = new WorkshopList();
