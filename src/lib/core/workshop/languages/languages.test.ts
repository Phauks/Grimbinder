import { describe, expect, it } from 'vitest';
import {
	currentLanguages,
	fingerprint,
	helperTranslated,
	itemIn,
	LANGUAGES,
	isLanguage,
	listedLanguages,
	MAX_LANGUAGES,
	MAX_TRANSLATION,
	progress,
	readersLanguage,
	readItemLanguages,
	translationOf,
	withLanguage,
	withTranslation,
	withWords,
	type ItemLanguages
} from './item-languages.ts';
import { itemTexts } from './item-texts.ts';

const SEER = {
	id: 'seer',
	name: 'Seer',
	team: 'villager',
	ability: 'Each night, learn if a player is a Werewolf.',
	reminders: ['Seen', 'Wrong'],
	firstNightReminder: 'The Seer points at a player.',
	otherNight: 4
};
const SCRIPT = [
	{ id: '_meta', name: 'Moonlit Village', author: 'Ana', description: 'A short game.' },
	'villager',
	SEER
];
const item = { name: 'Moonlit Village', about: 'Seven quiet houses.', file: SCRIPT };
const texts = itemTexts('script', item);

const translated = (text: string, original: string, checked = true) => ({
	text,
	of: fingerprint(original),
	...(checked ? { checked: true as const } : {})
});
const LANGS: ItemLanguages = {
	original: 'en',
	words: {
		es: {
			name: translated('Aldea a la luz de la luna', item.name),
			'file.seer.ability': translated('Cada noche…', SEER.ability, false)
		}
	}
};

describe('itemTexts', () => {
	it('lists the item’s name and description, then what people read in its file', () => {
		expect(texts.map(({ place }) => place)).toEqual([
			'name',
			'about',
			'file._meta.description',
			'file.seer.name',
			'file.seer.ability',
			'file.seer.firstNightReminder',
			'file.seer.reminders.0',
			'file.seer.reminders.1'
		]);
	});

	it('says which part a text is in, and its number in a list', () => {
		expect(texts.at(-1)).toEqual({
			place: 'file.seer.reminders.1',
			part: 'seer',
			partName: 'Seer',
			field: 'reminders',
			number: 2,
			text: 'Wrong'
		});
		expect(texts[2]).toMatchObject({ part: '_meta', field: 'description' });
		expect(texts[2]).not.toHaveProperty('partName');
	});

	it('keeps a character’s place when the script’s order changes', () => {
		const moved = itemTexts('script', { ...item, file: [SCRIPT[0], SEER, 'villager'] });
		expect(moved).toEqual(texts);
	});

	it('finds a game’s own words', () => {
		const file = {
			id: 'mine',
			game: {
				terms: { host: 'Moderator', role: 'Card' },
				types: [
					{ id: 'villager', one: 'Villager', many: 'Villagers' },
					{ id: 'werewolf', one: 'Werewolf', many: 'Werewolves' }
				],
				alignments: [
					{ id: 'good', name: 'Village' },
					{ id: 'evil', name: 'Pack' }
				]
			},
			characters: [SEER]
		};
		const found = itemTexts('game', { name: 'Mine', about: '', file });
		expect(found.map(({ part, field, text }) => `${part} ${field} ${text}`)).toEqual([
			' name Mine',
			'game.terms host Moderator',
			'game.terms role Card',
			'game.types.villager one Villager',
			'game.types.villager many Villagers',
			'game.types.werewolf one Werewolf',
			'game.types.werewolf many Werewolves',
			// One text each, so the sides are one part together.
			'game.alignments name Village',
			'game.alignments name Pack',
			'characters.seer name Seer',
			`characters.seer ability ${SEER.ability}`,
			`characters.seer firstNightReminder ${SEER.firstNightReminder}`,
			'characters.seer reminders Seen',
			'characters.seer reminders Wrong'
		]);
	});

	it('asks once for the name of a character published under it, and keeps it when renamed', () => {
		const named = (name: string) => itemTexts('character', { name, about: '', file: SEER });
		const places = named(SEER.name).map(({ place, part }) => `${part}${place}`);
		expect(places.slice(0, 2)).toEqual(['name', 'file.ability']);
		expect(places.slice(-2)).toEqual(['file.reminders.0', 'file.reminders.1']);
		// Published as something else, the character in it is still translated.
		const words = { name: { text: 'Vidente', of: fingerprint(SEER.name), checked: true as const } };
		const inFile = named('My Seer').find(({ place }) => place === 'file.name');
		expect(inFile && translationOf(words, inFile)?.text).toBe('Vidente');
	});

	it('gives an item with no words in its file its name and description', () => {
		const file = { id: 'dusk', name: 'Dusk' };
		expect(itemTexts('theme', { name: 'Dusk', about: 'Dim.', file })).toHaveLength(2);
	});

	it('reads a broken file as having no words', () => {
		for (const file of [null, 'x', 4, [null, [], 3], { characters: 'no' }]) {
			expect(itemTexts('collection', { name: 'A', about: '', file })).toHaveLength(1);
			expect(itemTexts('script', { name: 'A', about: '', file })).toHaveLength(1);
		}
	});
});

