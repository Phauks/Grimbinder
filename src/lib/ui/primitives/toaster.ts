import { createToaster } from '@ark-ui/svelte/toast';
import type { Snippet } from 'svelte';
import { t } from '#lib/i18n/locale.svelte.ts';
import { preferences } from '#lib/ui/preferences.svelte.ts';

/** The app's one toast queue; render `<Toaster />` once in the root layout. */
const MAX = 3;
export const toaster = createToaster({ placement: 'bottom', overlap: false, gap: 8, max: MAX });

/** The messages kept up until closed, oldest first. */
let kept: string[] = [];

/**
 * How long a message stays: `ms`, or until closed with Keep messages on (Settings > Text). The
 * oldest kept one then makes room, because one past the queue's limit would wait unseen.
 */
function lasting(ms: number): number {
	if (!preferences.current.keepMessages) return ms;
	kept = kept.filter((id) => toaster.isVisible(id));
	while (kept.length >= MAX) toaster.remove(kept.shift());
	return Infinity;
}

function show(message: Parameters<typeof toaster.create>[0] & { duration: number }): string {
	const duration = lasting(message.duration);
	const id = toaster.create({ ...message, duration });
	if (duration === Infinity) kept.push(id);
	return id;
}

/** Says something for a moment: `duration` ms, longer for more than a few words. */
export function toast(title: string, description?: string, duration = 3000): void {
	show({ title, description, type: 'info', duration });
}

/** Offers the person something for a moment, on a button: up for longer, so there is time to press it. */
export function offerToast(title: string, label: string, onAccept: () => void): void {
	show({ title, type: 'info', duration: 8000, action: { label, onClick: onAccept } });
}

let lastUndo: string | undefined;

/**
 * Says what a tap just did, with Undo; up for longer, so there is time to press it. One at a
 * time: only the latest can be undone here. `badge` draws the name slots in `title` (names
 * always show as badges). Returns how to take it away, for when the page it is about closes.
 * `onGone` runs once it is off the screen, pressed or not.
 */
export function undoToast(
	title: string,
	badge: Snippet<[string]> | undefined,
	onUndo: () => void,
	onGone?: () => void
): () => void {
	if (lastUndo) toaster.dismiss(lastUndo);
	const id = show({
		title,
		type: 'info',
		duration: 8000,
		meta: { badge },
		action: { label: t('common.undo'), onClick: onUndo },
		onStatusChange: ({ status }) => status === 'unmounted' && onGone?.()
	});
	lastUndo = id;
	return () => toaster.dismiss(id);
}
