import { expect, test } from 'vitest';
import { BOTC } from './botc.ts';
import { termWords } from './term-words.ts';
import { rulesetById } from './index.ts';

test('each game’s words, as written and starting lower case for mid-sentence', () => {
	expect(termWords(BOTC)).toMatchObject({ Host: 'Storyteller', Elimination: 'Execution' });
	const werewolf = rulesetById('werewolf');
	expect(werewolf && termWords(werewolf)).toMatchObject({
		Host: 'Moderator',
		elimination: 'lynch',
		Role: 'Card'
	});
});
