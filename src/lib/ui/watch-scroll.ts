/**
 * Calls `changed` at once, then whenever how far a box is scrolled or how much it holds may have
 * changed: it scrolls, it or something in it changes size, or an item comes or goes. What the
 * cues for more past an edge share (`more-glow.ts`, `fade-more.ts`, `SideScrollbar.svelte`).
 * Returns the cleanup.
 */
export function watchScroll(box: HTMLElement, changed: () => void): () => void {
	const resized = new ResizeObserver(changed);
	const watch = () => {
		resized.disconnect();
		resized.observe(box);
		// What sits beside it may move it without changing its size.
		if (box.parentElement) resized.observe(box.parentElement);
		for (const child of box.children) resized.observe(child);
		changed();
	};
	const items = new MutationObserver(watch);
	items.observe(box, { childList: true });
	box.addEventListener('scroll', changed, { passive: true });
	watch();
	return () => {
		resized.disconnect();
		items.disconnect();
		box.removeEventListener('scroll', changed);
	};
}

/** Whether a box has more past its start and its end, along one axis. */
export function moreOf(box: HTMLElement, axis: 'x' | 'y'): { start: boolean; end: boolean } {
	const [at, room, all] =
		axis === 'x'
			? [box.scrollLeft, box.clientWidth, box.scrollWidth]
			: [box.scrollTop, box.clientHeight, box.scrollHeight];
	// Whole pixels: a zoomed page scrolls to a fraction of one short of its end.
	return { start: at > 1, end: room > 0 && at + room < all - 1 };
}

/** Marks a box `data-scrolled-x` and `-y` while it is scrolled, so what is pinned in it is filled. */
export function markScrolled(box: HTMLElement): () => void {
	return watchScroll(box, () => {
		box.toggleAttribute('data-scrolled-x', moreOf(box, 'x').start);
		box.toggleAttribute('data-scrolled-y', moreOf(box, 'y').start);
	});
}
