import { createToaster } from '@ark-ui/svelte/toast';
import type { Snippet } from 'svelte';
import { t } from '#lib/i18n/locale.svelte.ts';

/** The app's one toast queue; render `<Toaster />` once in the root layout. */
export const toaster = createToaster({ placement: 'bottom', overlap: false, gap: 8, max: 3 });

export function toast(title: string, description?: string): void {
	toaster.create({ title, description, type: 'info', duration: 3000 });
}

let lastUndo: string | undefined;

/**
 * Says what a tap just did, with Undo; up for longer, so there is time to press it. One at a
 * time: only the latest can be undone here. `badge` draws the name slots in `title` (names
 * always show as badges). Returns how to take it away, for when the page it is about closes.
 */
export function undoToast(title: string, badge: Snippet<[string]>, onUndo: () => void): () => void {
	if (lastUndo) toaster.dismiss(lastUndo);
	const id = toaster.create({
		title,
		type: 'info',
		duration: 8000,
		meta: { badge },
		action: { label: t('common.undo'), onClick: onUndo }
	});
	lastUndo = id;
	return () => toaster.dismiss(id);
}
