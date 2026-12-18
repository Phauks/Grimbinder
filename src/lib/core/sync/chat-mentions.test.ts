import { describe, expect, it } from 'vitest';
import { mentionChoices, mentionQuery, mentions, textRuns, withMention } from './chat-mentions.ts';

const people = [
	{ id: 'ann', name: 'Ann' },
	{ id: 'annlee', name: 'Ann Lee' },
	{ id: 'storyteller', name: 'Storyteller' }
];

describe('@mentions in a chat line', () => {
	it('finds whole names after an @, the longest name first, any case', () => {
		expect(textRuns('ask @ann lee and @Ann.', people)).toEqual([
			{ text: 'ask ' },
			{ text: '@ann lee', mention: 'annlee' },
			{ text: ' and ' },
			{ text: '@Ann', mention: 'ann' },
			{ text: '.' }
		]);
	});

	it('leaves an @ inside a word, a part of a name and an unknown name as words', () => {
		expect(textRuns('mail ann@ann.com, @Annie, @Bob', people)).toEqual([
			{ text: 'mail ann@ann.com, @Annie, @Bob' }
		]);
		expect(mentions('hi @Storyteller', people, 'storyteller')).toBe(true);
		expect(mentions('hi Storyteller', people, 'storyteller')).toBe(false);
	});

	it('offers the people whose names start with what follows the last @', () => {
		expect(mentionQuery('hi @An')).toBe('An');
		expect(mentionQuery('@')).toBe('');
		expect(mentionQuery('hi @Ann ')).toBeUndefined();
		expect(mentionQuery('mail a@b')).toBeUndefined();
		expect(mentionChoices(people, 'an').map((p) => p.id)).toEqual(['ann', 'annlee']);
		expect(withMention('hi @An', 'Ann Lee')).toBe('hi @Ann Lee ');
	});
});
