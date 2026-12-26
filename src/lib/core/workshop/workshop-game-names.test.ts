import { describe, expect, it } from 'vitest';
import { gameFileNames } from './workshop-game-names.ts';

describe('gameFileNames', () => {
	it('lists a game file’s id and its characters’ names', () => {
		expect(
			gameFileNames({ id: 'last-call', characters: [{ id: 'a', name: 'Barkeep' }, { id: 'b' }] })
		).toEqual({ game: 'last-call', characters: ['Barkeep'] });
	});

	it('has nothing for a game with no characters, or no game at all', () => {
		expect(gameFileNames({ id: 'wordy' })).toBeUndefined();
		expect(gameFileNames({ id: 'wordy', characters: [] })).toBeUndefined();
		expect(gameFileNames(['not a game'])).toBeUndefined();
	});

	it('keeps a name short', () => {
		const long = gameFileNames({ id: 'x', characters: [{ name: 'a'.repeat(500) }] });
		expect(long?.characters[0]).toHaveLength(60);
	});
});
