import { parseHex } from '#lib/core/themes/contrast.ts';
import { TEAM_TEXT } from '#lib/core/themes/team-colors.ts';
import type { CssVariable } from '../types.ts';
import { BOOK_PARTS, type BookParts } from './looks.ts';
import type { BookLook } from './look-ids.ts';

/**
 * A look of the book and the leather round a game's screen, worked out from its parts (looks.ts).
 * Each part of the screen has names of its own, so what opens from it keeps the app's theme.
 */
type Look = Record<CssVariable, string>;
export interface BookStyles {
	scheme: 'light' | 'dark';
	/**
	 * The page of the game's sidebar, an old ledger (Trevor, 2026-12-31: "if the right sidebar
	 * looked more like a book, and the buttons were tabs"): ink on one flat paper colour, so
	 * nothing smudges behind the words ("Background should be done properly"). It is drawn on by
	 * ui/layout/book.css and isn't one of the app's themes.
	 */
	page: Look;
	/** What the book is made of, for book.css. */
	book: Look;
	/**
	 * Something else made of the book's leather: the reminder tray under a board (Trevor,
	 * 2026-12-31). Only what is drawn straight on the leather; its tokens and what opens from it
	 * keep the app's theme, so a token looks the same here as on its seat.
	 */
	tray: Look;
	/**
	 * The frame of a game's screen (Trevor, 2027-01-01, picked "B. Leather all round"): leather
	 * along the top of every tab, and a phone's bar along the bottom. frame.css gives its colours to
	 * the buttons on it.
	 */
	frame: Look;
}

const see = (hex: string, share: number) => `rgb(${parseHex(hex).join(' ')} / ${share})`;
/** `color` with this much of it turned to black. */
const darker = (color: string, part: number) =>
	`#${parseHex(color)
		.map((c) =>
			Math.round(c * (1 - part))
				.toString(16)
				.padStart(2, '0')
		)
		.join('')}`;

/** On every page of light paper, and on every dark one. */
const PAPER = {
	light: {
		...TEAM_TEXT.light,
		'--on-accent': '#fbf3df',
		'--traveller-text': '#5c2f6e',
		'--danger': '#e8705f',
		'--danger-edge': '#8c2a1c',
		'--code-string': '#2c5320',
		'--code-number': '#5c2f6e',
		'--code-literal': '#7a3d08'
	},
	dark: {
		...TEAM_TEXT.dark,
		'--on-accent': '#1d1408',
		'--traveller-text': '#dcb4ec',
		'--danger': '#8c2a1c',
		'--danger-edge': '#f08a7b',
		'--code-string': '#9bd8b2',
		'--code-number': '#dcb4ec',
		'--code-literal': '#f3c877'
	}
} as const satisfies Record<'light' | 'dark', Look>;

