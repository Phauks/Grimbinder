import type { Attachment } from 'svelte/attachments';

/** The browser's own text size, which Text size and the device's settings raise. */
const PLAIN_ROOT_PX = 16;

/**
 * Keeps a one-line label whole at a large Text size. A label with a width limit set by a picture
 * (a reminder's words under its token) doesn't grow with the text, so at 150% "Poisoned" read
 * "Poiso…". Its text shrinks until it fits, never below its size at 100%. It sets `--fit` on the
 * node, a share of the font size for its CSS to use. At the plain size nothing is measured or
 * changed. Pass what changes the text's layout, as with fitLines.
 */
export function fitLabel(...layout: unknown[]): Attachment<HTMLElement> {
	void layout;
	return (node) => {
		const fit = () => {
			node.style.removeProperty('--fit');
			const root = parseFloat(getComputedStyle(document.documentElement).fontSize);
			const least = Math.min(1, PLAIN_ROOT_PX / root);
			// Rounding doesn't follow the size quite, so it settles in a step or two more.
			let share = 1;
			for (let step = 0; step < 3 && share > least; step++) {
				if (node.scrollWidth <= node.clientWidth) return;
				share = Math.max(
					least,
					Math.floor((share * node.clientWidth * 99) / node.scrollWidth) / 100
				);
				node.style.setProperty('--fit', String(share));
			}
		};
		fit();
		let live = true;
		void document.fonts?.ready.then(() => {
			if (live) fit();
		});
		return () => {
			live = false;
			node.style.removeProperty('--fit');
		};
	};
}
