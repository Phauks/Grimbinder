import { describe, expect, it } from 'vitest';
import { testGameData } from '#lib/core/testing/game-data.ts';
import { characterNames, NO_CHARACTER_NAMES, type NamePiece } from './character-names.ts';

const names = characterNames(testGameData().characters);
const show = (pieces: NamePiece[]) =>
	pieces.map((p) => (p.kind === 'text' ? p.text : `{${p.id}}`)).join('');

describe('characterNames', () => {
	it('matches a two-word name as one character', () => {
		expect(show(names.split('Nod if the Card Reader chose the Demon.'))).toBe(
			'Nod if the {cardreader} chose the Demon.'
		);
	});

	it('matches whole words only, with their own capitals', () => {
		expect(show(names.split('Wake the Cattle Baron.'))).toBe('Wake the {cattlebaron}.');
		expect(show(names.split('Two Cattle Barons, seeking a cattle baron.'))).toBe(
			'Two Cattle Barons, seeking a cattle baron.'
		);
		expect(show(names.split('Seeking'))).toBe('Seeking');
	});

	it('matches a possessive but not a longer word', () => {
		expect(
			show(names.split("Show the Peeping Tom’s grimoire. Peeping Tom's turn. Spyglass."))
		).toBe("Show the {peepingtom}’s grimoire. {peepingtom}'s turn. Spyglass.");
	});

	it('prefers the longest name and leaves apostrophes alone', () => {
		expect(
			show(
				names.split(
					'The Judge’s Clerk, the Crooked Judge and the Taxidermist wake; Baby in the Basket too.'
				)
			)
		).toBe(
			'The Judge’s Clerk, the {crookedjudge} and the {taxidermist} wake; {babyinthebasket} too.'
		);
		expect(show(names.split('Shotgun Behind the Bar, not the Bookkeeper.'))).toBe(
			'{shotgunbehindthebar}, not the {bookkeeper}.'
		);
	});

	it('finds a character by its name in any case', () => {
		expect(names.byName('CATTLE BARON')).toBe('cattlebaron');
		expect(names.byName('card reader')).toBe('cardreader');
		expect(names.byName('Baby in the Basket')).toBe('babyinthebasket');
		expect(names.byName('Cattle Barons')).toBeUndefined();
	});

	it('leaves text alone without character data', () => {
		expect(NO_CHARACTER_NAMES.split('The Cattle Baron wakes.')).toEqual([
			{ kind: 'text', text: 'The Cattle Baron wakes.' }
		]);
	});
});
