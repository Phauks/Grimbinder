import { describe, expect, it } from 'vitest';
import { aiUse, answeredParts, helperParts, readAiChange, readAiParts } from './workshop-ai.ts';

describe('what an item says about AI', () => {
	it('tells no AI, AI that only added it, AI that made parts and nothing said apart', () => {
		expect(aiUse({ parts: [] })).toBe('none');
		expect(aiUse({ parts: ['words'] })).toBe('used');
		expect(aiUse({ parts: ['app'] })).toBe('app');
		expect(aiUse(undefined)).toBe('unknown');
	});

	it('reads the parts in one order, and refuses anything else', () => {
		expect(readAiParts(['rules', 'words'])).toEqual(['words', 'rules']);
		expect(readAiParts([])).toEqual([]);
		expect(readAiParts(['app'])).toEqual(['app']);
		for (const bad of [undefined, 'words', ['code'], ['words', 'words'], ['app', 'words'], [1]]) {
			expect(readAiParts(bad)).toBeUndefined();
		}
		expect(readAiChange({ parts: ['sounds'] })).toEqual(['sounds']);
		expect(readAiChange(['sounds'])).toBeUndefined();
	});

	it('finds what the Helper wrote wherever a file holds it', () => {
		const lamp = { id: 'lamp', ability: 'Each night, choose a player.' };
		const game = { kind: 'game', id: 'docks', game: {}, characters: [lamp] };
		expect(helperParts(game)).toEqual([]);
		expect(helperParts({ ...game, ai: true })).toEqual(['words', 'rules']);
		expect(helperParts({ ...game, characters: [lamp, { ...lamp, ai: true }] })).toEqual(['words']);
		expect(helperParts([{ id: '_meta' }, 'lamp', { ...lamp, rules: {}, ai: true }])).toEqual([
			'words',
			'rules'
		]);
		expect(helperParts({ ...lamp, ai: 'yes' })).toEqual([]);
		expect(helperParts(undefined)).toEqual([]);
	});

	it('is an answer once chosen, with a part when AI helped create it', () => {
		expect(answeredParts(undefined, ['words'])).toBeUndefined();
		expect(answeredParts('used', [])).toBeUndefined();
		expect(answeredParts('used', ['words'])).toEqual(['words']);
		expect(answeredParts('none', ['words'])).toEqual([]);
		expect(answeredParts('app', ['words'])).toEqual(['app']);
		expect(answeredParts('used', ['app'])).toBeUndefined();
		expect(answeredParts('used', ['app', 'words'])).toEqual(['words']);
	});
});
