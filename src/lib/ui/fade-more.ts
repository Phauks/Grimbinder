import type { Attachment } from 'svelte/attachments';

/**
 * Fades the edge of a scrolling box that has more past it, where its scroll bar is hidden: the
 * reminder tray's row (Trevor, 2026-10-19) and the pane's rail of views on a short laptop. Marks
 * the box `data-more-start` and `data-more-end` as it scrolls and as what it holds changes; the
 * fade is a mask in base.css, so nothing is drawn over the box and nothing moves.
 */
export function fadeMore(axis: 'x' | 'y'): Attachment<HTMLElement> {
	return (box) => {
		const mark = () => {
			const [at, room, all] =
				axis === 'x'
					? [box.scrollLeft, box.clientWidth, box.scrollWidth]
					: [box.scrollTop, box.clientHeight, box.scrollHeight];
			// Whole pixels: a zoomed page scrolls to a fraction of one short of its end.
			set('data-more-start', at > 1);
			set('data-more-end', at + room < all - 1);
		};
		const set = (name: string, on: boolean) =>
			on ? box.setAttribute(name, 'true') : box.removeAttribute(name);
		const resized = new ResizeObserver(mark);
		const watch = () => {
			resized.disconnect();
			resized.observe(box);
			for (const child of box.children) resized.observe(child);
			mark();
		};
		const changed = new MutationObserver(watch);
		changed.observe(box, { childList: true });
		box.dataset.fades = axis;
		box.addEventListener('scroll', mark, { passive: true });
		watch();
		return () => {
			resized.disconnect();
			changed.disconnect();
			box.removeEventListener('scroll', mark);
		};
	};
}