describe('readItemLanguages', () => {
	it('reads what it wrote', () => {
		expect(readItemLanguages(JSON.parse(JSON.stringify(LANGS)))).toEqual(LANGS);
		expect(readItemLanguages({ original: 'es', words: {} })).toEqual({ original: 'es', words: {} });
	});

	it('refuses anything else', () => {
		const word = translated('x', 'y');
		const refused: unknown[] = [
			undefined,
			[],
			{ words: {} },
			{ original: 'English', words: {} },
			{ original: 'en' },
			{ original: 'en', words: { en: { name: word } } },
			{ original: 'en', words: { Spanish: { name: word } } },
			{ original: 'en', words: { es: [] } },
			{ original: 'en', words: { es: { name: 'x' } } },
			{ original: 'en', words: { es: { name: { ...word, text: ' ' } } } },
			{
				original: 'en',
				words: { es: { name: { ...word, text: 'x'.repeat(MAX_TRANSLATION + 1) } } }
			},
			{ original: 'en', words: { es: { name: { ...word, of: 'no' } } } },
			{ original: 'en', words: { es: { name: { ...word, checked: 'yes' } } } },
			{ original: 'en', words: { es: { 'a place': word } } },
			{
				original: 'en',
				words: Object.fromEntries(
					Array.from({ length: MAX_LANGUAGES + 1 }, (_, i) => [
						`a${String.fromCharCode(97 + (i % 26))}${String.fromCharCode(97 + Math.floor(i / 26))}`,
						{ name: word }
					])
				)
			}
		];
		for (const value of refused) expect(readItemLanguages(value)).toBeUndefined();
	});

	it('leaves out what it does not know', () => {
		const value = {
			original: 'en',
			words: { es: { name: { ...translated('x', 'y'), run: 'alert(1)' } } },
			more: true
		};
		expect(readItemLanguages(value)).toEqual({
			original: 'en',
			words: { es: { name: translated('x', 'y') } }
		});
	});

	it('offers languages it reads', () => {
		expect(LANGUAGES.every(isLanguage)).toBe(true);
		expect(LANGUAGES.length).toBeGreaterThan(MAX_LANGUAGES);
	});
});

describe('a translation and its original', () => {
	it('counts what is translated and checked', () => {
		expect(progress(LANGS.words.es, texts)).toEqual({ total: 8, translated: 2, checked: 1 });
		expect(progress(undefined, texts)).toEqual({ total: 8, translated: 0, checked: 0 });
	});

	it('no longer stands once the original changed', () => {
		const changed = itemTexts('script', { ...item, name: 'Moonlit Town' });
		expect(translationOf(LANGS.words.es, changed[0])).toBeUndefined();
		expect(translationOf(LANGS.words.es, texts[0])?.checked).toBe(true);
		expect(Object.keys(currentLanguages(LANGS, changed).words.es)).toEqual(['file.seer.ability']);
	});

	it('drops a language with nothing left', () => {
		const other = itemTexts('theme', { name: 'Other', about: '', file: {} });
		expect(currentLanguages(LANGS, other)).toEqual({ original: 'en', words: {} });
		expect(withWords(currentLanguages(LANGS, other))).toBeUndefined();
		expect(withWords(LANGS)).toBe(LANGS);
	});

	it('is set, changed and taken away, and a language with none goes', () => {
		const word = translated('Vidente', SEER.name);
		const one = withTranslation({ original: 'en', words: {} }, 'es', 'file.seer.name', word);
		expect(one).toEqual({ original: 'en', words: { es: { 'file.seer.name': word } } });
		expect(withTranslation(one, 'es', 'file.seer.name', undefined).words).toEqual({});
		expect(withLanguage(LANGS, 'es', {}).words).toEqual({});
	});

	it('is listed by the item’s name and description', () => {
		const listed = listedLanguages(LANGS, item);
		expect(listed).toEqual({
			original: 'en',
			others: { es: { name: 'Aldea a la luz de la luna' } }
		});
		const own = { name: item.name, about: item.about, languages: listed };
		expect(itemIn(own, 'es')).toEqual({ name: 'Aldea a la luz de la luna', about: item.about });
		expect(itemIn(own, 'en')).toEqual({ name: item.name, about: item.about });
		expect(itemIn(own, 'fr').name).toBe(item.name);
	});
});

describe('readersLanguage', () => {
	const offered = ['en', 'pt-BR', 'zh-Hans', 'zh-Hant'];
	it.each([
		[['pt-BR'], 'pt-BR'],
		[['pt-PT'], 'pt-BR'],
		[['pt'], 'pt-BR'],
		[['zh-TW'], 'zh-Hant'],
		[['zh-CN'], 'zh-Hans'],
		[['fr', 'en-GB'], 'en'],
		[['fr'], undefined],
		[['not a tag', 'en'], 'en'],
		[[], undefined]
	])('%j gets %s', (preferred, expected) => {
		expect(readersLanguage(offered, preferred)).toBe(expected);
	});
});

it('remembers which words the Helper wrote, checked or not', () => {
	const words = (more: object) => ({
		original: 'en',
		words: { es: { name: { text: 'Vidente', of: fingerprint('Seer'), ...more } } }
	});
	for (const more of [{ helper: true }, { checked: true, helper: true }]) {
		expect(readItemLanguages(words(more))).toEqual(words(more));
		expect(helperTranslated(readItemLanguages(words(more))!)).toBe(true);
	}
	expect(helperTranslated(readItemLanguages(words({ checked: true }))!)).toBe(false);
	expect(readItemLanguages(words({ helper: 'yes' }))).toBeUndefined();
});
