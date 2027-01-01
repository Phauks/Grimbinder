import { TEAM_TEXT } from '#lib/core/themes/team-colors.ts';
import type { CssVariable } from '../types.ts';

/**
 * The page of the game's sidebar, an old ledger (Trevor, 2026-12-31: "if the right sidebar
 * looked more like a book, and the buttons were tabs"; "Start with A all the time"): ink on one
 * flat paper colour, so nothing smudges behind the words ("Background should be done properly").
 * It is drawn on by ui/layout/book.css and isn't one of the app's themes.
 */
export const ledgerPage = {
	...TEAM_TEXT.light,
	'--surface': '#f1e5c8',
	'--surface-glow': '#f1e5c8',
	'--surface-raised': '#e4d4ad',
	'--surface-selected': '#dcc793',
	'--on-surface': '#2a1a10',
	'--on-surface-muted': '#5d4530',
	'--heading': '#6d1c12',
	'--border': 'rgb(106 77 51 / 0.25)',
	// Red is for the evil team and danger (Trevor, 2026-12-22), so a main action is walnut.
	'--accent': '#5f3a14',
	'--on-accent': '#fbf3df',
	'--accent-edge': '#5f3a14',
	'--focus': '#5f3a14',
	'--traveller-text': '#5c2f6e',
	'--button': '#e4d4ad',
	'--on-button': '#2a1a10',
	'--button-edge': '#7a5c3c',
	'--danger': '#e8705f',
	'--danger-edge': '#8c2a1c',
	'--code-key': '#6d1c12',
	'--code-string': '#2c5320',
	'--code-number': '#5c2f6e',
	'--code-literal': '#7a3d08',
	'--code-punctuation': '#5d4530'
} as const satisfies Record<CssVariable, string>;

/** Light and shadow on the leather, and its gold line (leather.css). */
const LEATHER = {
	'--leather-light': 'rgb(255 205 160 / 0.28)',
	'--leather-shade': 'rgb(15 3 0 / 0.55)',
	'--leather-gold': 'rgb(222 176 92 / 0.72)'
} as const satisfies Record<CssVariable, string>;

/** What the book is made of, for book.css: another look of it changes only these. */
export const ledgerMaterials = {
	// Solid, so the page never shows through a message.
	'--chat-bubble': '#fdf7e8',
	'--chat-bubble-own': '#e2c795',
	// The ghost votes' cream needs ink around it on cream paper.
	'--ghost-vote-rim': '#7a5c3c',
	// More above or below: a line of ink, with no light over the words.
	'--glow-line': '#a5392a',
	'--glow-light': 'transparent',
	// The leather's grain goes over it (leather.css).
	'--book-cover': '#6b2618',
	...LEATHER,
	// Ribbons from one dye bath: three colours of the same depth.
	'--book-tab-1': '#80271e',
	'--book-tab-2': '#4d5434',
	'--book-tab-3': '#7f5529',
	'--book-tab-on-cover': '#9a3a2c',
	'--book-tab-ink': '#fbeccb',
	'--book-shade': 'rgb(0 0 0 / 0.6)',
	// Both edges of a ribbon, so it stands out from the leather (3:1).
	'--book-rim': 'rgb(251 236 203 / 0.45)',
	'--book-weave': 'rgb(0 0 0 / 0.13)',
	'--book-gloss': 'rgb(255 255 255 / 0.14)',
	'--book-rule': 'rgb(165 57 42 / 0.7)',
	'--book-fold': 'rgb(74 42 20 / 0.5)',
	'--book-fold-soft': 'rgb(74 42 20 / 0.125)',
	'--book-wear': 'rgb(154 101 42 / 0.4)',
	'--book-wear-soft': 'rgb(154 101 42 / 0.18)',
	'--book-wear-edge': 'rgb(107 61 20 / 0.6)',
	'--book-leaf': '#d8c598',
	'--book-leaf-line': '#8a6a40'
} as const satisfies Record<CssVariable, string>;

/**
 * Something else made of the book's leather: the reminder tray under a board (Trevor,
 * 2026-12-31). Only what is drawn straight on the leather; its tokens and what
 * opens from it keep the app's theme, so a token looks the same here as on its seat.
 */
export const ledgerLeather = {
	...LEATHER,
	'--leather-colour': ledgerMaterials['--book-cover'],
	'--leather-strap': '#5f3a1c',
	// The night's and the day's one main press: a softer gold than the tokens' rings.
	'--leather-brass': '#e6c277',
	'--leather-brass-low': '#cf9f4c',
	'--leather-brass-edge': '#8a6a40',
	'--on-leather-brass': '#2a1208',
	'--leather-sheen': 'rgb(255 196 150 / 0.15)',
	'--leather-dusk': 'rgb(10 0 0 / 0.22)',
	// Its captions are paper labels: words never go on the grain.
	'--label-paper': ledgerPage['--surface'],
	'--label-ink': ledgerPage['--on-surface'],
	'--label-edge': ledgerPage['--button-edge'],
	'--surface': '#2b0f09',
	'--surface-raised': '#2b0f09',
	'--surface-selected': '#5a2415',
	'--on-surface': '#fbeccb',
	'--on-surface-muted': '#e6cfa0',
	'--heading': '#f2d9a0',
	'--focus': '#fbeccb',
	'--button': '#2b0f09',
	'--on-button': '#fbeccb',
	'--button-edge': '#b88434',
	'--button-background': '#2b0f09',
	'--button-color': '#fbeccb',
	'--button-ring': 'inset 0 0 0 1px #b88434',
	'--button-shade': '#150704',
	'--sheet-grabber': '#fbeccb',
	'--card-background': '#2b0f09',
	'--card-border': '1px solid #b88434'
} as const satisfies Record<CssVariable, string>;

/**
 * The frame of a game's screen (Trevor, 2027-01-01, picked "B. Leather all round"): leather along
 * the top of every tab, and a phone's bar along the bottom. Names of its own, so what opens from a
 * button on it keeps the app's theme; frame.css gives them to the buttons.
 */
export const ledgerFrame = {
	'--frame-leather': ledgerMaterials['--book-cover'],
	'--frame-dusk': 'rgb(10 0 0 / 0.25)',
	'--frame-shade': LEATHER['--leather-shade'],
	'--frame-line': '#c9973f',
	// Flat where there are words: a button, and the bar along the bottom.
	'--frame-key': '#48140c',
	'--frame-key-on': '#7a2a1b',
	'--frame-ink': '#fbeccb',
	'--frame-ink-muted': '#e6cfa0',
	'--frame-gold': '#f2d9a0',
	'--frame-foot': '#5a1d12',
	'--frame-foot-ink': '#f0d9b4',
	// The open tab is cut from the book's page.
	'--frame-page': ledgerPage['--surface'],
	'--frame-page-ink': ledgerPage['--heading'],
	'--frame-page-wear': 'rgb(154 101 42 / 0.5)',
	'--frame-page-leaf': ledgerMaterials['--book-leaf']
} as const satisfies Record<CssVariable, string>;

const styleOf = (look: Record<string, string>) =>
	Object.entries(look)
		.map(([name, value]) => `${name}: ${value}`)
		.join('; ');

/** The `style` of what is made of leather, beside its `data-leather`. */
export const leatherLook = styleOf(ledgerLeather);
/** The `style` of a game's screen, whose parts say which they are with `data-frame`. */
export const frameLook = styleOf(ledgerFrame);
