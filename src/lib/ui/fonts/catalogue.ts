/**
 * User-selectable fonts (06-visuals-and-ui-kit.md §5). All are SIL OFL 1.1, or Apache 2.0
 * where `licence` says so, and self-hosted through Fontsource, so they work offline: the first
 * six from the start, the others once used (`FONTS_ON_USE`, offline/cache-rules.ts). Each font's
 * CSS is a dynamic import: Vite emits it as its own chunk and only the fonts a device actually
 * uses are fetched. Which fonts there are, and which suit running text, is core/data/fonts.ts.
 */

import { FONT_IDS, FONT_USE, type FontId } from '#lib/core/data/fonts.ts';
import { reportError } from '#lib/features/errors/report.svelte.ts';

export interface FontInfo {
	id: FontId;
	family: string;
	/** Fallbacks used while the font loads or if it fails. */
	fallback: string;
	/** Weight used when this font sets short names and titles; only weights that ship are used. */
	displayWeight: 400 | 600 | 700;
	/** The heavier weight Bolder text sets those in, where the font ships one. */
	boldWeight?: 700;
	/** Shown under the font's name in the picker. */
	note?: string;
	/** Who made it, for Credits, from its licence file or its project's page. */
	by: string;
	/** Only when it isn't the SIL Open Font License 1.1. */
	licence?: string;
	load: () => Promise<unknown>;
}

const serif = "'Times New Roman', serif";
const sans = 'system-ui, sans-serif';

