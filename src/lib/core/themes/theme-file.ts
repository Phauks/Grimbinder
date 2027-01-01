/**
 * A theme someone shares in the Workshop (Trevor, 2026-12-22, who picked "Themes first, styles
 * later"): its colours, and by name the app's own font, icon weight and button, tab and heading
 * styles (styles.ts). Only data: colours are six-digit hex and nothing else, so a theme can never
 * carry CSS, a link or code to run.
 *
 *     { "kind": "theme", "format": 1, "id": "harbour", "name": "Harbour",
 *       "colors": { "background": "#0c1a22", "text": "#e6eef0", … },
 *       "font": "andika", "icons": "ph-bold", "buttons": "pill",
 *       "book": { "look": "midnight", "cover": "#123a4c" } }
 *
 * Every colour in `THEME_COLORS` is named. A theme whose text can't be read is refused, before
 * it is published and when it is added.
 */
import { isObject } from '#lib/core/data/validate.ts';
import {
	BOOK_COLORS,
	DEFAULT_BOOK_LOOK,
	isBookLook,
	knownBookColors,
	type ThemeBook
} from './book-looks.ts';
import { bookClashes } from './book-styles.ts';
import {
	THEME_COLORS,
	themeClashes,
	type ThemeClash,
	type ThemeColorName,
	type ThemeColors
} from './theme-colors.ts';
import { STYLE_PARTS, type StylePart } from './styles.ts';

export const THEME_KIND = 'theme';
/** Bumped when the format changes incompatibly; a file in another format doesn't load. */
export const THEME_FORMAT = 1;
export const MAX_THEME_NAME = 60;
export const MAX_THEME_AUTHOR = 60;
export const MAX_THEME_ABOUT = 2000;

export interface ThemeFile extends Partial<Record<StylePart, string>> {
	kind: typeof THEME_KIND;
	format: typeof THEME_FORMAT;
	id: string;
	name: string;
	author?: string;
	about?: string;
	colors: ThemeColors;
	// Its styles too are names from the app's own lists; a build without one uses its default.
	/** One of the app's fonts, by its id; a build without it uses its own. */
	font?: string;
	/** One of the app's icon weights, by its id; a build without it uses its own. */
	icons?: string;
	/** The look of the book in a game and the leather round it (M241); people's own without one. */
	book?: ThemeBook;
}

/** Why a file isn't a theme this app can use. */
export type ThemeProblem =
	| 'not-theme'
	| 'other-format'
	| 'no-id'
	| 'no-name'
	| 'too-long'
	| 'bad-color'
	| 'bad-choice'
	| 'low-contrast';

export type ThemeRead =
	| { ok: true; theme: ThemeFile }
	/** `where`: the field; `clashes`: the pairs that can't be read, for `low-contrast`. */
	| { ok: false; problem: ThemeProblem; where?: string; clashes?: ThemeClash[] };

const ID = /^[a-z0-9][a-z0-9-]{0,59}$/;
const HEX = /^#[0-9a-f]{6}$/i;
const COLOR_NAMES = Object.keys(THEME_COLORS) as ThemeColorName[];

/** Whether parsed JSON says it is a theme (of any format), so Add can route it here. */
export function isThemeFile(json: unknown): boolean {
	return isObject(json) && json.kind === THEME_KIND;
}

/** What can't be read on a theme's book. */
export const clashesOf = (book: ThemeBook | undefined): ThemeClash[] =>
	book
		? bookClashes(isBookLook(book.look) ? book.look : DEFAULT_BOOK_LOOK, knownBookColors(book))
		: [];

/** A theme file, cleaned up (anything it doesn't know is left out), or what is wrong with it. */
export function readThemeFile(raw: unknown): ThemeRead {
	if (!isObject(raw) || raw.kind !== THEME_KIND) return { ok: false, problem: 'not-theme' };
	if (raw.format !== THEME_FORMAT) return { ok: false, problem: 'other-format' };
	if (typeof raw.id !== 'string' || !ID.test(raw.id)) return { ok: false, problem: 'no-id' };
	const name = typeof raw.name === 'string' ? raw.name.trim() : '';
	if (!name) return { ok: false, problem: 'no-name' };
	if (name.length > MAX_THEME_NAME) return { ok: false, problem: 'too-long', where: 'name' };
	const theme: ThemeFile = {
		kind: THEME_KIND,
		format: THEME_FORMAT,
		id: raw.id,
		name,
		colors: {} as ThemeColors
	};
	for (const [field, max] of [
		['author', MAX_THEME_AUTHOR],
		['about', MAX_THEME_ABOUT]
	] as const) {
		const value = raw[field];
		if (value === undefined) continue;
		if (typeof value !== 'string' || value.trim().length > max) {
			return { ok: false, problem: 'too-long', where: field };
		}
		if (value.trim()) theme[field] = value.trim();
	}
	const colors = isObject(raw.colors) ? raw.colors : {};
	for (const color of COLOR_NAMES) {
		const value = colors[color];
		if (typeof value !== 'string' || !HEX.test(value)) {
			return { ok: false, problem: 'bad-color', where: `colors.${color}` };
		}
		theme.colors[color] = value.toLowerCase();
	}
	for (const field of ['font', 'icons', ...STYLE_PARTS] as const) {
		const value = raw[field];
		if (value === undefined) continue;
		if (typeof value !== 'string' || !ID.test(value)) {
			return { ok: false, problem: 'bad-choice', where: field };
		}
		theme[field] = value;
	}
	if (raw.book !== undefined) {
		const book = isObject(raw.book) ? raw.book : {};
		if (book.look !== undefined && (typeof book.look !== 'string' || !ID.test(book.look)))
			return { ok: false, problem: 'bad-choice', where: 'book.look' };
		for (const color of BOOK_COLORS) {
			const value = book[color];
			if (value !== undefined && (typeof value !== 'string' || !HEX.test(value)))
				return { ok: false, problem: 'bad-color', where: `book.${color}` };
		}
		theme.book = { ...(book.look !== undefined && { look: book.look }), ...knownBookColors(book) };
	}
	const clashes = [...themeClashes(theme.colors), ...clashesOf(theme.book)];
	return clashes.length ? { ok: false, problem: 'low-contrast', clashes } : { ok: true, theme };
}
