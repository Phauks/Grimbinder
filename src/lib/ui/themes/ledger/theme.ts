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
	// Darkened by the leather's grain (book.css).
	'--book-cover': '#6b2618',
	'--book-cover-line': 'rgb(201 151 63 / 0.47)',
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