export const FONTS: Record<FontId, FontInfo> = {
	cinzel: {
		id: 'cinzel',
		family: 'Cinzel',
		fallback: serif,
		displayWeight: 600,
		by: 'The Cinzel Project Authors',
		// 900 too, so bold words on info cards are visibly heavier than the 600 text.
		load: () =>
			Promise.all([import('@fontsource/cinzel/600.css'), import('@fontsource/cinzel/900.css')])
	},
	'im-fell-english-sc': {
		id: 'im-fell-english-sc',
		family: 'IM Fell English SC',
		fallback: serif,
		displayWeight: 400,
		by: 'Igino Marini',
		load: () => import('@fontsource/im-fell-english-sc/400.css')
	},
	'eb-garamond': {
		id: 'eb-garamond',
		family: 'EB Garamond',
		fallback: serif,
		displayWeight: 600,
		by: 'The EB Garamond Project Authors',
		load: () =>
			Promise.all([
				import('@fontsource/eb-garamond/400.css'),
				import('@fontsource/eb-garamond/600.css'),
				import('@fontsource/eb-garamond/400-italic.css')
			])
	},
	inter: {
		id: 'inter',
		family: 'Inter',
		fallback: sans,
		displayWeight: 600,
		by: 'The Inter Project Authors',
		load: () =>
			Promise.all([import('@fontsource/inter/400.css'), import('@fontsource/inter/600.css')])
	},
	'atkinson-hyperlegible-next': {
		id: 'atkinson-hyperlegible-next',
		family: 'Atkinson Hyperlegible Next',
		fallback: sans,
		displayWeight: 600,
		boldWeight: 700,
		by: 'The Atkinson Hyperlegible Next Project Authors',
		// The default for every role: 700 for bold words in text, and italics for notes such as
		// "killed by the Demon", so neither is drawn by the browser.
		load: () =>
			Promise.all([
				import('@fontsource/atkinson-hyperlegible-next/400.css'),
				import('@fontsource/atkinson-hyperlegible-next/600.css'),
				import('@fontsource/atkinson-hyperlegible-next/700.css'),
				import('@fontsource/atkinson-hyperlegible-next/400-italic.css')
			])
	},
	lexend: {
		id: 'lexend',
		family: 'Lexend',
		fallback: sans,
		displayWeight: 600,
		by: 'The Lexend Project Authors',
		load: () =>
			Promise.all([import('@fontsource/lexend/400.css'), import('@fontsource/lexend/600.css')])
	},
	andika: {
		id: 'andika',
		family: 'Andika',
		fallback: sans,
		displayWeight: 400,
		boldWeight: 700,
		note: 'Clear letters for new readers',
		by: 'SIL International',
		load: () =>
			Promise.all([import('@fontsource/andika/400.css'), import('@fontsource/andika/700.css')])
	},
	opendyslexic: {
		id: 'opendyslexic',
		family: 'OpenDyslexic',
		fallback: sans,
		displayWeight: 400,
		boldWeight: 700,
		note: 'Heavy-bottomed letters some dyslexic readers like',
		by: 'Abbie Gonzalez',
		load: () =>
			Promise.all([
				import('@fontsource/opendyslexic/400.css'),
				import('@fontsource/opendyslexic/700.css')
			])
	},
	'comic-neue': {
		id: 'comic-neue',
		family: 'Comic Neue',
		fallback: sans,
		displayWeight: 400,
		boldWeight: 700,
		note: 'Handwritten, easy to read',
		by: 'The Comic Neue Project Authors',
		load: () =>
			Promise.all([
				import('@fontsource/comic-neue/400.css'),
				import('@fontsource/comic-neue/700.css')
			])
	},
	fraunces: {
		id: 'fraunces',
		family: 'Fraunces',
		fallback: serif,
		displayWeight: 600,
		note: 'Storybook',
		by: 'The Fraunces Project Authors',
		load: () =>
			Promise.all([import('@fontsource/fraunces/400.css'), import('@fontsource/fraunces/600.css')])
	},
	'special-elite': {
		id: 'special-elite',
		family: 'Special Elite',
		fallback: serif,
		displayWeight: 400,
		note: 'Typewriter',
		by: 'Astigmatic',
		licence: 'Apache License 2.0',
		load: () => import('@fontsource/special-elite/400.css')
	},
	creepster: {
		id: 'creepster',
		family: 'Creepster',
		fallback: serif,
		displayWeight: 400,
		note: 'Horror',
		by: 'Font Diner',
		load: () => import('@fontsource/creepster/400.css')
	},
	orbitron: {
		id: 'orbitron',
		family: 'Orbitron',
		fallback: sans,
		displayWeight: 600,
		note: 'Science fiction',
		by: 'The Orbitron Project Authors',
		load: () => import('@fontsource/orbitron/600.css')
	},
	caveat: {
		id: 'caveat',
		family: 'Caveat',
		fallback: sans,
		displayWeight: 600,
		note: 'Handwriting',
		by: 'The Caveat Project Authors',
		load: () => import('@fontsource/caveat/600.css')
	},
	'pirata-one': {
		id: 'pirata-one',
		family: 'Pirata One',
		fallback: serif,
		displayWeight: 400,
		note: 'Blackletter',
		by: 'Rodrigo Fuenzalida and Nicolas Massi',
		load: () => import('@fontsource/pirata-one/400.css')
	},
	'bebas-neue': {
		id: 'bebas-neue',
		family: 'Bebas Neue',
		fallback: sans,
		displayWeight: 400,
		note: 'Poster capitals',
		by: 'The Bebas Neue Project Authors',
		load: () => import('@fontsource/bebas-neue/400.css')
	},
	rye: {
		id: 'rye',
		family: 'Rye',
		fallback: serif,
		displayWeight: 400,
		note: 'Saloon sign',
		by: 'Sorkin Type Co',
		load: () => import('@fontsource/rye/400.css')
	},
	'josefin-sans': {
		id: 'josefin-sans',
		family: 'Josefin Sans',
		fallback: sans,
		displayWeight: 700,
		note: 'Sign capitals',
		by: 'The Josefin Sans Project Authors',
		load: () => import('@fontsource/josefin-sans/700.css')
	}
};

/**
 * The font roles: every piece of text in the app is set in exactly one of them, through the
 * role's CSS variable (`--font-<role>`). Short-text roles also get `--font-<role>-weight`.
 * Components use these variables (or component tokens built from them), never a font name.
 */
export const FONT_ROLES = [
	'heading',
	'character',
	'reminder',
	'ability',
	'player',
	'control',
	'body',
	'account'
] as const;
export type FontRole = (typeof FONT_ROLES)[number];

export interface FontRoleInfo {
	id: FontRole;
	/** Settings label: names the role. */
	label: string;
	/** Settings hint: exactly where the role shows. */
	description: string;
	/** Preview line in Settings. */
	sample: string;
	/** `short` roles set names and titles, so they also offer the display-only fonts. */
	length: 'short' | 'running';
}

