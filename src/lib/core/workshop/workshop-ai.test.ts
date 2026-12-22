import { describe, expect, it } from 'vitest';
import { aiUse, answeredParts, readAiChange, readAiParts } from './workshop-ai.ts';

describe('what an item says about AI', () => {
	it('is No AI used with no parts, AI used with some, and unknown when it says nothing', () => {
		expect(aiUse({ parts: [] })).toBe('none');
		expect(aiUse({ parts: ['words'] })).toBe('used');
		expect(aiUse(undefined)).toBe('unknown');
	});

	it('reads the parts in one order, and refuses anything else', () => {
		expect(readAiParts(['rules', 'words'])).toEqual(['words', 'rules']);
		expect(readAiParts([])).toEqual([]);
		for (const bad of [undefined, 'words', ['code'], ['words', 'words'], [1]]) {
			expect(readAiParts(bad)).toBeUndefined();
		}
		expect(readAiChange({ parts: ['sounds'] })).toEqual(['sounds']);
		expect(readAiChange(['sounds'])).toBeUndefined();
	});

	it('is an answer once No AI used is chosen, or AI used with a part', () => {
		expect(answeredParts(undefined, ['words'])).toBeUndefined();
		expect(answeredParts('used', [])).toBeUndefined();
		expect(answeredParts('used', ['words'])).toEqual(['words']);
		expect(answeredParts('none', ['words'])).toEqual([]);
	});
});
