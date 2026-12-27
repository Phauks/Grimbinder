/**
 * What the app loads to update Workshop items as it starts (start-items.svelte.ts), in one
 * file so a device with nothing from the Workshop loads none of it.
 */
import { launchUpdate } from '#lib/features/about/launch-update.svelte.ts';
import { startItems, type StartItem } from '#lib/features/about/start-items.svelte.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { toast } from '#lib/ui/primitives/toaster.ts';
import { updateLatest } from './workshop-updates.svelte.ts';

export { default as List } from './UpdatedItems.svelte';

/**
 * Updates the items on Latest, telling `show` the list as it stands. A popup tells of them
 * only where no update screen does (Trevor, 2026-12-27).
 */
export async function updateShowing(show: (items: readonly StartItem[]) => void): Promise<void> {
	let items: readonly StartItem[] = [];
	const updated = await updateLatest({
		found: (rows) => show((items = rows.map((row) => ({ ...row, state: 'waiting' })))),
		done: (id, updated) => {
			const state = updated ? 'done' : 'failed';
			show((items = items.map((item) => (item.id === id ? { ...item, state } : item))));
		}
	});
	if (!updated || startItems.seen || launchUpdate.showing) return;
	toast(
		updated === 1
			? t('workshop.updates.autoOne')
			: t('workshop.updates.autoMany', { count: updated })
	);
}
