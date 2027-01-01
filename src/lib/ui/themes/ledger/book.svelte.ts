import {
	BOOK_PARTS,
	DEFAULT_BOOK_LOOK,
	type BookColor,
	type BookLook,
	type OwnBookColors
} from '#lib/core/themes/book-looks.ts';
import { preferences } from '#lib/ui/preferences.svelte.ts';
import { lookOf } from './theme.ts';

/**
 * The look this device's game screens have, the book and the leather round them as one: the
 * theme's unless another is picked, with the colours changed in it.
 */
class Book {
	themeLook = $derived(preferences.theme.book?.look ?? DEFAULT_BOOK_LOOK);
	id = $derived(preferences.current.bookLook ?? this.themeLook);
	look = $derived(lookOf(this.id, this.colorsOf(this.id)));
	/** The person's own colours in the look on screen. */
	own = $derived<OwnBookColors>(preferences.current.bookColors[this.id] ?? {});
	/** Something here is the person's own, so a theme can be saved with it. */
	changed = $derived(preferences.current.bookLook !== null || Object.keys(this.own).length > 0);

	/** Every colour changed in a look: the theme's, where it is the theme's look, and the person's. */
	colorsOf(look: BookLook): OwnBookColors {
		const { book } = preferences.theme;
		return {
			...(book?.look === look && book.colors),
			...preferences.current.bookColors[look]
		};
	}

	/** One of the eight, as it is on screen. */
	color(name: BookColor): string {
		return this.colorsOf(this.id)[name] ?? BOOK_PARTS[this.id][name];
	}

	pick(look: BookLook): void {
		preferences.update({ bookLook: look === this.themeLook ? null : look });
	}

	/** Changes one colour of the look on screen; undefined puts it back. */
	setColor(name: BookColor, value: string | undefined): void {
		const own = { ...this.own };
		if (value === undefined) delete own[name];
		else own[name] = value;
		preferences.update({ bookColors: { ...preferences.current.bookColors, [this.id]: own } });
	}
}
export const book = new Book();
