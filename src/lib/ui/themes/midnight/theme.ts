import { grimoire } from '../grimoire/theme.ts';
import type { Theme } from '../types.ts';

/** Midnight: Grimoire's cream tokens and gold on night blue instead of leather. */
export const midnight: Theme = {
	...grimoire,
	id: 'midnight',
	name: 'Midnight',
	palette: {
		...grimoire.palette,
		'--palette-night-950': '#0c0f1e',
		'--palette-night-900': '#161a30',
		'--palette-night-800': '#1d2444',
		'--palette-night-700': '#262c4e',
		'--palette-night-600': '#2c335c',
		'--palette-night-500': '#3f4a8f',
		'--palette-night-400': '#7079a8',
		'--palette-moon-100': '#e8eaf6',
		'--palette-moon-300': '#a7add0',
		'--palette-lamp-300': '#f3cf8e',
		'--palette-ivory-50': '#f7f4ea',
		'--palette-ivory-100': '#f3f0e6',
		'--palette-coral-400': '#cf6a58'
	},
	tokens: {
		...grimoire.tokens,
		'--surface': 'var(--palette-night-950)',
		'--surface-glow': 'var(--palette-night-800)',
		'--surface-raised': 'var(--palette-night-900)',
		'--surface-selected': 'var(--palette-night-700)',
		'--surface-texture':
			'radial-gradient(circle at 50% 25%, var(--palette-night-800), var(--palette-night-950) 75%)',
		'--on-surface': 'var(--palette-moon-100)',
		'--on-surface-muted': 'var(--palette-moon-300)',
		'--heading': 'var(--palette-lamp-300)',
		'--border': 'rgb(232 234 246 / 0.18)',
		'--accent': 'var(--palette-lamp-300)',
		'--on-accent': 'var(--palette-night-950)',
		'--focus': 'var(--palette-lamp-300)',
		'--token-face': 'var(--palette-ivory-100)',
		'--token-rim': 'var(--palette-night-500)',
		'--sheet': 'var(--palette-ivory-50)',
		'--button': 'var(--palette-night-600)',
		'--on-button': 'var(--palette-moon-100)',
		'--button-edge': 'var(--palette-night-400)',
		'--danger-edge': 'var(--palette-coral-400)',
		'--code-key': 'var(--palette-lamp-300)',
		'--code-punctuation': 'var(--palette-moon-300)'
	}
};
