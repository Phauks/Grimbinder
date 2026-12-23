import type { Page } from '@playwright/test';

/**
 * Plays the on-screen keyboard, which no emulated phone has: the browser keeps the page its size
 * and only shrinks what is shown of it (`visualViewport`), perhaps scrolled down to the field
 * being typed in. `share` is how much of the screen the keyboard covers, 0 to close it;
 * `scrolled` is how much of that the browser scrolled up. Returns what is shown, in the page's
 * own coordinates.
 */
export async function setKeyboard(
	page: Page,
	share: number,
	scrolled = 0
): Promise<{ top: number; bottom: number }> {
	return page.evaluate(
		([share, scrolled]) => {
			const viewport = window.visualViewport!;
			const covered = Math.round(window.innerHeight * share);
			const top = Math.round(covered * scrolled);
			const height = window.innerHeight - covered;
			Object.defineProperty(viewport, 'height', { configurable: true, value: height });
			Object.defineProperty(viewport, 'offsetTop', { configurable: true, value: top });
			viewport.dispatchEvent(new Event('resize'));
			return { top, bottom: top + height };
		},
		[share, scrolled]
	);
}
