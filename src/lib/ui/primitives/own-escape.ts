/**
 * Escape in a field marked `data-own-escape` (a name edited in place) undoes that field's edit
 * and leaves its dialog or sheet open. Zag hears Escape on the document before the field does,
 * so the field's own stopPropagation comes too late: the overlay asks here first.
 *
 * Returns true, having kept the overlay open, when the field takes the Escape.
 */
export function fieldTakesEscape(event: {
	preventDefault(): void;
	target?: EventTarget | null;
}): boolean {
	if (!(event.target instanceof Element) || !event.target.closest('[data-own-escape]'))
		return false;
	event.preventDefault();
	return true;
}
