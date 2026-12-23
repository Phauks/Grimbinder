import { expect, test } from 'vitest';
import { BOTC } from './botc.ts';
import { termWords } from './term-words.ts';
import { WEREWOLF } from '#lib/core/testing/games/index.ts';

test('each game’s words, as written and starting lower case for mid-sentence', () => {
	expect(termWords(BOTC)).toMatchObject({ Host: 'Storyteller', Elimination: 'Execution' });
	expect(termWords(WEREWOLF)).toMatchObject({
		Host: 'Moderator',
		elimination: 'lynch',
		Role: 'Card'
	});
});

test('an Interaction Override unless the game names it, as Clocktower names Jinxes', () => {
	expect(termWords(BOTC)).toMatchObject({ Override: 'Jinx', overrides: 'jinxes' });
	expect(termWords(WEREWOLF)).toMatchObject({
		Override: 'Interaction Override',
		Overrides: 'Interaction Overrides',
		overrides: 'interaction overrides'
	});
});
