/**
 * What the app loads to update Workshop items as it starts (start-items.svelte.ts), in one
 * file so a device with nothing from the Workshop loads none of it.
 */
import type { StartItem } from '#lib/features/about/start-items.svelte.ts';
import { updateLatest } from './workshop-updates.svelte.ts';

export { default as List } from './UpdatedItems.svelte';

/** Updates the items on Latest, telling `show` the list as it stands; how many were updated. */
export function updateShowing(show: (items: readonly StartItem[]) => void): Promise<number> {
	let items: readonly StartItem[] = [];
	return updateLatest({
		found: (rows) => show((items = rows.map((row) => ({ ...row, state: 'waiting' })))),
		done: (id, updated) => {
			const state = updated ? 'done' : 'failed';
			show((items = items.map((item) => (item.id === id ? { ...item, state } : item))));
		}
	});
}
