import type { Attachment } from 'svelte/attachments';

/** How a page's bar can be laid out, the roomiest first. */
type Layout = readonly ('names' | 'spelled' | 'short' | 'stacked')[];
const LAYOUTS: readonly Layout[] = [
	['names', 'spelled'],
	['names'],
	[],
	['short'],
	['names', 'short', 'stacked']
];
/** Always fits: what doesn't fit beside the title goes under it, and a long title wraps. */
const LAST: Layout = ['short', 'stacked'];
const FLAGS = ['names', 'spelled', 'short', 'stacked'] as const;
/** Phones show icons alone, the same on every page. */
const PHONE = '(max-width: 40rem)';

/**
 * Picks the roomiest layout that fits a page's bar (PageBar.svelte) and says it on the node:
 * `data-names` (each button's name beside its icon), `data-spelled` (the page's other actions as
 * buttons, not in ⋯), `data-short` (no menu section before the title) and `data-stacked` (the way back, the facts and the page's drop-downs under
 * the title). While it measures, `data-measuring` has the node's CSS hold everything at the
 * narrowest it may be, on one line. Measured again when the bar or a part of it changes size,
 * when its parts change, and once the fonts have loaded.
 */
export function fitBar(): Attachment<HTMLElement> {
	return (node) => {
		const phone = globalThis.matchMedia?.(PHONE);
		const lay = (layout: Layout) => {
			for (const flag of FLAGS) node.toggleAttribute(`data-${flag}`, layout.includes(flag));
		};
		/** How far the parts reach past the end of the bar's own room. */
		const overflow = () => {
			const end =
				node.getBoundingClientRect().right - parseFloat(getComputedStyle(node).paddingRight);
			return Math.max(...[...node.children].map((el) => el.getBoundingClientRect().right)) - end;
		};
		const fit = () => {
			node.toggleAttribute('data-measuring', true);
			const layouts = phone?.matches ? LAYOUTS.filter((l) => !l.includes('names')) : LAYOUTS;
			const found = layouts.find((layout) => {
				lay(layout);
				return overflow() <= 0.5;
			});
			lay(found ?? LAST);
			node.toggleAttribute('data-measuring', false);
		};
		let frame = 0;
		const later = () => {
			cancelAnimationFrame(frame);
			frame = requestAnimationFrame(fit);
		};
		const resize = new ResizeObserver(later);
		const watch = () => {
			resize.disconnect();
			for (const part of [node, ...node.children]) resize.observe(part);
		};
		fit();
		watch();
		const changes = new MutationObserver(() => {
			watch();
			later();
		});
		changes.observe(node, { childList: true, subtree: true, characterData: true });
		let live = true;
		void document.fonts?.ready.then(() => {
			if (live) fit();
		});
		return () => {
			live = false;
			cancelAnimationFrame(frame);
			resize.disconnect();
			changes.disconnect();
		};
	};
}
