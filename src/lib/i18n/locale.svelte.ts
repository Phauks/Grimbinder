import { readStoredText, writeStoredText } from '#lib/ui/stored.ts';
import {
	createTranslator,
	type Message,
	type MessageKey,
	type ParamsArg,
	type SourceCatalog,
	type Translation
} from '#lib/i18n/catalog.ts';
import { TRANSLATIONS } from '#lib/i18n/catalogs.ts';
import {
	isLocaleId,
	localeInfo,
	matchLocale,
	SOURCE_LOCALE,
	type LocaleId
} from '#lib/i18n/locales.ts';
import '#lib/i18n/english-at-start.ts';
import { english, hasAllEnglish } from '#lib/i18n/english.ts';
import { MAIN_GAME } from '#lib/core/data/ruleset/main-game.ts';
import { termWords } from '#lib/core/data/ruleset/term-words.ts';
import { DATE_SHAPES, type DateShape } from '#lib/core/text/dates.ts';
import type { Ruleset } from '#lib/core/data/ruleset/types.ts';

export const LOCALE_KEY = 'grim-games:locale:v1';

/** Logged with a key whose words came late; the e2e tests of the deployed build look for it. */
const WORDING_MISSED = 'No module of this screen names this wording';

/** What the user picked: a locale, or "device" to follow the device's languages. */
export type LocaleChoice = LocaleId | 'device';

function readChoice(): LocaleChoice {
	const raw = readStoredText(LOCALE_KEY);
	return isLocaleId(raw) ? raw : 'device';
}

function writeChoice(choice: LocaleChoice): void {
	// Storage blocked: the choice still applies for this visit.
	writeStoredText(LOCALE_KEY, choice === 'device' ? undefined : choice);
}

function deviceLocale(): LocaleId {
	return matchLocale(globalThis.navigator?.languages ?? []);
}

async function loadTranslation(id: LocaleId): Promise<Translation> {
	if (id === SOURCE_LOCALE) return {};
	const loaders: Readonly<Record<string, (() => Promise<Translation>) | undefined>> = TRANSLATIONS;
	return (await loaders[id]?.()) ?? {};
}

/**
 * The interface language for this device. Per device, like the look-and-feel preferences,
 * and never synced to rooms: each phone in a live game reads in its own language.
 */
class LocaleStore {
	choice = $state<LocaleChoice>(readChoice());
	/** The locale whose catalog is loaded; stays on the old one while a new one downloads. */
	current = $state<LocaleId>(SOURCE_LOCALE);
	#translation = $state.raw<Translation>({});
	/** The words of the game on screen (`{Host}` and the rest), or Blood on the Clocktower's. */
	terms = $state.raw(termWords(MAIN_GAME));
	translate = $derived(
		createTranslator(this.current, this.#translation, english as SourceCatalog, this.terms)
	);

	/** Goes up once the rest of the wording is here, to draw again what waited for it. */
	#restArrived = $state(0);
	#restAsked = false;

	/**
	 * Whether `key`'s words are still to come: the build gives each module the words it names, and
	 * no module here names this one (one sent by another device, say). Loads the rest of them.
	 */
	awaits(key: string): boolean {
		if (key in english || hasAllEnglish()) return false;
		void this.#restArrived;
		if (!this.#restAsked) {
			this.#restAsked = true;
			import('#lib/i18n/rest-of-english.ts')
				.then((rest) => rest.loadRestOfEnglish())
				.then(
					() => void this.#restArrived++,
					// Offline before it was stored: the next one asks again.
					() => void (this.#restAsked = false)
				);
		}
		console.warn(`${WORDING_MISSED}: ${key}`);
		return true;
	}

	/** Fills every message's game words from this game (`useGameWords`). */
	useGame(ruleset: Ruleset): void {
		this.terms = termWords(ruleset);
	}

	/** Loads the chosen locale's catalog; call once at start-up. */
	async init(): Promise<void> {
		await this.#apply(this.choice === 'device' ? deviceLocale() : this.choice);
	}

	async set(choice: LocaleChoice): Promise<void> {
		this.choice = choice;
		writeChoice(choice);
		await this.#apply(choice === 'device' ? deviceLocale() : choice);
	}

	async #apply(id: LocaleId): Promise<void> {
		const translation = await loadTranslation(id);
		this.#translation = translation;
		this.current = id;
		const root = globalThis.document?.documentElement;
		if (root) {
			root.lang = id;
			root.dir = localeInfo(id).dir;
		}
	}
}

export const locale = new LocaleStore();

/** The interface text for a key in the current language; reactive in templates. */
export function t<K extends MessageKey>(key: K, ...args: ParamsArg<K>): string {
	return locale.awaits(key) ? '' : locale.translate(key, ...args);
}

/** Words for a `Message` returned by core. */
export function say(message: Message): string {
	// Read as one plain shape: asking `'params' in message` has TypeScript join the values of every
	// message in the app, which it refuses past about 12,500 of them.
	const { key, params = {} }: { key: MessageKey; params?: object } = message;
	if (locale.awaits(key)) return '';
	return (locale.translate as (key: MessageKey, params: object) => string)(key, params);
}

/** `Intl` formatters for the current language, for numbers, lists, dates and sorting. */
export const intl = {
	number: (value: number, options?: Intl.NumberFormatOptions) =>
		new Intl.NumberFormat(locale.current, options).format(value),
	list: (items: readonly string[], options?: Intl.ListFormatOptions) =>
		new Intl.ListFormat(locale.current, options).format(items),
	/** The same in its parts, so an item in it can be a link. */
	listParts: (items: readonly string[], options?: Intl.ListFormatOptions) =>
		new Intl.ListFormat(locale.current, options).formatToParts(items),
	/**
	 * A date in one of the app's shapes, "January 8, 2027" unless another is named. A time zone is
	 * given for a day that is the same day everywhere. Options of its own are for a rare shape, its
	 * month in full too (`grim/full-months`).
	 */
	date: (
		value: Date | number,
		shape: DateShape | Intl.DateTimeFormatOptions = 'day',
		timeZone?: string
	) =>
		new Intl.DateTimeFormat(locale.current, {
			...(typeof shape === 'string' ? DATE_SHAPES[shape] : shape),
			...(timeZone && { timeZone })
		}).format(value),
	relative: (value: number, unit: Intl.RelativeTimeFormatUnit) =>
		new Intl.RelativeTimeFormat(locale.current, { numeric: 'auto' }).format(value, unit),
	compare: (a: string, b: string) => a.localeCompare(b, locale.current),
	/** A country or region's name from its ISO code ("US" → "United States"); the code if unknown. */
	region: (code: string) => {
		try {
			return new Intl.DisplayNames(locale.current, { type: 'region' }).of(code) ?? code;
		} catch {
			return code;
		}
	}
};
