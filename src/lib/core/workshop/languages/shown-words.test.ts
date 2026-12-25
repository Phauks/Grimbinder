import { describe, expect, it } from 'vitest';
import type { Ruleset } from '#lib/core/data/ruleset/types.ts';
import type { Character } from '#lib/core/data/types.ts';
import { fingerprint, type ItemLanguages, type Words } from './item-languages.ts';
import {
	characterIn,
	gameScriptLanguages,
	metaIn,
	reminderIn,
	rulesetIn,
	wordsIn
} from './shown-words.ts';

const SEER: Character = {
	id: 'seer',
	name: 'Seer',
	type: 'townsfolk',
	ability: 'Each night, learn if a player is evil.',
	setup: false,
	reminders: ['Seen', 'Wrong'],
	remindersGlobal: ['Away'],
	otherNightReminder: 'The Seer points.',
	special: []
};
const word = (original: string, text: string) => ({ text, of: fingerprint(original) });
const ES: Words = {
	name: word('Village', 'Pueblo'),
	'file.seer.name': word('Seer', 'Vidente'),
	'file.seer.ability': word(SEER.ability, 'Cada noche, averigua si alguien es malvado.'),
	'file.seer.reminders.1': word('Wrong', 'Falso'),
	'file.seer.remindersGlobal.0': word('Away', 'Fuera'),
	'file._meta.bootlegger.1': word('No whispering.', 'Sin susurros.'),
	'file.game.terms.host': word('Moderator', 'Moderador'),
	'file.game.types.villager.many': word('Villagers', 'Aldeanos')
};
const LANGS: ItemLanguages = { original: 'en', words: { es: ES } };

describe('an item in the reader’s language', () => {
	it('translates what a character shows, and leaves its labels, id and own copy alone', () => {
		const before = structuredClone(SEER);
		const shown = characterIn(SEER, wordsIn(LANGS, 'es'));
		expect(shown).toEqual({
			...SEER,
			name: 'Vidente',
			ability: 'Cada noche, averigua si alguien es malvado.'
		});
		expect(SEER).toEqual(before);
	});

	it('shows the original in its own language, in one it isn’t in, and where the text changed', () => {
		expect(characterIn(SEER, wordsIn(LANGS, 'en'))).toBe(SEER);
		expect(characterIn(SEER, wordsIn(LANGS, 'fr'))).toBe(SEER);
		expect(characterIn(SEER, wordsIn(undefined, 'es'))).toBe(SEER);
		const changed = { ...SEER, ability: 'Once per game, learn a character.' };
		expect(characterIn(changed, ES).ability).toBe('Once per game, learn a character.');
	});

	it('finds a reminder by the label its author wrote', () => {
		expect(reminderIn(SEER, 'Wrong', ES)).toBe('Falso');
		expect(reminderIn(SEER, 'Away', ES)).toBe('Fuera');
		expect(reminderIn(SEER, 'Seen', ES)).toBe('Seen');
		expect(reminderIn(SEER, 'Someone else’s', ES)).toBe('Someone else’s');
		expect(reminderIn(SEER, 'Wrong', undefined)).toBe('Wrong');
	});

	it('translates a script’s name and rules, one by one', () => {
		const meta = { name: 'Village', author: 'Ada', bootlegger: ['Be kind.', 'No whispering.'] };
		expect(metaIn(meta, ES)).toEqual({
			name: 'Pueblo',
			author: 'Ada',
			bootlegger: ['Be kind.', 'Sin susurros.']
		});
		expect(metaIn(meta, undefined)).toBe(meta);
	});

	it('translates a game’s own words by the part they are in', () => {
		const game = {
			id: 'mine',
			terms: { host: 'Moderator' },
			types: [{ id: 'villager', one: 'Villager', many: 'Villagers' }]
		} as unknown as Ruleset;
		expect(rulesetIn(game, ES)).toEqual({
			id: 'mine',
			terms: { host: 'Moderador' },
			types: [{ id: 'villager', one: 'Villager', many: 'Aldeanos' }]
		});
	});

	it('gives a game’s script the words the game has for it', () => {
		const name = word('Village', 'Pueblo');
		const seer = word('Seer', 'Vidente');
		const host = word('Moderator', 'Moderador');
		const game: ItemLanguages = {
			original: 'en',
			words: {
				es: {
					name: word('My game', 'Mi juego'),
					'file.scripts.first.name': name,
					'file.scripts.second.name': word('City', 'Ciudad'),
					'file.characters.seer.name': seer,
					'file.game.terms.host': host
				},
				fr: { name: word('My game', 'Mon jeu') }
			}
		};
		expect(gameScriptLanguages(game, 'first')).toEqual({
			original: 'en',
			words: { es: { name, 'file.seer.name': seer, 'file.game.terms.host': host } }
		});
	});
});
