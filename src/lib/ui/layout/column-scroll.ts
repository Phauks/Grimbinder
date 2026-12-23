import type { Attachment } from 'svelte/attachments';

/** A box a wheel or a key may be handed to; Columns marks its own, and a card that scrolls itself. */
const SCROLLER = '[data-column-scroll]';
/** Firefox can tell a wheel's turn in lines or pages rather than pixels (WheelEvent.deltaMode). */
const LINE = 40;

/**
 * For columns side by side that each scroll on their own (Columns.svelte), what a page with one
 * scroll bar gives for free (Trevor, 2026-12-23: "centralize how we scroll when there are
 * parallel components, but also allow for scrolling outside of those"):
 *
 * - A wheel over nothing that scrolls (the page's header, its margins, the gap between the
 *   columns, a column that fits) scrolls the column nearest the mouse that has more to show.
 * - The keyboard's Page Up, Page Down, Space, Home, End and arrows, with nothing focused, scroll
 *   the column last clicked in, the main one before that.
 *
 * Anything that scrolls by itself keeps its own wheel, the page too on a window too short for
 * the columns.
 */
export const columnScroll: Attachment<HTMLElement> = (columns) => {
	const dialog = columns.closest('[role="dialog"]');
	const host = dialog ?? columns.closest('main') ?? columns;
	let clicked: Element | undefined;

	/** The page around the columns or the space beside it, not the sidebar or a dialog over it. */
	const about = (target: EventTarget | null): target is Element =>
		target instanceof Element && (host.contains(target) || (!dialog && target.contains(host)));

	const scrollers = () =>
		[...columns.children].flatMap((column) => {
			const box = column.matches(SCROLLER) ? column : column.querySelector(SCROLLER);
			return box && overflows(box) ? [{ column, box }] : [];
		});

	const wheel = (event: WheelEvent) => {
		if (event.defaultPrevented || event.ctrlKey || event.shiftKey || !event.deltaY) return;
		if (!about(event.target) || scrollsItself(event.target)) return;
		const away = ({ column }: { column: Element }) => {
			const { left, right } = column.getBoundingClientRect();
			return Math.max(left - event.clientX, event.clientX - right, 0);
		};
		const [nearest] = scrollers().sort((a, b) => away(a) - away(b));
		if (!nearest) return;
		const { box } = nearest;
		const unit = event.deltaMode === 1 ? LINE : event.deltaMode === 2 ? box.clientHeight : 1;
		box.scrollBy({ top: event.deltaY * unit, behavior: 'instant' });
	};

	const pointer = (event: PointerEvent) => {
		if (!(event.target instanceof Element)) return;
		const target = event.target;
		clicked = [...columns.children].find((column) => column.contains(target));
	};

	const key = (event: KeyboardEvent) => {
		if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
		const focused = document.activeElement;
		if (focused && focused !== document.body && focused !== dialog) return;
		// A dialog over the page has the keyboard, whatever is focused.
		if (!dialog && document.querySelector('[role="dialog"][data-state="open"]')) return;
		if (scrollsItself(columns)) return;
		const open = scrollers();
		const box = (
			open.find(({ column }) => column === clicked) ??
			open.find(({ column }) => column.hasAttribute('data-main')) ??
			open[0]
		)?.box;
		const by = box && distance(event, box);
		if (!by) return;
		event.preventDefault();
		box.scrollBy({ top: by, behavior: 'instant' });
	};

	window.addEventListener('wheel', wheel, { passive: true });
	window.addEventListener('pointerdown', pointer, { passive: true });
	window.addEventListener('keydown', key);
	return () => {
		window.removeEventListener('wheel', wheel);
		window.removeEventListener('pointerdown', pointer);
		window.removeEventListener('keydown', key);
	};
};

function overflows(box: Element): boolean {
	return box.scrollHeight > box.clientHeight + 1;
}

/** Whether the browser scrolls something for a wheel here: a box under it, or the page. */
function scrollsItself(target: Element): boolean {
	const page = document.scrollingElement;
	for (let el: Element | null = target; el && el !== document.body; el = el.parentElement) {
		if (el === page) break;
		if (overflows(el) && /auto|scroll/.test(getComputedStyle(el).overflowY)) return true;
	}
	return !!page && overflows(page);
}

/** How far a key scrolls a box, as the browser does for the page: 0 for any other key. */
function distance(event: KeyboardEvent, box: Element): number {
	const page = box.clientHeight * 0.875;
	switch (event.key) {
		case 'PageDown':
			return page;
		case 'PageUp':
			return -page;
		case ' ':
			return event.shiftKey ? -page : page;
		case 'ArrowDown':
			return LINE;
		case 'ArrowUp':
			return -LINE;
		case 'End':
			return box.scrollHeight;
		case 'Home':
			return -box.scrollHeight;
		default:
			return 0;
	}
}

/** Puts the column an element is in, or the page, back at its top (a step or tab opened). */
export function scrollToTop(within?: Element | null): void {
	const box = within?.closest(SCROLLER);
	(box ?? window).scrollTo({ top: 0, behavior: 'instant' });
}
