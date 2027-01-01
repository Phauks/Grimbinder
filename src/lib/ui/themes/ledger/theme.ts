import type { BookLook, OwnBookColors } from '#lib/core/themes/book-looks.ts';
import { ownBookStyles, type BookStyles } from '#lib/core/themes/book-styles.ts';
import { GRAINS } from './grains.ts';

/** A look of the book with its covering's grain, in a person's own colours where they set some. */
export function lookOf(id: BookLook, own?: OwnBookColors): BookStyles {
	const { url, size } = GRAINS[id];
	const grain = {
		'--leather-grain': `url('${url}')`,
		'--leather-grain-size': `calc(${size} * var(--u))`
	};
	const { scheme, page, book, tray, frame } = ownBookStyles(id, own);
	return {
		scheme,
		page,
		book: { ...grain, ...book },
		tray: { ...grain, ...tray },
		frame: { ...grain, ...frame }
	};
}

/** A look's colours as a `style`. */
export const styleOf = (...looks: readonly Record<`--${string}`, string>[]) =>
	Object.entries(Object.assign({}, ...looks))
		.map(([name, value]) => `${name}: ${value}`)
		.join('; ');
