import { preferences } from '#lib/ui/preferences.svelte.ts';
import { DEFAULT_BOOK_LOOK } from './look-ids.ts';
import { lookOf } from './theme.ts';

/** The look this device's game screens have: the book and the leather round them, as one. */
class Book {
	id = $derived(preferences.current.bookLook ?? DEFAULT_BOOK_LOOK);
	look = $derived(lookOf(this.id));
}
export const book = new Book();
