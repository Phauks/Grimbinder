import type { Locator } from '@playwright/test';

/** The box's two lines: which glow, each on its edge, as wide as the box and over what is in it. */
export const glowOf = (box: Locator) =>
	box.evaluate((el) => {
		const at = el.getBoundingClientRect();
		const near = (a: number, b: number) => Math.abs(a - b) < 1.5;
		// Two boxes side by side share a parent, so a line is the box's by where it is.
		const glows = (edge: 'top' | 'bottom') => {
			const line = [...el.parentElement!.children].find((other) => {
				if (!other.matches(`more-glow[data-edge="${edge}"]`)) return false;
				const its = other.getBoundingClientRect();
				return near(its.left, at.left) && near(its.width, at.width) && near(its[edge], at[edge]);
			});
			if (!line) return 'no line on this edge';
			if (getComputedStyle(line).opacity !== '1') return false;
			// Taps go through a line, so it takes them only while this asks what is on top.
			(line as HTMLElement).style.pointerEvents = 'auto';
			const top = document.elementFromPoint(
				at.x + at.width / 2,
				at[edge] + (edge === 'top' ? 1 : -1)
			);
			(line as HTMLElement).style.pointerEvents = '';
			return top === line || 'line covered';
		};
		return { above: glows('top'), below: glows('bottom') };
	});
