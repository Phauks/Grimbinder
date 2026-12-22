/**
 * A button that acts only while a finger, mouse button or Space is held on it (HoldToSee, the
 * call's Talk). Letting go, losing the pointer or focus, or the page going hidden lets go.
 * Pointer Events, touch first. Used as `{@attach holding((on) => ...)}`.
 */
export function holding(onhold: (on: boolean) => void) {
	return (button: HTMLButtonElement): (() => void) => {
		let held = false;
		const hold = (on: boolean) => {
			if (held === on) return;
			held = on;
			onhold(on);
		};
		const off = () => hold(false);
		const down = (event: PointerEvent) => {
			if (event.button) return;
			button.setPointerCapture?.(event.pointerId);
			hold(true);
		};
		const keydown = (event: KeyboardEvent) => {
			if (event.key !== ' ' || event.repeat) return;
			event.preventDefault();
			hold(true);
		};
		const keyup = (event: KeyboardEvent) => {
			if (event.key === ' ') off();
		};
		const hidden = () => {
			if (document.visibilityState !== 'visible') off();
		};
		// A long press opens no menu, and drags nothing.
		const menu = (event: Event) => event.preventDefault();
		const touchAction = button.style.touchAction;
		button.style.touchAction = 'none';
		button.addEventListener('pointerdown', down);
		button.addEventListener('pointerup', off);
		button.addEventListener('pointercancel', off);
		button.addEventListener('lostpointercapture', off);
		button.addEventListener('keydown', keydown);
		button.addEventListener('keyup', keyup);
		button.addEventListener('blur', off);
		button.addEventListener('contextmenu', menu);
		document.addEventListener('visibilitychange', hidden);
		return () => {
			button.style.touchAction = touchAction;
			button.removeEventListener('pointerdown', down);
			button.removeEventListener('pointerup', off);
			button.removeEventListener('pointercancel', off);
			button.removeEventListener('lostpointercapture', off);
			button.removeEventListener('keydown', keydown);
			button.removeEventListener('keyup', keyup);
			button.removeEventListener('blur', off);
			button.removeEventListener('contextmenu', menu);
			document.removeEventListener('visibilitychange', hidden);
			off();
		};
	};
}
