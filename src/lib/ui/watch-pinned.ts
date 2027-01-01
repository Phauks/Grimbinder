/*
 * A pinned header is only filled while it is stuck, with rows passing under it. At rest it
 * shows whatever box it sits in, so a section in a card, panel or banner never shows the
 * page's backdrop as a band behind its title (Trevor, 2026-11-06). One listener for every
 * pinned header; it is stuck (`data-stuck`) when it has moved down from the top of its own
 * section, or, for a band that isn't in a section, when what follows it has passed under it.
 */
type Stuck = (head: HTMLElement) => boolean;
const pinnedHeads = new Map<HTMLElement, Stuck>();
let frame = 0;

function movedDown(head: HTMLElement): boolean {
	const section = head.parentElement;
	if (!section) return false;
	// Where it sits unstuck: under its section's top line and padding, plus its own margin.
	const box = getComputedStyle(section);
	const rest =
		section.clientTop +
		(parseFloat(box.paddingTop) || 0) +
		(parseFloat(getComputedStyle(head).marginTop) || 0);
	const top = head.getBoundingClientRect().top;
	return top - section.getBoundingClientRect().top - rest > 0.5;
}

function passedUnder(head: HTMLElement): boolean {
	const next = head.nextElementSibling;
	// More than the hairline a heading pinned right below laps over it.
	return !!next && head.getBoundingClientRect().bottom - next.getBoundingClientRect().top > 1.5;
}

function markStuck(head: HTMLElement, isStuck: Stuck): void {
	const stuck = isStuck(head);
	head.toggleAttribute('data-stuck', stuck);
	// Stuck a scroll box's top padding below its edge, rows passed by in that strip above it
	// (Trevor, 2026-11-18: "i can see behind the collapsible menus"). The fill reaches up over
	// the strip; no further, so it never covers a bar or a parent's header pinned above it.
	const scroller = stuck ? scrollBoxOf(head) : undefined;
	const gap = scroller
		? head.getBoundingClientRect().top - scroller.getBoundingClientRect().top - scroller.clientTop
		: 0;
	const padding = scroller ? parseFloat(getComputedStyle(scroller).paddingTop) || 0 : 0;
	if (gap > 0.5 && gap <= padding + 0.5) head.style.setProperty('--pin-reach', `${gap}px`);
	else head.style.removeProperty('--pin-reach');
}

/** The nearest box above `element` that scrolls up and down itself; none for the page. */
function scrollBoxOf(element: HTMLElement): HTMLElement | undefined {
	for (let node = element.parentElement; node; node = node.parentElement) {
		// By the element's own document: a game's pane can be in another window (PaneWindow).
		if (node === node.ownerDocument.body || node === node.ownerDocument.documentElement)
			return undefined;
		const { overflowY } = getComputedStyle(node);
		if (overflowY === 'auto' || overflowY === 'scroll') return node;
	}
	return undefined;
}

function markAll(): void {
	frame = 0;
	for (const [head, isStuck] of pinnedHeads) markStuck(head, isStuck);
}

function schedule(): void {
	if (!frame) frame = requestAnimationFrame(markAll);
}

function watch(head: HTMLElement, isStuck: Stuck): () => void {
	// Its own document's: a game's pane can be in another window (PaneWindow). Added again for
	// each header there, which a browser takes as one.
	const page = head.ownerDocument;
	// Capture: a dialog's or sheet's own scroll box scrolls without the page.
	page.addEventListener('scroll', schedule, { capture: true, passive: true });
	page.defaultView?.addEventListener('resize', schedule, { passive: true });
	pinnedHeads.set(head, isStuck);
	markStuck(head, isStuck);
	// Opening, closing or rows changing above it moves it without a scroll.
	const resized = new ResizeObserver(schedule);
	if (head.parentElement) resized.observe(head.parentElement);
	return () => {
		resized.disconnect();
		pinnedHeads.delete(head);
		head.removeAttribute('data-stuck');
		head.style.removeProperty('--pin-reach');
		if (![...pinnedHeads.keys()].some((other) => other.ownerDocument === page)) {
			page.removeEventListener('scroll', schedule, { capture: true });
			page.defaultView?.removeEventListener('resize', schedule);
		}
	};
}

/** Marks a section's pinned header `data-stuck` while it is held below its section's top. */
export const watchPinned = (head: HTMLElement): (() => void) => watch(head, movedDown);

/** Marks a band pinned over a list `data-stuck` while the list is passing under it. */
export const watchPinnedBand = (band: HTMLElement): (() => void) => watch(band, passedUnder);
