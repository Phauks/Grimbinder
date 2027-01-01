/**
 * Whether a dialog or sheet is open over the page. What moves behind one holds still, since it
 * is dimmed and blurred out of sight: a moving background, and the faces of a call, where the
 * browser blurred the whole board again for every new picture (a 15-person call went from about
 * 46% of a processor core to 123%, and to 31% with the faces held; measured 2026-12-24). The
 * grim cover counts too, as it draws its own copy. One watcher serves everything.
 */
const OPEN =
	"[data-scope='dialog'][data-part='backdrop'][data-state='open'], [data-scope='drawer'][data-part='backdrop'][data-state='open'], dialog[data-grim-cover][open]";

let open = $state(false);
let users = 0;
let observer: MutationObserver | undefined;

/** Whether one is open right now, for a look every so often that needs no watcher. */
export const overlayNow = (): boolean => !!document.querySelector(OPEN);

const check = () => (open = overlayNow());

/** Starts watching while the calling component lives (call it in an effect). */
export function watchOverlays(): () => void {
	if (users++ === 0) {
		observer = new MutationObserver(check);
		observer.observe(document.body, {
			childList: true,
			subtree: true,
			attributes: true,
			attributeFilter: ['data-state', 'open']
		});
		check();
	}
	return () => {
		if (--users === 0) {
			observer?.disconnect();
			observer = undefined;
		}
	};
}

export const overlayOpen = (): boolean => open;

/** What an open dialog or sheet shows, whatever is inside it. */
const INSIDE =
	"[data-scope='dialog'][data-part='content'], [data-scope='drawer'][data-part='content'], dialog[open]";

/** Whether `element` is behind an open dialog or sheet: not in one, nor in a window of its own. */
export const isBehindOverlay = (element: Element): boolean =>
	open && element.ownerDocument === document && !element.closest(INSIDE);
