/**
 * Says something to a screen reader that shows on screen without words of its own or away from
 * where the reader is: a seat greying as its player dies, the sun starting to move. The root
 * layout's Announcer reads it out; nothing shows. A toast needs none: it is read out itself.
 */
let spoken = $state<{ id: number; text: string }>();
let next = 0;

export function announce(text: string): void {
	if (text) spoken = { id: ++next, text };
}

/** What the Announcer says now; a new `id` each time, so the same words are said again. */
export const announcement = {
	get current() {
		return spoken;
	}
};
