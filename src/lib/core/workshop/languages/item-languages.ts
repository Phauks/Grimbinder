/**
 * A Workshop item in several languages (Trevor, 2026-12-23): the language it is written in, and
 * its words in others, kept beside its file as its tests are and never part of it. Each
 * translation remembers the text it was made from (`of`), so one whose original has changed since
 * is asked about again and never shown as the item's words.
 */
import { isObject } from '#lib/core/data/validate.ts';
import type { ItemText } from './item-texts.ts';

/** One text in another language. */
export interface Translation {
	text: string;
	/** The fingerprint of the original it translates (`fingerprint`). */
	of: string;
	/** A person wrote it, or read it and said it is right. */
	checked?: true;
	/** The Helper wrote it, which Publish says of the item; still so once a person has checked it. */
	helper?: true;
}

/** One language's words, by the place of the text each translates (`ItemText.place`). */
export type Words = Readonly<Record<string, Translation>>;

export interface ItemLanguages {
	/** The language the item itself is written in. */
	original: string;
	/** Its words in other languages, by language. */
	words: Readonly<Record<string, Words>>;
}

/** What a Workshop item's row says of its languages, so Search and its page need no file. */
export interface ListedLanguages {
	original: string;
	/** The other languages, each with the item's name and description in it, when translated. */
	others: Readonly<Record<string, { name?: string; about?: string }>>;
}

/** The languages offered, as BCP 47 tags; a file may name any other. */
export const LANGUAGES = [
	'ar',
	'bg',
	'ca',
	'cs',
	'da',
	'de',
	'el',
	'en',
	'es',
	'et',
	'fa',
	'fi',
	'fr',
	'he',
	'hi',
	'hr',
	'hu',
	'id',
	'it',
	'ja',
	'ko',
	'lt',
	'lv',
	'ms',
	'nb',
	'nl',
	'pl',
	'pt-BR',
	'pt-PT',
	'ro',
	'ru',
	'sk',
	'sl',
	'sr',
	'sv',
	'th',
	'tr',
	'uk',
	'vi',
	'zh-Hans',
	'zh-Hant'
] as const;

/** What an item is taken to be written in until its author says otherwise. */
export const DEFAULT_LANGUAGE = 'en';
export const MAX_LANGUAGES = 30;
/** The longest one translation may be, in characters: the longest text and some room. */
export const MAX_TRANSLATION = 6000;
/** The most translated texts one language may hold. */
const MAX_WORDS = 5000;
/** The most room an item's languages may take, in characters of JSON. */
export const MAX_ITEM_LANGUAGES = 1_000_000;

const TAG = /^[a-z]{2,3}(-[A-Z][a-z]{3})?(-([A-Z]{2}|\d{3}))?$/;
const PLACE = /^[^\s]{1,200}$/;
const FINGERPRINT = /^[0-9a-f]{8}$/;

export const isLanguage = (value: unknown): value is string =>
	typeof value === 'string' && TAG.test(value);

/** A short mark of a text, the same for the same text (FNV-1a): not a safety check. */
export function fingerprint(text: string): string {
	let hash = 0x811c9dc5;
	for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193);
	return (hash >>> 0).toString(16).padStart(8, '0');
}

function readWords(value: unknown): Words | undefined {
	if (!isObject(value)) return undefined;
	const entries = Object.entries(value);
	if (entries.length > MAX_WORDS) return undefined;
	const words: Record<string, Translation> = {};
	for (const [place, raw] of entries) {
		if (!PLACE.test(place) || place === '__proto__' || !isObject(raw)) return undefined;
		const { text, of, checked, helper } = raw;
		if (typeof text !== 'string' || !text.trim() || text.length > MAX_TRANSLATION) return undefined;
		if (typeof of !== 'string' || !FINGERPRINT.test(of)) return undefined;
		if (checked !== undefined && checked !== true) return undefined;
		if (helper !== undefined && helper !== true) return undefined;
		words[place] = { text, of, ...(checked ? { checked } : {}), ...(helper ? { helper } : {}) };
	}
	return words;
}

/** An item's languages from a request, a download or this device; undefined when any part is wrong. */
export function readItemLanguages(value: unknown): ItemLanguages | undefined {
	if (!isObject(value) || !isLanguage(value.original) || !isObject(value.words)) return undefined;
	const entries = Object.entries(value.words);
	if (entries.length > MAX_LANGUAGES) return undefined;
	const words: Record<string, Words> = {};
	for (const [language, raw] of entries) {
		const read = readWords(raw);
		if (!read || !isLanguage(language) || language === value.original) return undefined;
		words[language] = read;
	}
	const languages = { original: value.original, words };
	return JSON.stringify(languages).length > MAX_ITEM_LANGUAGES ? undefined : languages;
}

/**
 * A text's translation while it still translates that text; undefined once the text changed. A
 * character's own name in its file (`file.name`) is the item's, so it takes that translation.
 */
