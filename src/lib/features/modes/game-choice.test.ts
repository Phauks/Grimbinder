import { describe, expect, it } from 'vitest';
import { needsNoStoryteller } from './game-choice.ts';

describe('games with no Storyteller', () => {
	it('are the ones the app runs, and the ones played on their own screen', () => {
		expect(needsNoStoryteller('ultimate-werewolf')).toBe(true);
		expect(needsNoStoryteller('fake-artist')).toBe(true);
		expect(needsNoStoryteller('botc')).toBe(false);
	});
});
