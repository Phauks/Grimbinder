/** Reading the JSON of a Tabletop Simulator table, whatever is in it: every field is unchecked. */
import { driveFileId } from '../data/drive-file.ts';

export type Json = Record<string, unknown>;

export const isObject = (value: unknown): value is Json =>
	typeof value === 'object' && value !== null && !Array.isArray(value);
export const objects = (value: unknown): Json[] =>
	Array.isArray(value) ? value.filter(isObject) : [];
export const whole = (value: unknown, otherwise: number): number =>
	typeof value === 'number' && Number.isInteger(value) && value > 0 ? value : otherwise;

/**
 * The English one, or else the first, of what is written once for each language:
 * `{en}Map{it}Mappa` (https://www.tabletopsimulator.com/news/patch-notes/13).
 */
function inOneLanguage(value: string): string {
	if (!/^\s*\{[a-z]{2,3}(?:-[a-z0-9]{2,4})?\}/i.test(value)) return value;
	const each = [...value.matchAll(/\{([a-z]{2,3}(?:-[a-z0-9]{2,4})?)\}([^{]*)/gi)];
	const written = each.filter(([, , own]) => own.trim());
	const [, , own = ''] =
		written.find(([, code]) => code.toLowerCase() === 'en') ?? written[0] ?? [];
	return own;
}

/** Bags inside bags; nothing sensible is deeper. */
export const MAX_DEPTH = 32;

/** Its words without the colour and style marks it allows in them, such as [b] or [ff0000]. */
export function text(value: unknown): string {
	if (typeof value !== 'string') return '';
	return inOneLanguage(value)
		.replace(/\[(?:\/?(?:b|i|u|s|sub|sup)|[0-9a-f]{6}|-)\]/gi, '')
		.trim();
}

/** The host Steam moved its pictures from still stands in older tables; it no longer answers. */
const OLD_HOST = 'cloud-3.steamusercontent.com';
const NEW_HOST = 'steamusercontent-a.akamaihd.net';

/**
 * Where the same picture lets a browser read it: Google Drive, Dropbox and Imgur's pages send a
 * browser on without leave to (tried 2027-01-01). Google promises nothing of the Drive one.
 */
function readable(url: URL): string {
	const drive = driveFileId(url.href);
	// `=s0` is the picture as it was uploaded; without it Google sends a smaller one.
	if (drive) return `https://lh3.googleusercontent.com/d/${drive}=s0`;
	const site = url.hostname.replace(/^www\./, '');
	if (site === 'dropbox.com') url.hostname = 'dl.dropboxusercontent.com';
	// Without a file's name at the end it is a page, which has no picture at that address.
	if (site === 'imgur.com' && /^\/\w+\.\w+$/.test(url.pathname)) url.hostname = 'i.imgur.com';
	return url.href;
}

/** Where a file the table names is now, over https; nothing for one a browser can't open. */
function fileAt(value: unknown): URL | undefined {
	if (typeof value !== 'string') return undefined;
	// Tabletop Simulator marks a link it must fetch anew, and a back of its own for each card.
	const link = inOneLanguage(value.replace(/\{(?:verifycache|unique)\}/gi, '')).trim();
	if (!URL.canParse(link)) return undefined;
	const url = new URL(link);
	if (url.protocol !== 'https:' && url.protocol !== 'http:') return undefined;
	if (url.username || url.password) return undefined;
	if (url.hostname === OLD_HOST) url.hostname = NEW_HOST;
	url.protocol = 'https:';
	return url;
}

/** The https link of a file other than a picture, or nothing for one a browser can't open. */
export const fileLink = (value: unknown): string | undefined => fileAt(value)?.href;

/** The https link of a picture, or nothing for one a browser can't open. */
export function pictureLink(value: unknown): string | undefined {
	const url = fileAt(value);
	return url && readable(url);
}

export const CARDS = new Set(['Card', 'CardCustom']);
export const DECKS = new Set(['Deck', 'DeckCustom']);