export function translationOf(
	words: Words | undefined,
	{ place, text }: Pick<ItemText, 'place' | 'text'>
): Translation | undefined {
	if (!words) return undefined;
	const of = fingerprint(text);
	return [place, place.replace(/^file\./, '')]
		.filter((at) => Object.hasOwn(words, at))
		.map((at) => words[at])
		.find((found) => found.of === of);
}

/** How far one language is: the item's texts, those translated and those a person checked. */
export interface Progress {
	total: number;
	translated: number;
	checked: number;
}

export function progress(words: Words | undefined, texts: readonly ItemText[]): Progress {
	const found = texts.flatMap((text) => translationOf(words, text) ?? []);
	return {
		total: texts.length,
		translated: found.length,
		checked: found.filter(({ checked }) => checked).length
	};
}

/** `languages` with `place`'s translation set, or taken away; one left with no words is gone. */
export function withTranslation(
	languages: ItemLanguages,
	language: string,
	place: string,
	translation: Translation | undefined
): ItemLanguages {
	const words = { ...languages.words[language] };
	if (translation) words[place] = translation;
	else delete words[place];
	return withLanguage(languages, language, words);
}

/** `languages` with one language's words replaced; with none, without that language. */
export function withLanguage(
	{ original, words }: ItemLanguages,
	language: string,
	next: Words
): ItemLanguages {
	const all = { ...words, [language]: next };
	if (!Object.keys(next).length) delete all[language];
	return { original, words: all };
}

/** The languages as they are published: only words that translate the item as it is now. */
export function currentLanguages(
	languages: ItemLanguages,
	texts: readonly ItemText[]
): ItemLanguages {
	const words = Object.entries(languages.words).flatMap(([language, all]) => {
		const kept = texts.flatMap((text) => {
			const found = translationOf(all, text);
			return found ? [[text.place, found] as const] : [];
		});
		return kept.length ? [[language, Object.fromEntries(kept)] as const] : [];
	});
	return { original: languages.original, words: Object.fromEntries(words) };
}

/** The languages when they hold any translation, as a version's file and checksum carry them. */
export function withWords(languages: ItemLanguages | undefined): ItemLanguages | undefined {
	return languages && Object.keys(languages.words).length ? languages : undefined;
}

/** Whether the Helper wrote any of it, so its item can't say no AI was used. */
export const helperTranslated = ({ words }: ItemLanguages): boolean =>
	Object.values(words).some((all) => Object.values(all).some(({ helper }) => helper));

/** What an item's row keeps of its languages. */
export function listedLanguages(
	languages: ItemLanguages,
	item: { name: string; about: string }
): ListedLanguages {
	const own = (words: Words, field: 'name' | 'about') =>
		translationOf(words, { place: field, text: item[field] })?.text;
	return {
		original: languages.original,
		others: Object.fromEntries(
			Object.entries(languages.words).map(([language, words]) => {
				const name = own(words, 'name');
				const about = own(words, 'about');
				return [language, { ...(name ? { name } : {}), ...(about ? { about } : {}) }];
			})
		)
	};
}

/** Every language an item is in, its own first. */
export const languagesOf = (listed: ListedLanguages): string[] => [
	listed.original,
	...Object.keys(listed.others)
];

/** A tag's language, and the script it is written in: `zh-TW` is `zh` in `Hant`. */
function writing(tag: string): { language: string; script?: string } {
	try {
		const { language, script } = new Intl.Locale(tag).maximize();
		return { language, script };
	} catch {
		// A device's odd tag matches nothing.
		return { language: '' };
	}
}

/** Which way a language is written. */
export const directionOf = (tag: string): 'ltr' | 'rtl' =>
	['Arab', 'Hebr'].includes(writing(tag).script ?? '') ? 'rtl' : 'ltr';

/**
 * The language of `offered` a reader gets: the first they prefer that is there, matched whole,
 * then in the same script (`zh-TW` finds `zh-Hant`), then by the language alone (`pt` finds
 * `pt-BR`); undefined when none is.
 */
export function readersLanguage(
	offered: readonly string[],
	preferred: readonly string[]
): string | undefined {
	for (const want of preferred) {
		const { language, script } = writing(want);
		const same = offered.filter((tag) => writing(tag).language === language);
		const found =
			same.find((tag) => tag.toLowerCase() === want.toLowerCase()) ??
			same.find((tag) => writing(tag).script === script) ??
			same[0];
		if (found) return found;
	}
	return undefined;
}

/** An item's name and description in `language`; its own words where that language has none. */
export function itemIn(
	item: { name: string; about: string; languages?: ListedLanguages },
	language: string | undefined
): { name: string; about: string } {
	const others = item.languages?.others;
	const words = language && others && Object.hasOwn(others, language) ? others[language] : {};
	return { name: words.name ?? item.name, about: words.about ?? item.about };
}
