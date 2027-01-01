/**
 * The colour of the phone's status bar, and an installed app's title bar: the theme's surface, or
 * that of what fills the top of the screen while it does (a game's sidebar on a phone).
 */
let surface = '';
let top: string | undefined;

function write(root: Document): void {
	root.querySelector('meta[name="theme-color"]')?.setAttribute('content', top ?? surface);
}

export function setBarSurface(colour: string, root: Document): void {
	surface = colour;
	write(root);
}

/** An attachment: while the element is there, the bar has its background colour. */
export function colourBar(element: Element): () => void {
	const mine = (top = getComputedStyle(element).backgroundColor);
	write(element.ownerDocument);
	return () => {
		if (top === mine) top = undefined;
		write(element.ownerDocument);
	};
}
