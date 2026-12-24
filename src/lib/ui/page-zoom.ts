const VIEWPORT = 'width=device-width, initial-scale=1, viewport-fit=cover';
let gesturesBlocked = false;

/**
 * Whether two fingers zoom the page on screen. Every page allows it except a game's own screens
 * (`chrome: 'game'`), where two thumbs on the board zoomed the app by accident (Trevor,
 * 2026-10-19), unless Settings > Text, Pinch to zoom in games is on. Android honours the
 * viewport's user-scalable=no; iOS ignores it, so base.css limits touches to panning
 * (`html:not([data-zoom='on'])`) and Safari's own gesture events are cancelled here. Going from
 * a zoomed page to a game, `maximum-scale` puts the page back to its own size.
 */
export function applyZoom(allow: boolean, root = document.documentElement): void {
	root.dataset.zoom = allow ? 'on' : 'off';
	const doc = root.ownerDocument;
	doc
		.querySelector('meta[name="viewport"]')
		?.setAttribute('content', allow ? VIEWPORT : `${VIEWPORT}, maximum-scale=1, user-scalable=no`);
	if (gesturesBlocked) return;
	gesturesBlocked = true;
	for (const type of ['gesturestart', 'gesturechange']) {
		doc.addEventListener(
			type,
			(event) => {
				if (root.dataset.zoom !== 'on') event.preventDefault();
			},
			{ passive: false }
		);
	}
}
