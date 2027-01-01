import { grimoire } from '../grimoire/theme.ts';
import { TEAM_TEXT } from '#lib/core/themes/team-colors.ts';
import type { Theme } from '../types.ts';

/** Daylight: dark ink on pale paper, for a bright room or a game outdoors. */
export const daylight: Theme = {
	...grimoire,
	id: 'daylight',
	name: 'Daylight',
	colorScheme: 'light',
	palette: {
		...grimoire.palette,
		'--palette-paper-50': '#fbfcf9',
		'--palette-paper-100': '#f7f8f4',
		'--palette-paper-200': '#e9ece6',
		'--palette-paper-300': '#e3e8df',
		'--palette-paper-400': '#dbe1d7',
		'--palette-paper-500': '#dfe4da',
		'--palette-moss-500': '#707b73',
		'--palette-moss-700': '#465049',
		'--palette-moss-900': '#1c2420',
		'--palette-bark-700': '#6a3d10',
		'--palette-rose-200': '#f2b8ac',
		'--palette-leaf-800': '#2c6322',
		'--palette-rust-700': '#8a4708'
	},
	tokens: {
		...grimoire.tokens,
		...TEAM_TEXT.light,
		'--surface': 'var(--palette-paper-200)',
		'--surface-glow': 'var(--palette-paper-100)',
		'--surface-raised': 'var(--palette-paper-50)',
		'--surface-selected': 'var(--palette-paper-400)',
		'--surface-texture':
			'radial-gradient(circle at 50% 25%, var(--palette-paper-100), var(--palette-paper-500) 75%)',
		'--on-surface': 'var(--palette-moss-900)',
		'--on-surface-muted': 'var(--palette-moss-700)',
		'--heading': 'var(--palette-bark-700)',
		'--border': 'rgb(28 36 32 / 0.2)',
		'--accent': 'var(--palette-bark-700)',
		'--on-accent': 'var(--palette-paper-50)',
		'--accent-edge': 'var(--palette-bark-700)',
		'--focus': 'var(--palette-bark-700)',
		'--traveller-text': 'var(--palette-plum-700)',
		'--sheet': 'var(--palette-paper-50)',
		'--on-sheet': 'var(--palette-moss-900)',
		'--on-sheet-muted': 'var(--palette-moss-700)',
		'--button': 'var(--palette-paper-300)',
		'--on-button': 'var(--palette-moss-900)',
		'--button-edge': 'var(--palette-moss-500)',
		'--danger': 'var(--palette-rose-200)',
		'--danger-edge': 'var(--palette-blood-600)',
		'--shadow': '0 4px 12px rgb(0 0 0 / 0.25)',
		'--code-key': 'var(--palette-bark-700)',
		'--code-string': 'var(--palette-leaf-800)',
		'--code-number': 'var(--palette-plum-700)',
		'--code-literal': 'var(--palette-rust-700)',
		'--code-punctuation': 'var(--palette-moss-700)'
	},
	components: {
		...grimoire.components,
		// Pale paper has hardly a colour of its own for the lights behind a page (PageGlow).
		'--ember-red': '#fbebe3',
		'--ember-amber': '#fbf1da',
		'--ember-plum': '#e8e6f0',
		'--ember-rust': '#f9ebdc',
		// The board's edges dim to a soft grey-green, not to black, so the dark ink over them reads.
		'--vignette-rgb': '188 198 184',
		// Over a background picture, which is dark: Grimoire's light ink.
		'--picture-heading': 'var(--palette-gold-400)',
		'--picture-ink': 'var(--palette-parchment-200)',
		'--picture-ink-muted': 'var(--palette-parchment-400)',
		'--picture-halo': 'var(--palette-leather-950)'
	}
};
