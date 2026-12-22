/**
 * The good team's blue and the evil team's red (Trevor, 2026-10-28: "the colors associated
 * with teams, the blue and red, should never change, regardless of the theme"). Every theme,
 * sheet background and printed file uses these fills; none sets its own, and they aren't
 * among the custom colours in Settings › Theme.
 */
export const TEAM_COLORS = {
	'--good': '#1f4a7a',
	'--on-good': '#f4e9cf',
	'--evil': '#8c2a1c',
	'--on-evil': '#f4e9cf'
} as const;

/**
 * The other colours a game's file may give a team (Trevor, 2026-12-22, option A: "The game
 * picks each team's colour"), beside the good blue and evil red: fixed in every theme too, and
 * each reads under its own text.
 */
export const MORE_TEAM_COLORS = {
	'--team-purple': '#7d3f98',
	'--on-team-purple': '#f4e9cf',
	'--team-amber': '#c98a1b',
	'--on-team-amber': '#1a1206',
	'--team-green': '#287045',
	'--on-team-green': '#f4e9cf',
	'--team-teal': '#0f6f78',
	'--on-team-teal': '#f4e9cf'
} as const;

/**
 * The Fabled gold and Loric green, fixed the same way: their headings and labels match their
 * tokens in every theme (Trevor, 2026-10-29), so no theme or custom colour sets them either.
 */
export const RULE_COLORS = {
	'--fabled': '#6b4a10',
	'--on-fabled': '#f4e9cf',
	'--loric': '#2e6b34',
	'--on-loric': '#f4e9cf'
} as const;

/**
 * The ring on a count that doesn't match yet, on Character selection's blue and red type
 * boxes (Trevor, 2026-10-31: "make the warnings a different color perhaps, like gold"). The
 * boxes never change colour, so neither does the ring: about 4.6:1 on the red, 4.9:1 on the blue.
 */
export const WARN_COLORS = {
	'--count-warn': '#e8b931'
} as const;

/** Every colour no theme, sheet background, print or custom colour may change. */
export const FIXED_COLORS = {
	...TEAM_COLORS,
	...MORE_TEAM_COLORS,
	...RULE_COLORS,
	...WARN_COLORS
} as const;

/**
 * The same team colours as text on the page. On a light surface the fills read as they are;
 * on a dark one they are too dark to read (about 2:1), so text takes one fixed light tint of
 * each, light enough for every dark surface the app has.
 */
export const TEAM_TEXT = {
	light: {
		'--good-text': TEAM_COLORS['--good'],
		'--evil-text': TEAM_COLORS['--evil'],
		'--team-purple-text': '#6d3286',
		'--team-amber-text': '#5e3c00',
		'--team-green-text': '#1c5434',
		'--team-teal-text': '#0b5058'
	},
	dark: {
		'--good-text': '#a6cbf5',
		'--evil-text': '#f6b5b0',
		'--team-purple-text': '#dcb4ec',
		'--team-amber-text': '#f3c877',
		'--team-green-text': '#9bd8b2',
		'--team-teal-text': '#8fdbe2'
	}
} as const;
