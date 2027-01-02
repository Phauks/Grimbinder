/**
 * A game's cards and tokens as printers want them (plan M258): the sizes, how many of each, the
 * file names and where each goes on a page at home. Sizes are in inches. The Game Crafter,
 * MakePlayingCards and BoardGamesMaker all ask for 300 dots an inch, an eighth of an inch past the
 * cut, and words kept an eighth of an inch inside it (read on 2027-01-01):
 * https://www.thegamecrafter.com/api/tgc/products and
 * https://www.makeplayingcards.com/faq-photo.aspx.
 */
import type { Character } from '#lib/core/data/types.ts';
import type { GameFile } from '#lib/core/modes/types.ts';
import { characterCopies, tableCharacters } from '#lib/core/tabletop-simulator/from-game.ts';

export const PRINT_DPI = 300;
/** How far a picture runs past the cut, and how far inside it words stay. */
export const BLEED = 1 / 8;

/** The size once cut, and what The Game Crafter calls a part of that size. */
interface PrintSize {
	width: number;
	height: number;
	crafterName: string;
}

export const CARD_SIZES = {
	poker: { width: 2.5, height: 3.5, crafterName: 'Poker Deck' },
	mini: { width: 1.75, height: 2.5, crafterName: 'Mini Deck' },
	tarot: { width: 2.75, height: 4.75, crafterName: 'Tarot Deck' },
	square: { width: 3.5, height: 3.5, crafterName: 'Square Deck' }
} as const satisfies Record<string, PrintSize>;
export type CardSize = keyof typeof CARD_SIZES;

export const TOKEN_SIZE = {
	width: 1,
	height: 1,
	crafterName: 'Large Circle Chit Set'
} as const satisfies PrintSize;

/** A picture's size in dots, with what is cut off. */
export const printPixels = ({ width, height }: Pick<PrintSize, 'width' | 'height'>) => ({
	width: Math.round((width + 2 * BLEED) * PRINT_DPI),
	height: Math.round((height + 2 * BLEED) * PRINT_DPI)
});

export interface PrintedCard {
	character: Character;
	copies: number;
}
export interface PrintedToken extends PrintedCard {
	words: string;
}
export interface PrintedGame {
	cards: PrintedCard[];
	/** Each different reminder token. */
	tokens: PrintedToken[];
}

export function printedGame(file: GameFile): PrintedGame {
	const characters = tableCharacters(file);
	return {
		cards: characters.map((character) => ({ character, copies: characterCopies(file, character) })),
		tokens: characters.flatMap((character) =>
			[...Map.groupBy(character.reminders, (words) => words)].map(([words, same]) => ({
				character,
				words,
				copies: same.length
			}))
		)
	};
}

export const countOf = (pieces: readonly { copies: number }[]): number =>
	pieces.reduce((sum, { copies }) => sum + copies, 0);

/** What no computer allows in a file name, and the marks The Game Crafter reads in one. */
// eslint-disable-next-line no-control-regex -- control characters are what it looks for
const NOT_IN_NAMES = /[\u0000-\u001f\\/:*?"<>|[\],]+/g;
const MAX_NAME = 60;

/** `name` as the start of a file name, unlike any in `taken` (computers ignore capitals). */
function pieceName(name: string, taken: Set<string>): string {
	const clean =
		[...name.replace(NOT_IN_NAMES, ' ').replace(/\s+/g, ' ').trim()]
			.slice(0, MAX_NAME)
			.join('')
			.replace(/[. ]+$/, '') || 'Card';
	let free = clean;
	for (let n = 2; taken.has(free.toLowerCase()); n++) free = `${clean} ${n}`;
	taken.add(free.toLowerCase());
	return free;
}

/**
 * The names of each piece's files. `counted`: one file, with what it is and how many in its name,
 * as The Game Crafter reads them: "Elf[face,3].png" is three Elves (its Design Guidebook 2023).
 * Otherwise a numbered file for each copy, for printers that read nothing in a name.
 */
export function pieceFiles(
	pieces: readonly { name: string; copies: number }[],
	counted?: 'face' | 'all'
): string[][] {
	const taken = new Set<string>();
	const names = pieces.map(({ name }) => pieceName(name, taken));
	if (counted) return pieces.map(({ copies }, i) => [`${names[i]}[${counted},${copies}].png`]);
	const digits = Math.max(2, String(countOf(pieces)).length);
	let n = 0;
	return pieces.map(({ copies }, i) =>
		Array.from({ length: copies }, () => `${String(++n).padStart(digits, '0')} ${names[i]}.png`)
	);
}

/** What a home printer leaves white round a page. */
const PAGE_EDGE = 1 / 4;
/** Room between tokens, to cut round each; cards share their cuts. */
export const TOKEN_GAP = 1 / 8;

export interface PageGrid {
	/** The top left corner of each piece on the page, left to right and down. */
	places: { x: number; y: number }[];
	columns: number;
	rows: number;
}

/** As many pieces as a page holds, in the middle of it. */
export function pageGrid(
	paper: readonly [number, number],
	{ width, height }: Pick<PrintSize, 'width' | 'height'>,
	gap = 0
): PageGrid {
	const fit = (page: number, piece: number) =>
		Math.max(1, Math.floor((page - 2 * PAGE_EDGE + gap) / (piece + gap) + 1e-9));
	const columns = fit(paper[0], width);
	const rows = fit(paper[1], height);
	const start = (page: number, piece: number, n: number) => (page - n * piece - (n - 1) * gap) / 2;
	const [left, top] = [start(paper[0], width, columns), start(paper[1], height, rows)];
	return {
		columns,
		rows,
		places: Array.from({ length: columns * rows }, (_, i) => ({
			x: left + (i % columns) * (width + gap),
			y: top + Math.floor(i / columns) * (height + gap)
		}))
	};
}

/** `items` in pages of at most `size`. */
export const inPages = <T>(items: readonly T[], size: number): T[][] =>
	Array.from({ length: Math.ceil(items.length / size) }, (_, i) =>
		items.slice(i * size, (i + 1) * size)
	);

/**
 * Which blocks of text go on each page, by their heights: as many as fit, a heading never last on
 * its page. One taller than a page has a page to itself.
 */
export function textPages(
	blocks: readonly { height: number; heading?: boolean }[],
	room: number
): number[][] {
	const pages: number[][] = [[]];
	let used = 0;
	blocks.forEach(({ height }, i) => {
		const page = pages.at(-1)!;
		if (page.length && used + height > room) {
			const headings: number[] = [];
			while (page.length > 1 && blocks[page.at(-1)!].heading) headings.unshift(page.pop()!);
			pages.push(headings);
			used = headings.reduce((sum, at) => sum + blocks[at].height, 0);
		}
		pages.at(-1)!.push(i);
		used += height;
	});
	return pages.filter((page) => page.length);
}
