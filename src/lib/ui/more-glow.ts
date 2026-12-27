import type { Attachment } from 'svelte/attachments';
import { moreOf, watchScroll } from './watch-scroll.ts';

/**
 * A glowing line along the top or bottom edge of a box that scrolls up and down, while there is
 * more past that edge (Trevor, 2026-12-23: "visual cues when something is above or below and you
 * can't see it", "just do like a glowing line"). Phones and Macs hide a scroll bar until it is
 * used, so nothing else says so.
 *
 * The two lines are drawn beside the box, over its edges, so a heading pinned in it doesn't
 * cover them, a tap goes through them, and nothing moves as they come and go (`.more-glow` in
 * base.css). Every box that scrolls up and down has this; `scripts/check-more-glow.ts` lists
 * the ones that don't yet.
 *
 * A line glows only for something that can be seen past its edge (Trevor, 2026-12-27: "it shows
 * under every line, even single lines"), see `seenPast`.
 */
export const moreGlow: Attachment<HTMLElement> = (box) => {
	const parent = box.parentElement;
	if (!parent) return;
	const edges = (['top', 'bottom'] as const).map((edge) => {
		// An element of its own kind, so no style for a div or a span reaches it.
		const line = document.createElement('more-glow');
		line.className = 'more-glow';
		line.dataset.edge = edge;
		line.ariaHidden = 'true';
		return line;
	});
	// At the end, so the box and what follows it stay neighbours for the styles that say so.
	parent.append(...edges);
	if (scrollsAway(parent)) parent.style.position = 'relative';

	const stop = watchScroll(box, () => {
		const scrolls = /auto|scroll/.test(getComputedStyle(box).overflowY);
		const { start, end } = moreOf(box, 'y');
		for (const line of edges) {
			const top = line.dataset.edge === 'top';
			line.toggleAttribute(
				'data-on',
				scrolls && (top ? start && seenPast(box, 'top') : end && seenPast(box, 'bottom'))
			);
			line.style.width = `${box.offsetWidth}px`; // px-ok: measured
			line.style.maxHeight = `${box.offsetHeight / 3}px`; // px-ok: measured
			move(line, 'left', box.offsetLeft - line.offsetLeft);
			const to = top ? box.offsetTop : box.offsetTop + box.offsetHeight - line.offsetHeight;
			move(line, 'top', to - line.offsetTop);
		}
	});
	return () => {
		stop();
		for (const line of edges) line.remove();
	};
};

/** How far a tap area can reach past what it belongs to: the 44px touch minimum (--tap-target). */
const TAP_REACH = 44;

/**
 * Whether what is past an edge can be seen. A box also scrolls to things that can't be: the tap
 * area of a name badge, which is taller than its line (CharacterBadge's `::before`), and the
 * box's own empty padding. So a few pixels past the edge only count if words or a part of the
 * box are there. A range over the box's contents takes those in, and no pseudo-element.
 */
function seenPast(box: HTMLElement, edge: 'top' | 'bottom'): boolean {
	const top = edge === 'top';
	const past = top ? box.scrollTop : box.scrollHeight - box.clientHeight - box.scrollTop;
	if (past > TAP_REACH) return true;
	const range = document.createRange();
	range.selectNodeContents(box);
	const seen = range.getBoundingClientRect();
	const at = box.getBoundingClientRect();
	return top ? seen.top < at.top - 1 : seen.bottom > at.bottom + 1;
}

/** Moves a line by what it is off by, whatever box its place is measured from. */
function move(line: HTMLElement, side: 'left' | 'top', by: number) {
	if (by !== 0) line.style[side] = `${(parseFloat(line.style[side]) || 0) + by}px`; // px-ok: measured
}

/**
 * Whether something between the lines and the box they are placed in scrolls: they would stay
 * behind as it did, so `parent` has to be the box they are placed in.
 */
function scrollsAway(parent: HTMLElement): boolean {
	const placed = (el: HTMLElement) => getComputedStyle(el).position !== 'static';
	for (let el: HTMLElement | null = parent; el && !placed(el); el = el.parentElement) {
		if (el !== document.body && /auto|scroll/.test(getComputedStyle(el).overflowY)) return true;
	}
	return false;
}
