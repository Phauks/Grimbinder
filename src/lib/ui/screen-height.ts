/**
 * The height the app really has on the screen. `100dvh` should say it, but on Trevor's Pixel the
 * installed app's boards came out 65px taller than the window during a call, so their last rows
 * sat behind the bar along the bottom (2026-12-23). The bar itself, held to the window's foot,
 * was in its place, so a box pinned to the window's top and foot is measured instead, and
 * `--screen-height` on the root element is the smaller of the two (tokens/base.css has the
 * `100dvh` it starts from). An on-screen keyboard lies over the window and changes neither.
 */
const NAME = '--screen-height';

let pinned: HTMLElement | undefined;

/** Keeps `--screen-height` up to date. Returns the cleanup. */
export function trackScreenHeight(): () => void {
	const root = document.documentElement;
	const box = document.createElement('div');
	box.setAttribute('aria-hidden', 'true');
	Object.assign(box.style, {
		position: 'fixed',
		insetBlock: '0',
		insetInlineStart: '0',
		inlineSize: '0',
		visibility: 'hidden',
		pointerEvents: 'none'
	});
	document.body.append(box);
	pinned = box;
	const measure = () => {
		const height = box.getBoundingClientRect().height;
		if (height > 0) root.style.setProperty(NAME, `min(100dvh, ${height}px)`); // px-ok: measured
	};
	measure();
	const observer = new ResizeObserver(measure);
	observer.observe(box);
	return () => {
		observer.disconnect();
		box.remove();
		pinned = undefined;
		root.style.removeProperty(NAME);
	};
}

/** The same height as a number of pixels, for what is measured rather than styled. */
export function screenHeight(): number {
	const height = pinned?.getBoundingClientRect().height;
	return height ? Math.min(window.innerHeight, height) : window.innerHeight;
}
