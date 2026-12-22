import { grimoire } from '../grimoire/theme.ts';
import type { Theme } from '../types.ts';

/** Card table: green felt with wooden token rims and brass. */
export const cardTable: Theme = {
	...grimoire,
	id: 'card-table',
	name: 'Card table',
	palette: {
		...grimoire.palette,
		'--palette-felt-950': '#0a1712',
		'--palette-felt-900': '#12271f',
		'--palette-felt-800': '#174133',
		'--palette-felt-700': '#1f4034',
		'--palette-felt-600': '#24473a',
		'--palette-felt-400': '#76968a',
		'--palette-felt-300': '#a9baac',
		'--palette-linen-50': '#fbf8ee',
		'--palette-linen-200': '#ece8d8',
		'--palette-brass-400': '#e6c067',
		'--palette-brass-600': '#a08038',
		'--palette-oak-700': '#6b4a1e',
		'--palette-coral-400': '#d9705d',
		'--palette-lilac-300': '#cdb0dc'
	},
	tokens: {
		...grimoire.tokens,
		'--surface': 'var(--palette-felt-950)',
		'--surface-glow': 'var(--palette-felt-800)',
		'--surface-raised': 'var(--palette-felt-900)',
		'--surface-selected': 'var(--palette-felt-700)',
		'--surface-texture':
			'radial-gradient(circle at 50% 25%, var(--palette-felt-800), var(--palette-felt-950) 75%)',
		'--on-surface': 'var(--palette-linen-200)',
		'--on-surface-muted': 'var(--palette-felt-300)',
		'--heading': 'var(--palette-brass-400)',
		'--border': 'rgb(236 232 216 / 0.18)',
		'--accent': 'var(--palette-brass-400)',
		'--on-accent': 'var(--palette-felt-950)',
		'--accent-edge': 'var(--palette-brass-600)',
		'--focus': 'var(--palette-brass-400)',
		'--traveller-text': 'var(--palette-lilac-300)',
		'--token-rim': 'var(--palette-oak-700)',
		'--sheet': 'var(--palette-linen-50)',
		'--button': 'var(--palette-felt-600)',
		'--on-button': 'var(--palette-linen-200)',
		'--button-edge': 'var(--palette-felt-400)',
		'--danger-edge': 'var(--palette-coral-400)',
		'--code-key': 'var(--palette-brass-400)',
		'--code-number': 'var(--palette-lilac-300)',
		'--code-punctuation': 'var(--palette-felt-300)'
	}
};
