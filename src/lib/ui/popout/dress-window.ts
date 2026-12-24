/**
 * Makes a window this page opened look like the app: the page's own styles, theme and text size,
 * and any that come or change while it is open.
 */

const STYLES = 'link[rel="stylesheet"], style';

/** Dresses `target` as this page; returns what stops following it. */
export function dressWindow(target: Window): () => void {
	const doc = target.document;
	const page = document.documentElement;

	const root = () => {
		for (const { name, value } of page.attributes) doc.documentElement.setAttribute(name, value);
		for (const { name } of [...doc.documentElement.attributes])
			if (!page.hasAttribute(name)) doc.documentElement.removeAttribute(name);
	};
	const copied = new WeakSet<Element>();
	const styles = () => {
		for (const style of document.querySelectorAll(STYLES)) {
			if (copied.has(style)) continue;
			copied.add(style);
			const copy = doc.importNode(style, true);
			// The whole address: the new window has none of its own to read a short one from.
			if (style instanceof HTMLLinkElement) copy.setAttribute('href', style.href);
			doc.head.append(copy);
		}
	};
	root();
	styles();
	// The page keeps room for its scrollbar; what is drawn in a small window fills it.
	const whole = doc.createElement('style');
	whole.textContent = 'html { scrollbar-gutter: auto !important; overflow: hidden !important; }';
	doc.head.append(whole);
	const roots = new MutationObserver(root);
	roots.observe(page, { attributes: true });
	const heads = new MutationObserver(styles);
	heads.observe(document.head, { childList: true });
	return () => {
		roots.disconnect();
		heads.disconnect();
	};
}
