import type { Attachment } from 'svelte/attachments';

/** Words its maker let shrink get no smaller than this share of their size. */
const LEAST = 0.2;

/**
 * Shrinks words until they fit their box both ways, for those whose maker asked for it: sets
 * `--fit`, a share of their size. Pass the words and anything else that changes them, so they
 * are measured again; a box that changes size measures itself.
 */
export function fitBox(on: boolean, ...layout: unknown[]): Attachment<HTMLElement> | undefined {
	void layout;
	if (!on) return undefined;
	return (node) => {
		const fits = (share: number) => {
			node.style.setProperty('--fit', String(share));
			return node.scrollWidth <= node.clientWidth && node.scrollHeight <= node.clientHeight;
		};
		const fit = () => {
			if (!node.clientWidth || fits(1)) return;
			let [small, large] = [LEAST, 1];
			for (let step = 0; step < 6; step++) {
				const middle = (small + large) / 2;
				if (fits(middle)) small = middle;
				else large = middle;
			}
			fits(small);
		};
		const observer = new ResizeObserver(fit);
		observer.observe(node);
		return () => observer.disconnect();
	};
}
