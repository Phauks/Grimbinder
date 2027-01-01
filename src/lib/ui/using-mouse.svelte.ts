/**
 * Whether the person is using a mouse or trackpad right now, rather than a finger or pen
 * (Trevor, 2026-12-23: "detection of screen is touch or not"). A laptop with a touchscreen, or
 * a tablet with a trackpad, has both, so what the device has only says where to start: from
 * then on it is whatever last touched or moved over the page. Something only a mouse needs (a
 * scroll bar for a row that a finger swipes, `ui/primitives/SideScrollbar.svelte`) reads
 * `usingMouse()`; it must not move anything as it comes and goes.
 */
let mouse = $state(startsWithMouse());

/** The device's main pointer hovers and is exact: a computer, with or without a touchscreen. */
export function startsWithMouse(): boolean {
	return (
		typeof matchMedia === 'function' && matchMedia('(hover: hover) and (pointer: fine)').matches
	);
}

export function usingMouse(): boolean {
	return mouse;
}

/** Follows what is in use, for the whole app (the root layout). Returns the cleanup. */
export function trackPointer(): () => void {
	const follow = (event: PointerEvent) => {
		const now = event.pointerType === 'mouse';
		if (now !== mouse) mouse = now;
	};
	const options = { capture: true, passive: true };
	window.addEventListener('pointerdown', follow, options);
	window.addEventListener('pointermove', follow, options);
	return () => {
		window.removeEventListener('pointerdown', follow, options);
		window.removeEventListener('pointermove', follow, options);
	};
}
