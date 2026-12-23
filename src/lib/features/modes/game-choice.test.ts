import { describe, expect, it } from 'vitest';
import { wordFileValue } from '#lib/core/modes/word-file.test-support.ts';
import { customGames } from './custom-games.svelte.ts';
import { needsNoStoryteller } from './game-choice.ts';

describe('games with no Storyteller', () => {
	it('are the ones the app runs, and the ones played on their own screen', () => {
		expect(needsNoStoryteller('werewolf')).toBe(true);
		customGames.add(wordFileValue());
		expect(needsNoStoryteller('own:odd-one')).toBe(true);
		customGames.remove('odd-one');
		expect(needsNoStoryteller('botc')).toBe(false);
		expect(needsNoStoryteller('mafia')).toBe(false);
	});
});