export const FONT_ROLE_INFO: Record<FontRole, FontRoleInfo> = {
	heading: {
		id: 'heading',
		label: 'Headings',
		description: 'Page, section, dialog and sheet titles, and the app name in the menu.',
		sample: 'First night',
		length: 'short'
	},
	character: {
		id: 'character',
		label: 'Character names',
		description:
			'Character badges, character names on reference cards and tables, and night order steps such as Dusk.',
		sample: 'Barkeep · Outlaw',
		length: 'short'
	},
	reminder: {
		id: 'reminder',
		label: 'Reminder tokens',
		description: 'The words on reminder tokens, such as Poisoned.',
		sample: 'Poisoned · Is the Drunk',
		length: 'running'
	},
	ability: {
		id: 'ability',
		label: 'Ability and rules text',
		description:
			'Ability text, clashes, Storyteller night text and pre-day reminders, on reference cards and in the game.',
		sample: 'Each night, choose a player: they sleep until dawn.',
		length: 'running'
	},
	player: {
		id: 'player',
		label: 'Player names',
		description:
			'Seats on the board and in the nomination strip, and player names next to character badges.',
		sample: 'Alex · Sam · Jo',
		length: 'short'
	},
	control: {
		id: 'control',
		label: 'Buttons, tabs and labels',
		description:
			'Buttons, tabs, choices, switches, setting names, settings menu, field and table labels.',
		sample: 'Night order',
		length: 'short'
	},
	body: {
		id: 'body',
		label: 'Body text',
		description: 'Descriptions and hints, settings help, messages, notes, logs and night answers.',
		sample: 'Alex nominates Sam.',
		length: 'running'
	},
	// Plain by default in every theme, so what people type to sign in reads exactly
	// (Trevor, 2026-10-18: not Cinzel or a display font). Atkinson Hyperlegible Next, the
	// default, tells apart letters such as I, l and 1.
	account: {
		id: 'account',
		label: 'Sign-in and account details',
		description:
			'Email, password, code and username fields when signing in, your details on the Account page, and the Grim view password.',
		sample: 'alex@example.com',
		length: 'running'
	}
};

/** The CSS variable a role's font stack is written to. */
export const fontVariable = (role: FontRole) => `--font-${role}` as const;
/** The CSS variable a short role's weight is written to. */
export const fontWeightVariable = (role: FontRole) => `--font-${role}-weight` as const;

/** Fonts offered for a role: display-only fonts are left out of running-text roles. */
export function fontsFor(role: FontRole): FontInfo[] {
	const running = FONT_ROLE_INFO[role].length === 'running';
	return FONT_IDS.map((id) => FONTS[id]).filter((f) => !running || FONT_USE[f.id] === 'both');
}

export function isFontFor(role: FontRole, value: unknown): value is FontId {
	return fontsFor(role).some((f) => f.id === value);
}

export function fontStack(id: FontId): string {
	const font = FONTS[id];
	return `'${font.family}', ${font.fallback}`;
}

const loading = new Map<FontId, Promise<unknown>>();

/** Loads a font's CSS once; failures are forgotten so a later call can retry. */
export function loadFont(id: FontId): Promise<unknown> {
	let promise = loading.get(id);
	if (!promise) {
		promise = FONTS[id].load().catch((error) => {
			loading.delete(id);
			// The fallback font shows instead, so this is only logged.
			reportError(error, { area: 'settings', notify: false });
		});
		loading.set(id, promise);
	}
	return promise;
}

/**
 * The CSS variables that set these roles in these fonts: `--font-<role>`, and
 * `--font-<role>-weight` for the short-text roles.
 */
export function fontVariables(
	fonts: Partial<Record<FontRole, FontId>>,
	bold = false
): Record<`--${string}`, string> {
	const variables: Record<`--${string}`, string> = {};
	for (const role of FONT_ROLES) {
		const id = fonts[role];
		if (!id) continue;
		variables[fontVariable(role)] = fontStack(id);
		if (FONT_ROLE_INFO[role].length === 'short') {
			const { displayWeight, boldWeight } = FONTS[id];
			variables[fontWeightVariable(role)] = String(
				bold ? (boldWeight ?? displayWeight) : displayWeight
			);
		}
	}
	return variables;
}

/** Page and section titles' font; letters it lacks are in the headings' font. */
export function titleVariables(
	title: FontId,
	heading: FontId,
	bold = false
): Record<`--${string}`, string> {
	const { displayWeight, boldWeight } = FONTS[title];
	return {
		'--font-title':
			title === heading ? fontStack(title) : `'${FONTS[title].family}', ${fontStack(heading)}`,
		'--font-title-weight': String(bold ? (boldWeight ?? displayWeight) : displayWeight)
	};
}
