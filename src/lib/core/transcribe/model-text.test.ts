import { describe, expect, it } from 'vitest';
import { mostPieces, textOf, wholeWords, withNames } from './model-text.ts';

const pieces = ['<unk>', '<s>', '</s>', '▁I', '▁am', '▁the', '▁Che', 'f', '.', '<0xC3>', '<0xA9>'];

describe("the model's answer as text", () => {
	it('joins its pieces into words, without its start and end marks', () => {
		expect(textOf([1, 3, 4, 5, 6, 7, 8, 2], pieces)).toBe('I am the Chef.');
	});

	it('makes a letter its list lacks from its bytes', () => {
		expect(textOf([6, 9, 10], pieces)).toBe('Cheé');
	});

	it('is nothing for a cough', () => {
		expect(textOf([1, 2], pieces)).toBe('');
	});

	it('may be longer for a longer line', () => {
		expect(mostPieces(1)).toBe(15);
		expect(mostPieces(10)).toBe(73);
	});
});

describe('names put right', () => {
	const words = wholeWords(['▁I', '▁think', '▁the', '▁hunter', '▁is', '▁Joe', '▁vote', '▁no', 'x']);
	const names = ['Xiomara', 'Priya', 'Fortune Teller', 'Imp', 'Jo'];
	const fix = (text: string) => withNames(text, names, words);

	it('writes a misheard name as the game has it', () => {
		expect(fix('I think Ziomara is the Imp.')).toBe('I think Xiomara is the Imp.');
		expect(fix("I think Priyah's vote is no.")).toBe("I think Priya's vote is no.");
	});

	it('finds each word of a longer name', () => {
		expect(fix('the Forchune Teller')).toBe('the Fortune Teller');
	});

	it('leaves ordinary words, their endings, and short ones', () => {
		expect(fix('Joe votes, the hunters voted.')).toBe('Joe votes, the hunters voted.');
		expect(fix('So Al is on')).toBe('So Al is on');
	});

	it('leaves a word like no name', () => {
		expect(fix('I think Bartholomew is')).toBe('I think Bartholomew is');
	});
});
