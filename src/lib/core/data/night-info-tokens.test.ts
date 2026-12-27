/**
 * The info tokens each character's night text names, so its night step has them ready
 * (Trevor, 2026-10-19: the Rattlesnake Handler's step lacked "You are"). Reads Last Orders' characters.
 */
import { describe, expect, it } from 'vitest';
import { nightTextFor } from '#lib/core/rules/night/night-text.ts';
import { testGameData } from '#lib/core/testing/game-data.ts';
import { infoTokensNamedIn } from './info-tokens.ts';

const data = testGameData();

const NIGHTS = ['first', 'other'] as const;
const texts = data.characters.flatMap((character) =>
	NIGHTS.flatMap((night) => {
		const text = nightTextFor(character, night)?.text;
		return text ? [{ character, night, text }] : [];
	})
);
const named = (id: string, night: 'first' | 'other' = 'other') =>
	infoTokensNamedIn(texts.find((t) => t.character.id === id && t.night === night)?.text).map(
		(token) => token.id
	);

/** A word on a token that a night text names by its old name: the Understudy's "Bluffing". */
const OWN_WORDS = new Set(['mad']);

describe('info tokens named in night text', () => {
	it('finds the Rattlesnake Handler\'s "You are"', () => {
		expect(named('rattlesnakehandler')).toEqual(['you-are']);
		expect(named('rattlesnakehandler', 'first')).toEqual(['you-are']);
	});

	it('finds every card a step names, once each, in order', () => {
		expect(named('fogbank')).toEqual(['this-is-the-demon', 'these-are-your-minions']);
		expect(named('dentist')).toEqual(['selected-you', 'you-are']);
		expect(named('cattlebaron', 'first')).toEqual(['this-player-is']);
		expect(named('barkeep', 'first')).toEqual([]);
	});

	it("reads a card by the game's word for a type, or by the type's id", () => {
		const ids = (text: string) => infoTokensNamedIn(text).map((t) => t.id);
		expect(ids('Show *THIS IS THE BEAST*.')).toEqual(['this-is-the-demon']);
		expect(ids('Show *THIS IS THE DEMON*.')).toEqual(['this-is-the-demon']);
	});

	it('leaves no token in any night text unaccounted for', () => {
		// Every *WORD* is the character's own reminder, the death marker or an info token. A
		// new card in a character's text that we don't have fails here, so no step silently lacks it.
		const unknown = texts.flatMap(({ character, night, text }) => {
			const reminders = [...character.reminders, ...character.remindersGlobal].map((r) =>
				r.toLowerCase()
			);
			return [...text.matchAll(/\*([^*]+)\*/g)]
				.map((m) => m[1].toLowerCase())
				.filter(
					(word) =>
						word !== 'dead' &&
						!reminders.includes(word) &&
						!OWN_WORDS.has(word) &&
						infoTokensNamedIn(`*${word}*`).length === 0
				)
				.map((word) => `${character.id}:${night}: ${word}`);
		});
		expect(unknown).toEqual([]);
	});
});
