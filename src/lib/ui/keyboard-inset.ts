/** The least of the screen a keyboard covers; less is the browser's own bar coming or going. */
const KEYBOARD_SHARE = 0.2;

/**
 * How much of the screen the on-screen keyboard covers, as `--keyboard-inset` on the root
 * element (0 when it is closed). Android Chrome and iOS Safari only shrink the visual
 * viewport when the keyboard opens, so fixed overlays such as dialogs stay behind it;
 * dialogs lift themselves by this much so their fields and Confirm stay in view (Trevor,
 * 2026-10-25). The browser may also scroll the visual viewport down to show the field being
 * typed in, which slid a dialog's header up off the screen (Trevor, 2026-10-30), so how far it
 * scrolled is `--keyboard-top` and dialogs start there. A page zoomed in by two fingers also
 * shrinks and moves the visual viewport, which is no keyboard: its height is counted at the
 * page's own size, and where it has moved to is left out. While the keyboard is open the root
 * element has `data-keyboard`, for what makes way for it (a phone's bottom bar, PaneScreen).
 * Returns the cleanup.
 */
export function trackKeyboardInset(): () => void {
	const viewport = window.visualViewport;
	if (!viewport) return () => {};
	const root = document.documentElement;
	const update = () => {
		const zoomed = viewport.scale > 1.01;
		const scrolled = zoomed ? 0 : viewport.offsetTop;
		const shown = viewport.height * viewport.scale;
		// Zoomed, the browser's rounding is multiplied too, so up to a scale's worth is no keyboard.
		const rounding = zoomed ? viewport.scale : 0;
		const inset = Math.max(0, window.innerHeight - shown - scrolled - rounding);
		root.style.setProperty('--keyboard-inset', `${Math.round(inset)}px`); // px-ok: measured
		const top = Math.max(0, scrolled);
		root.style.setProperty('--keyboard-top', `${Math.round(top)}px`); // px-ok: measured
		root.toggleAttribute(
			'data-keyboard',
			window.innerHeight - shown > window.innerHeight * KEYBOARD_SHARE
		);
	};
	update();
	viewport.addEventListener('resize', update);
	viewport.addEventListener('scroll', update);
	return () => {
		viewport.removeEventListener('resize', update);
		viewport.removeEventListener('scroll', update);
		root.style.removeProperty('--keyboard-inset');
		root.style.removeProperty('--keyboard-top');
		root.removeAttribute('data-keyboard');
	};
}