export function bookStyles(parts: BookParts): BookStyles {
	const scheme = parts.dark ? 'dark' : 'light';
	const grain = {
		'--leather-grain': `url('${parts.grain}')`,
		'--leather-grain-size': `calc(${parts.grainSize} * var(--u))`
	};
	// Light and shadow on the leather, and its tooled line (leather.css).
	const leather = {
		...grain,
		'--leather-light': see(parts.letter, 0.22),
		'--leather-shade': see(darker(parts.field, 0.5), 0.55),
		'--leather-gold': see(parts.line, 0.75)
	};
	const dusk = see(darker(parts.field, 0.6), 0.25);
	const fold = darker(parts.wearEdge, 0.4);
	const exact = parts.exact ?? {};
	return {
		scheme,
		page: {
			...PAPER[scheme],
			'--surface': parts.page,
			'--surface-glow': parts.page,
			'--surface-raised': parts.raised,
			'--surface-selected': parts.picked,
			'--on-surface': parts.ink,
			'--on-surface-muted': parts.inkSoft,
			'--heading': parts.heading,
			'--border': see(parts.edge, parts.dark ? 0.45 : 0.3),
			'--accent': parts.accent,
			'--accent-edge': parts.accent,
			'--focus': parts.accent,
			'--button': parts.raised,
			'--on-button': parts.ink,
			'--button-edge': parts.edge,
			'--code-key': parts.heading,
			'--code-punctuation': parts.inkSoft,
			...exact.page
		},
		book: {
			...leather,
			'--book-scheme': scheme,
			// Solid, so the page never shows through a message.
			'--chat-bubble': parts.bubble,
			'--chat-bubble-own': parts.bubbleOwn,
			// The ghost votes' cream needs ink around it on cream paper.
			'--ghost-vote-rim': parts.edge,
			// More above or below: a line of ink, with no light over the words.
			'--glow-line': parts.rule,
			'--glow-light': 'transparent',
			// The leather's grain goes over it (leather.css).
			'--book-cover': parts.cover,
			'--book-tab-1': parts.ribbons[0],
			'--book-tab-2': parts.ribbons[1],
			'--book-tab-3': parts.ribbons[2],
			'--book-tab-on-cover': parts.ribbonOnCover,
			'--book-tab-ink': parts.letter,
			'--book-shade': 'rgb(0 0 0 / 0.6)',
			// Both edges of a ribbon.
			'--book-rim': see(parts.letter, parts.rim),
			'--book-weave': 'rgb(0 0 0 / 0.13)',
			'--book-gloss': 'rgb(255 255 255 / 0.14)',
			'--book-rule': see(parts.rule, 0.7),
			'--book-fold': see(fold, 0.5),
			'--book-fold-soft': see(fold, 0.125),
			'--book-wear': see(parts.wear, 0.4),
			'--book-wear-soft': see(parts.wear, 0.18),
			'--book-wear-edge': see(parts.wearEdge, 0.6),
			'--book-leaf': parts.leaf,
			'--book-leaf-line': parts.leafLine,
			...exact.book
		},
		tray: {
			...leather,
			'--leather-colour': parts.cover,
			'--leather-strap': parts.key,
			// A softer gold than the tokens' rings.
			'--leather-brass': parts.brass[0],
			'--leather-brass-low': parts.brass[1],
			'--leather-brass-edge': parts.brass[2],
			'--on-leather-brass': parts.field,
			'--leather-sheen': see(parts.letter, 0.12),
			'--leather-dusk': dusk,
			// Its captions are paper labels: words never go on the grain.
			'--label-paper': parts.page,
			'--label-ink': parts.ink,
			'--label-edge': parts.edge,
			'--surface': parts.field,
			'--surface-raised': parts.field,
			'--surface-selected': parts.keyOn,
			'--on-surface': parts.letter,
			'--on-surface-muted': parts.letterSoft,
			'--heading': parts.title,
			'--focus': parts.letter,
			'--button': parts.field,
			'--on-button': parts.letter,
			'--button-edge': parts.line,
			'--button-background': parts.field,
			'--button-color': parts.letter,
			'--button-ring': `inset 0 0 0 1px ${parts.line}`,
			'--button-shade': darker(parts.field, 0.5),
			'--sheet-grabber': parts.letter,
			'--card-background': parts.field,
			'--card-border': `1px solid ${parts.line}`,
			...exact.tray
		},
		frame: {
			...grain,
			'--frame-leather': parts.cover,
			'--frame-dusk': dusk,
			'--frame-shade': leather['--leather-shade'],
			'--frame-line': parts.line,
			// Flat where there are words: a button, and the bar along the bottom.
			'--frame-key': parts.key,
			'--frame-key-on': parts.keyOn,
			'--frame-ink': parts.letter,
			'--frame-ink-muted': parts.letterSoft,
			'--frame-gold': parts.title,
			'--frame-foot': parts.foot,
			'--frame-foot-ink': parts.letterSoft,
			// The open tab is cut from the book's page.
			'--frame-page': parts.page,
			'--frame-page-ink': parts.heading,
			'--frame-page-wear': see(parts.wear, 0.5),
			'--frame-page-leaf': parts.leaf,
			...exact.frame
		}
	};
}

const made = new Map<BookLook, BookStyles>();
/** One of the looks a person can choose. */
export function lookOf(id: BookLook): BookStyles {
	let look = made.get(id);
	if (!look) made.set(id, (look = bookStyles(BOOK_PARTS[id])));
	return look;
}

/** A look's colours as a `style`. */
export const styleOf = (...looks: readonly Look[]) =>
	Object.entries(Object.assign({}, ...looks))
		.map(([name, value]) => `${name}: ${value}`)
		.join('; ');
