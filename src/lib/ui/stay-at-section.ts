/** What a reader does to move the page themselves. */
const MOVES = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const;

/**
 * Keeps a page at the section its address names (`/terms#words-we-stop`) while the text above it
 * changes height, until the reader moves the page. The app's font loads after the jump to the
 * section and wraps the lines differently, which carried the heading past the top of the screen.
 * Does nothing when the page isn't at that section, as after a refresh further down. Returns the
 * cleanup.
 */
export function stayAtSection(hash: string): () => void {
	const section = document.getElementById(decodeURIComponent(hash.slice(1)));
	const content = section?.parentElement;
	if (!section || !content) return () => {};
	const room = parseFloat(getComputedStyle(section).scrollMarginTop) || 0;
	const away = () => Math.abs(section.getBoundingClientRect().top - room) > 1;
	if (away()) return () => {};

	const resized = new ResizeObserver(() => {
		if (away()) section.scrollIntoView();
	});
	const stop = () => {
		resized.disconnect();
		for (const move of MOVES) removeEventListener(move, stop);
	};
	resized.observe(content);
	for (const move of MOVES) addEventListener(move, stop, { passive: true });
	return stop;
}
