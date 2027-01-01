import { FIXED_COLORS, TEAM_TEXT } from '#lib/core/themes/team-colors.ts';
import type { Theme } from '../types.ts';

/**
 * Grimoire (06-visuals-and-ui-kit.md, decision 1): leather and parchment, cream tokens with
 * red rims. Colours follow spikes/grimoire.png.
 */
export const grimoire: Theme = {
	id: 'grimoire',
	name: 'Grimoire',
	colorScheme: 'dark',
	palette: {
		'--palette-leather-950': '#140b0b',
		'--palette-leather-900': '#1c110e',
		'--palette-leather-800': '#2a1813',
		'--palette-leather-700': '#3a2219',
		'--palette-leather-500': '#6b4130',
		'--palette-wine-800': '#3a1d1d',
		'--palette-parchment-50': '#f8f0dc',
		'--palette-parchment-100': '#f4e9cf',
		'--palette-parchment-200': '#efe2c4',
		'--palette-parchment-400': '#cdb88e',
		'--palette-parchment-500': '#b9a782',
		'--palette-ash-600': '#837b72',
		'--palette-ink-900': '#2b160f',
		'--palette-ink-800': '#3a1a12',
		'--palette-ink-600': '#5e4334',
		'--palette-blood-700': '#8c2a1c',
		'--palette-blood-600': '#a3301f',
		'--palette-blood-400': '#c4523d',
		'--palette-gold-400': '#e7c873',
		'--palette-gold-600': '#957537',
		'--palette-arcane-600': '#5c3d8a',
		'--palette-plum-700': '#563463',
		'--palette-grass-400': '#6fb862',
		'--palette-violet-400': '#a77fcf',
		'--palette-leaf-500': '#5f9a3c',
		'--palette-amber-500': '#d07a22',
		'--palette-black': '#000000'
	},
	tokens: {
		'--surface': 'var(--palette-leather-950)',
		'--surface-glow': 'var(--palette-wine-800)',
		'--surface-raised': 'var(--palette-leather-800)',
		'--surface-selected': 'var(--palette-leather-700)',
		'--surface-texture':
			'radial-gradient(circle at 50% 25%, var(--palette-wine-800), var(--palette-leather-950) 75%)',
		'--on-surface': 'var(--palette-parchment-200)',
		'--on-surface-muted': 'var(--palette-parchment-500)',
		'--heading': 'var(--palette-gold-400)',
		'--border': 'rgb(239 226 196 / 0.2)',
		// The main action, a chosen thing and a switch that is on: brass. Red means only the evil team
		// and danger (Trevor, 2026-12-22, who picked the raised buttons).
		'--accent': 'var(--palette-gold-400)',
		'--on-accent': 'var(--palette-leather-950)',
		'--focus': 'var(--palette-gold-400)',
		// The team, Fabled and Loric colours are the same in every theme (team-colors.ts).
		...FIXED_COLORS,
		...TEAM_TEXT.dark,
		'--traveller': 'var(--palette-plum-700)',
		'--on-traveller': 'var(--palette-parchment-100)',
		// Traveller headings and labels: purple, as split blue and red reads badly on text
		// (Trevor, 2026-10-18). Badges and reminder rims are split --good / --evil instead.
		'--traveller-text': 'var(--palette-violet-400)',
		'--leaf': 'var(--palette-leaf-500)',
		'--token-flower': 'var(--palette-amber-500)',
		'--token-flower-centre': 'var(--palette-gold-400)',
		'--token-face': 'var(--palette-parchment-100)',
		'--token-face-shade': 'var(--palette-parchment-400)',
		'--token-rim': 'var(--palette-blood-700)',
		'--on-token': 'var(--palette-ink-800)',
		// Reminders are parchment with dark ink, like the tokens: the old purple was too hard to
		// read on a phone (Trevor, 2026-10-16). The rim still shows the character's colour.
		'--reminder-face': 'var(--palette-parchment-50)',
		'--on-reminder': 'var(--palette-ink-800)',
		'--sheet': 'var(--palette-parchment-200)',
		'--on-sheet': 'var(--palette-ink-900)',
		'--on-sheet-muted': 'var(--palette-ink-600)',
		// Buttons stand out from every surface they sit on: a lighter fill and an edge at 3:1
		// (Trevor, 2026-10-22: the fill matched the dialog behind it, so buttons had no edge).
		'--button': 'var(--palette-leather-500)',
		'--on-button': 'var(--palette-parchment-200)',
		'--button-edge': 'var(--palette-ash-600)',
		'--accent-edge': 'var(--palette-gold-600)',
		// Destructive actions: a red fill with the other buttons' text colour (Trevor,
		// 2026-10-22: red text on the dark menu was hard to read).
		'--danger': 'var(--palette-blood-600)',
		'--danger-edge': 'var(--palette-blood-400)',
		'--backdrop': 'rgb(0 0 0 / 0.55)',
		'--shadow': '0 4px 12px rgb(0 0 0 / 0.6)',
		// Coloured JSON (Trevor, 2026-10-19: "since mode files are json, please color
		// appropriate fields"): names gold like headings, text green, numbers violet,
		// true/false/null amber, brackets and commas muted.
		'--code-key': 'var(--palette-gold-400)',
		'--code-string': 'var(--palette-grass-400)',
		'--code-number': 'var(--palette-violet-400)',
		'--code-literal': 'var(--palette-amber-500)',
		'--code-punctuation': 'var(--palette-parchment-500)'
	},
	// Thin grey lines, and gold only for the page's name, the main button and what is chosen
	// (Trevor, 2026-12-31: "2: Thin grey outlines").
	quietHeadings: true,
	components: {
		'--card-border': '1px solid var(--quiet-line)',
		'--ember-lift': '1.06',
		'--seat-face':
			'radial-gradient(circle at 40% 35%, var(--palette-parchment-100), var(--palette-parchment-400))'
	},
	// One family for every role, in sentence case (Trevor, 2026-12-17: "swap to atkinson, but
	// allow users to still swap into cinzel if they want"): Cinzel stays in each role's picker.
	fonts: {
		heading: 'atkinson-hyperlegible-next',
		character: 'atkinson-hyperlegible-next',
		reminder: 'atkinson-hyperlegible-next',
		ability: 'atkinson-hyperlegible-next',
		player: 'atkinson-hyperlegible-next',
		control: 'atkinson-hyperlegible-next',
		body: 'atkinson-hyperlegible-next',
		account: 'atkinson-hyperlegible-next'
	},
	icons: {
		dead: 'ph:skull',
		ghostVote: 'ph:ghost',
		poisoned: 'ph:flask',
		drunk: 'ph:beer-stein',
		protected: 'ph:shield',
		night: 'ph:moon-stars',
		day: 'ph:sun',
		vote: 'ph:hand-palm',
		demon: 'ph:mask-sad',
		bag: 'ph:handbag',
		undo: 'ph:arrow-counter-clockwise',
		notes: 'ph:note-pencil'
	},
	iconSet: 'ph-regular'
};
