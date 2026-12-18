/**
 * When a pulled-up reminder tray (ReminderTray) closes by
 * itself: a press outside it, or Escape.
 */

/** A press outside `el` that closes it. */
export function pressedOutside(event: PointerEvent, el: Element | undefined): boolean {
	const target = event.target as Element | null;
	// What opens it (`data-bin-opener`) toggles it itself.
	if (!target || el?.contains(target) || target.closest?.('[data-bin-opener]')) return false;
	// A dialog opened from it (choosing a seat) isn't outside it, nor is its backdrop while it
	// fades away.
	return !target.closest?.('[role="dialog"], [role="alertdialog"], [data-part="backdrop"]');
}

/**
 * Escape closes it, unless a dialog or a menu (a held token's ⋯) is over it: then Escape
 * closes only that. A menu opened by a tap keeps focus on the token that was tapped, so the
 * key need not be pressed in the menu.
 */
export function escapeCloses(event: KeyboardEvent): boolean {
	const inMenu = (event.target as Element | null)?.closest?.('[data-scope="menu"]');
	return (
		event.key === 'Escape' &&
		!inMenu &&
		!document.querySelector(
			'[role="dialog"], [role="alertdialog"], [data-scope="menu"][data-part="content"][data-state="open"]'
		)
	);
}
