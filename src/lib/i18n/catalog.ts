import type { TypeForm } from '#lib/core/data/ruleset/type-text.ts';
import type { en } from '#lib/i18n/messages/en.ts';

/**
 * Message catalogs and formatting. Pure TypeScript (no Svelte, no DOM), so the rules core can
 * describe text as a `Message` (a key plus its values) and leave the wording to the UI.
 */

/** Plural forms keyed by `Intl.PluralRules` category; `other` is always required. */
export type PluralForms = { readonly other: string } & {
	readonly [C in Intl.LDMLPluralRule]?: string;
};
export type MessageValue = string | PluralForms;
export type Catalog = Readonly<Record<string, MessageValue>>;

export type SourceCatalog = typeof en;
export type MessageKey = keyof SourceCatalog;

/** A translation of the source catalog; keys it leaves out fall back to English. */
export type Translation = { readonly [K in MessageKey]?: MessageValue };

type AnyPlaceholders<S> = S extends `${string}{${infer Name}}${infer Rest}`
	? Name | AnyPlaceholders<Rest>
	: never;
/**
 * The game's own words (its ruleset's `terms`), which any message may name: `{Host}` as the game
 * writes it ("Storyteller", "Moderator"), `{board}` starting lower case for mid-sentence. Filled
 * from the game on screen (`locale.terms`), never passed by the caller. `host` and `role` are
 * left to messages' own values (a browser's host, a seat's role). A character type is
 * `{demon_one}`, `{demon_many}`, `{demon_a}` (`type-text.ts`).
 */
export type GameTermName =
	| 'Host'
	| 'Town'
	| 'Elimination'
	| 'elimination'
	| 'Eliminate'
	| 'eliminate'
	| 'Eliminated'
	| 'eliminated'
	| 'Role'
	| 'Board'
	| 'board'
	| 'Override'
	| 'override'
	| 'Overrides'
	| 'overrides'
	| `${string}_${TypeForm}`;
type Placeholders<S> = Exclude<AnyPlaceholders<S>, GameTermName>;

type ValueOf<V> = V extends string ? V : V extends PluralForms ? V[keyof V] : never;

/** The values a message needs: one per `{placeholder}`, and a numeric `count` for plurals. */
export type MessageParams<K extends MessageKey> = SourceCatalog[K] extends string
	? { [P in Placeholders<SourceCatalog[K]>]: string | number }
	: { [P in Exclude<Placeholders<ValueOf<SourceCatalog[K]>>, 'count'>]: string | number } & {
			count: number;
		};

/** The trailing argument of `t()`: absent for messages without placeholders. */
export type ParamsArg<K extends MessageKey> = [keyof MessageParams<K>] extends [never]
	? []
	: [params: MessageParams<K>];

/** Keys of messages without placeholders, for tables of labels that `t(key)` reads. */
export type PlainMessageKey = {
	[K in MessageKey]: ParamsArg<K> extends [] ? K : never;
}[MessageKey];

/** Text described rather than written: what core returns where it used to return English. */
export type Message = {
	[K in MessageKey]: [keyof MessageParams<K>] extends [never]
		? { key: K }
		: { key: K; params: MessageParams<K> };
}[MessageKey];

const PLACEHOLDER = /\{(\w+)\}/g;
/** What stands before the first word of a text, or of a sentence or a part (after ·) in it. */
const OPENS_SENTENCE = /(?:^|[.!?·]\s+)$/;

/**
 * One of each formatter per locale: making an `Intl` formatter costs far more than using one,
 * and `t()` runs for every label each time a screen redraws (the Test room lagged on Trevor's
 * Pixel, 2026-10-31, with this the busiest code on the page).
 */
const pluralRules = new Map<string, Intl.PluralRules>();
const numberFormats = new Map<string, Intl.NumberFormat>();

function cached<T>(cache: Map<string, T>, locale: string, make: () => T): T {
	let value = cache.get(locale);
	if (!value) cache.set(locale, (value = make()));
	return value;
}

/**
 * Fills a message for a locale. Numbers are formatted for the locale; a name the params lack
 * comes from `terms` (the game's words), and an unknown name stays.
 */
export function formatMessage(
	value: MessageValue,
	params: Readonly<Record<string, string | number>>,
	locale: string,
	terms: Readonly<Partial<Record<GameTermName, string>>> = {}
): string {
	let text: string;
	if (typeof value === 'string') {
		text = value;
	} else {
		const count = Number(params.count);
		const category = cached(pluralRules, locale, () => new Intl.PluralRules(locale)).select(count);
		text = value[category] ?? value.other;
	}
	// Most messages have nothing to fill in.
	if (!text.includes('{')) return text;
	return text.replace(PLACEHOLDER, (whole, name: string, at: number) => {
		const param = params[name] ?? opening(terms[name as GameTermName], text.slice(0, at));
		if (param === undefined) return whole;
		if (typeof param !== 'number') return param;
		return cached(numberFormats, locale, () => new Intl.NumberFormat(locale)).format(param);
	});
}

/** A game's word, with a capital where it opens the text or a sentence ("host": "Host"). */
function opening(word: string | undefined, before: string): string | undefined {
	return word && OPENS_SENTENCE.test(before)
		? word.charAt(0).toLocaleUpperCase() + word.slice(1)
		: word;
}

export type Translate = <K extends MessageKey>(key: K, ...args: ParamsArg<K>) => string;

/** A `t()` for one locale, falling back to the source catalog key by key. */
export function createTranslator(
	locale: string,
	translation: Translation,
	source: SourceCatalog,
	terms: Readonly<Partial<Record<GameTermName, string>>> = {}
): Translate {
	return (key, ...args) => {
		const value = translation[key] ?? source[key];
		// A key from outside the type system (old saved data, a stale build): show the key.
		if (value === undefined) return key;
		return formatMessage(value, (args[0] ?? {}) as Record<string, string | number>, locale, terms);
	};
}
