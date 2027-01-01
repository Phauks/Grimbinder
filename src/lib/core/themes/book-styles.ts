/**
 * A look of the book and the leather round a game's screen, worked out from its parts
 * (book-looks.ts). Each part of the screen has names of its own, so what opens from it keeps the
 * app's theme. The grain of the leather is the app's to add (ui/themes/ledger).
 */
import { BOOK_PARTS, type BookLook, type BookParts, type OwnBookColors } from './book-looks.ts';
import { contrastRatio, parseHex } from './contrast.ts';
import { ownParts } from './own-book.ts';
import { TEAM_TEXT } from './team-colors.ts';
import type { ThemeClash } from './theme-colors.ts';
import { TEXT_PAIRS, type SemanticToken } from './tokens.ts';

type Look = Record<`--${string}`, string>;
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

const SHADE = 'rgb(0 0 0 / 0.6)';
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

/** The shade under light words on a ribbon; dark words would only smudge. */
const halo = (ink: string) =>
	contrastRatio(ink, '#000000') > contrastRatio(ink, '#ffffff') ? SHADE : 'transparent';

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
	// Light and shadow on the leather, and its tooled line (leather.css).
	const leather = {
		'--leather-light': see(parts.letter, 0.22),
		'--leather-shade': see(darker(parts.field, 0.5), 0.55),
		'--leather-gold': see(parts.line, 0.75)
	};
	const dusk = see(darker(parts.field, 0.6), 0.25);
	const fold = darker(parts.wearEdge, 0.4);
	const exact = parts.exact ?? {};
	const { letter } = parts;
	const inks = parts.ribbonInks ?? [letter, letter, letter, letter];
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
			...parts.onPaper,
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
			'--book-letter': parts.letter,
			'--book-tab-1': parts.ribbon1,
			'--book-tab-2': parts.ribbon2,
			'--book-tab-3': parts.ribbon3,
			'--book-tab-on-cover': parts.ribbonOnCover,
			'--book-tab-1-ink': inks[0],
			'--book-tab-2-ink': inks[1],
			'--book-tab-3-ink': inks[2],
			'--book-tab-on-cover-ink': inks[3],
			'--book-tab-1-halo': halo(inks[0]),
			'--book-tab-2-halo': halo(inks[1]),
			'--book-tab-3-halo': halo(inks[2]),
			'--book-tab-on-cover-halo': halo(inks[3]),
			'--book-shade': SHADE,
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
			'--on-leather-brass': parts.onBrass ?? parts.field,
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

/** A look in a person's or a theme's own colours. */
export const ownBookStyles = (look: BookLook, own: OwnBookColors = {}): BookStyles =>
	bookStyles(ownParts(BOOK_PARTS[look], own));

/**
 * Words on the book's page under the contrast a theme's are held to (`themeClashes`). Only the
 * page, ink and headings a person sets can bring one: the rest follows them.
 */
export function bookClashes(look: BookLook, own: OwnBookColors): ThemeClash[] {
	const page = ownBookStyles(look, own).page as Partial<Record<SemanticToken, string>>;
	return TEXT_PAIRS.flatMap(([text, background]) => {
		const [ink, under] = [page[text], page[background]];
		// The glow is the page's own colour, so it would say the same again.
		if (!ink || !under || background === '--surface-glow') return [];
		const ratio = contrastRatio(ink, under);
		return ratio < 4.5 ? [{ text, background, ratio }] : [];
	});
}
