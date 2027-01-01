import type { BookLook } from '#lib/core/themes/book-looks.ts';
import oxblood from './leather.webp?url';
import black from './leather-black.webp?url';
import green from './leather-green.webp?url';
import midnight from './leather-midnight.webp?url';
import saddle from './leather-saddle.webp?url';

/** Each look's covering in greys (leather.css), and how wide one tile of it is, in `--u`. */
export const GRAINS: Record<BookLook, { url: string; size: number }> = {
	oxblood: { url: oxblood, size: 22 },
	saddle: { url: saddle, size: 26 },
	green: { url: green, size: 20 },
	midnight: { url: midnight, size: 15 },
	black: { url: black, size: 18 }
};
