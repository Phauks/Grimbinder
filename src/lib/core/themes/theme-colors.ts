/**
 * Every colour of a shared theme, worked out from the ones its file names. A theme file sets
 * the colours a person can change in Settings (`THEME_COLORS`); edges, danger, file views and
 * the rest follow from those here, so a theme can't leave one out. The team, Fabled and Loric
 * colours are the app's own in every theme (team-colors.ts).
 */
import { contrastRatio, parseHex, relativeLuminance } from './contrast.ts';
import { FIXED_COLORS, TEAM_TEXT } from './team-colors.ts';
import { TEXT_PAIRS, type SemanticToken } from './tokens.ts';

/**
 * The colours a theme file names, and the app colour each one is. Files are read by every later
 * build, so a name here never changes, and a colour the app gains later is worked out below.
 */
export const THEME_COLORS = {
	background: '--surface',
	glow: '--surface-glow',
	panel: '--surface-raised',
	selected: '--surface-selected',
	text: '--on-surface',
	mutedText: '--on-surface-muted',
	heading: '--heading',
	main: '--accent',
	onMain: '--on-accent',
	focus: '--focus',
	button: '--button',
	onButton: '--on-button',
	traveller: '--traveller',
	onTraveller: '--on-traveller',
	tokenRim: '--token-rim',
	flower: '--token-flower',
	flowerCentre: '--token-flower-centre',
	sheet: '--sheet',
	onSheet: '--on-sheet',
	onSheetMuted: '--on-sheet-muted'
} as const satisfies Record<string, SemanticToken>;
export type ThemeColorName = keyof typeof THEME_COLORS;
/** Each colour as `#rrggbb`. */
export type ThemeColors = Record<ThemeColorName, string>;

const TEXT_RATIO = 4.5;
const EDGE_RATIO = 3;

const luminance = (hex: string) => relativeLuminance(parseHex(hex));

/** Whether the theme is light ink on dark, or dark ink on light. */
export function themeScheme(colors: ThemeColors): 'dark' | 'light' {
	return luminance(colors.background) < luminance(colors.text) ? 'dark' : 'light';
}

const channels = (hex: string) => parseHex(hex).join(' ');

/** `part` (0 to 1) of the way from one colour to another. */
export function mix(from: string, to: string, part: number): string {
	const end = parseHex(to);
	return `#${parseHex(from)
		.map((c, i) =>
			Math.round(c + (end[i] - c) * part)
				.toString(16)
				.padStart(2, '0')
		)
		.join('')}`;
}

/** The lowest contrast of `color` against any of `grounds`. */
const worst = (color: string, grounds: readonly string[]) =>
	Math.min(...grounds.map((ground) => contrastRatio(color, ground)));

/** The first choice that reaches `ratio` on every ground, else the one that comes nearest. */
export function firstReadable(
	choices: readonly string[],
	grounds: readonly string[],
	ratio: number
) {
	return (
		choices.find((choice) => worst(choice, grounds) >= ratio) ??
		choices.reduce((best, choice) =>
			worst(choice, grounds) > worst(best, grounds) ? choice : best
		)
	);
}

const STEPS = Array.from({ length: 101 }, (_, step) => step / 100);
/** `color`, then ever lighter and darker versions of it, nearest first. */
export const shades = (color: string) =>
	STEPS.flatMap((step) => [mix(color, '#ffffff', step), mix(color, '#000000', step)]);

/** What the file leaves out, for a dark and a light theme. */
const BASE = {
	dark: {
		travellerText: '#a77fcf',
		danger: '#a3301f',
		dangerEdge: '#c4523d',
		string: '#6fb862',
		number: '#a77fcf',
		literal: '#d07a22',
		shadow: '0 4px 12px rgb(0 0 0 / 0.6)'
	},
	light: {
		travellerText: '#563463',
		danger: '#f2b8ac',
		dangerEdge: '#a3301f',
		string: '#2c6322',
		number: '#563463',
		literal: '#8a4708',
		shadow: '0 4px 12px rgb(0 0 0 / 0.25)'
	}
} as const;

/** Every app colour of a theme with these colours. */
export function themeTokens(colors: ThemeColors): Record<SemanticToken, string> {
	const scheme = themeScheme(colors);
	const base = BASE[scheme];
	const pages = [colors.background, colors.glow, colors.panel];
	const files = [colors.background, colors.panel];
	const grounds = [...pages, colors.selected, colors.sheet];
	const edge = (color: string) => firstReadable(shades(color), grounds, EDGE_RATIO);
	// In a file view: its own colour where that reads, else plain text.
	const code = (color: string) => firstReadable([color, colors.text], files, TEXT_RATIO);
	const named = Object.fromEntries(
		Object.entries(THEME_COLORS).map(([name, token]) => [token, colors[name as ThemeColorName]])
	) as Record<(typeof THEME_COLORS)[ThemeColorName], string>;
	return {
		...named,
		...FIXED_COLORS,
		...TEAM_TEXT[scheme],
		'--traveller-text': firstReadable(shades(base.travellerText), pages, TEXT_RATIO),
		'--border': `rgb(${channels(colors.text)} / 0.2)`,
		'--leaf': '#5f9a3c',
		// Tokens and reminders are cream with dark ink; a person's own token colours are apart
		// (Settings, Tokens).
		'--token-face': '#f4e9cf',
		'--on-token': '#3a1a12',
		'--reminder-face': '#f8f0dc',
		'--on-reminder': '#3a1a12',
		'--button-edge': edge(mix(colors.button, colors.onButton, 0.4)),
		'--accent-edge': edge(colors.main),
		'--danger': firstReadable(
			[base.danger, BASE.dark.danger, BASE.light.danger, ...shades(base.danger)],
			[colors.onButton],
			TEXT_RATIO
		),
		'--danger-edge': edge(base.dangerEdge),
		'--backdrop': 'rgb(0 0 0 / 0.55)',
		'--shadow': base.shadow,
		'--code-key': code(colors.heading),
		'--code-string': code(base.string),
		'--code-number': code(base.number),
		'--code-literal': code(base.literal),
		'--code-punctuation': code(colors.mutedText)
	};
}

/** The Pill button's fill (tokens/components.css): this much of the text colour in the panel's. */
const PILL_WASH = 0.13;

/**
 * The colours two styles (styles.ts) add, where theirs would be hard to read in this theme: a
 * heading on its band takes the text colour, and a pill's fill comes nearer to the panel.
 */
export function styleTokens(colors: ThemeColors): Record<`--${string}`, string> {
	const washes = STEPS.filter((step) => step <= PILL_WASH)
		.reverse()
		.map((step) => mix(colors.panel, colors.text, step));
	const pill = firstReadable(washes, [colors.text], TEXT_RATIO);
	return {
		...(contrastRatio(colors.heading, colors.selected) < TEXT_RATIO && {
			'--heading-on-band': colors.text
		}),
		...(pill !== washes[0] && { '--button-pill': pill })
	};
}

/** Text of a theme that is too close to what it sits on to read. */
export interface ThemeClash {
	text: SemanticToken;
	background: SemanticToken;
	ratio: number;
}

/**
 * Every pair of a theme's text and background under the contrast the app's own themes are held
 * to. A button's edge is worked out here, not named in the file, so the nearest one there is
 * will do: it never stops a theme.
 */
export function themeClashes(colors: ThemeColors): ThemeClash[] {
	const tokens = themeTokens(colors);
	return TEXT_PAIRS.flatMap(([text, background]) => {
		const ratio = contrastRatio(tokens[text], tokens[background]);
		return ratio < TEXT_RATIO ? [{ text, background, ratio }] : [];
	});
}
