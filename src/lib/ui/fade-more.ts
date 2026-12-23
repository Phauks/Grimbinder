import type { Attachment } from 'svelte/attachments';
import { moreOf, watchScroll } from './watch-scroll.ts';

/**
 * Fades the ends of a row that scrolls sideways where it has more past them: the reminder
 * tray's (Trevor, 2026-10-19). Marks the row `data-more-start` and `data-more-end` as it
 * scrolls and as what it holds changes; the fade is a mask in base.css, so nothing is drawn
 * over the row and nothing moves. A box that scrolls up and down glows instead (more-glow.ts).
 */
export const fadeMore: Attachment<HTMLElement> = (row) => {
	const set = (name: string, on: boolean) =>
		on ? row.setAttribute(name, 'true') : row.removeAttribute(name);
	row.dataset.fades = '';
	return watchScroll(row, () => {
		const { start, end } = moreOf(row, 'x');
		set('data-more-start', start);
		set('data-more-end', end);
	});
};
