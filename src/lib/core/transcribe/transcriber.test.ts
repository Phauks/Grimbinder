import { describe, expect, it } from 'vitest';
import { cleanVocabulary, MAX_VOCABULARY, vocabularyPrompt } from './transcriber.ts';

describe('vocabulary', () => {
	it('keeps clean, unique words', () => {
		expect(cleanVocabulary(['  Empath ', 'Empath', 'Fortune  Teller', 3, ''])).toEqual([
			'Empath',
			'Fortune Teller'
		]);
	});

	it('drops overlong words and caps the list', () => {
		expect(cleanVocabulary(['x'.repeat(41)])).toEqual([]);
		const many = Array.from({ length: 500 }, (_, i) => `w${i}`);
		expect(cleanVocabulary(many)).toHaveLength(MAX_VOCABULARY);
		expect(cleanVocabulary('Empath')).toEqual([]);
	});

	it('becomes a plain list prompt, or none', () => {
		expect(vocabularyPrompt({ vocabulary: ['Chef', 'Imp'] })).toBe('Names: Chef, Imp.');
		expect(vocabularyPrompt({ vocabulary: [] })).toBeUndefined();
	});
});
