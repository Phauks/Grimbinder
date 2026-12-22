import { describe, expect, it } from 'vitest';
import { asWritten, fits, givesAway, saidIn, sameFirstName, tidyName } from './lib/questions.ts';

describe('the question generator', () => {
	it('leaves out a question that says its own answer', () => {
		expect(givesAway('Rottweiler', 'Rottweil')).toBe(true);
		expect(givesAway('Hershey Company', 'Milton S. Hershey')).toBe(true);
		expect(givesAway('Chihuahua', 'Karl Dobermann')).toBe(false);
		expect(givesAway('Lua', 'Moon')).toBe(false);
		expect(givesAway('Innsbruck', 'Inn')).toBe(true);
		expect(givesAway('Top Gun: Maverick', 'Top Gun 2')).toBe(true);
		expect(givesAway('The Killers', 'The Crystal')).toBe(false);
	});

	it('leaves out a stage name that keeps the first name, or shortens it', () => {
		expect(sameFirstName('Katy Perry', 'Katheryn Elizabeth Hudson')).toBe(true);
		expect(sameFirstName('Miley Cyrus', 'Destiny Hope Cyrus')).toBe(false);
	});

	it('keeps only answers short enough to read out, in Latin letters', () => {
		expect(fits('Ad astra per aspera')).toBe(true);
		expect(fits('Ua Mau ke Ea o ka ʻĀina i ka Pono')).toBe(false);
		expect(fits('自由の学風')).toBe(false);
		expect(fits('x'.repeat(61))).toBe(false);
	});

	it('writes an animal as its article does', () => {
		expect(asWritten('Lion', 'The lion is a cat. A lion roars. Lion Cub.')).toBe('lion');
		expect(asWritten('Arctic fox', 'The Arctic fox is white.')).toBe('Arctic fox');
	});

	it('says a name plainly', () => {
		expect(tidyName('Thomas Townshend, 1st Viscount Sydney')).toBe('Thomas Townshend');
		expect(tidyName('charcoal burner')).toBe('Charcoal burner');
		expect(tidyName('Pete (dog)')).toBe('Pete');
	});

	it('wants the linked article to say the answer, and where it speaks of the name', () => {
		const article = `The band formed in 1978. ${'They toured. '.repeat(40)} They were named after Doctor Durand-Durand, from the film Barbarella.`;
		expect(saidIn(article, 'Doctor Durand-Durand', true)).toBe(true);
		expect(saidIn(article, '1978')).toBe(true);
		expect(saidIn(article, '1978', true)).toBe(false);
		expect(saidIn(article, 'Shaolin')).toBe(false);
	});
});
