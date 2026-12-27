import { expect, test } from 'vitest';
import { MAIN_GAME } from './main-game.ts';
import { termWords } from './term-words.ts';
import { WEREWOLF } from '#lib/core/testing/games/index.ts';

test('each game’s words, as written and starting lower case for mid-sentence', () => {
	expect(termWords(MAIN_GAME)).toMatchObject({ Host: 'Storyteller', Elimination: 'Execution' });
	expect(termWords(WEREWOLF)).toMatchObject({
		Host: 'Moderator',
		elimination: 'lynch',
		Role: 'Card'
	});
});

test('an Interaction Override unless the game names it, as the main game names Clashes', () => {
	expect(termWords(MAIN_GAME)).toMatchObject({ Override: 'Clash', overrides: 'clashes' });
	expect(termWords(WEREWOLF)).toMatchObject({
		Override: 'Interaction Override',
		Overrides: 'Interaction Overrides',
		overrides: 'interaction overrides'
	});
});
