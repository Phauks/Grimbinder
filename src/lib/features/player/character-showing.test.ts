import { describe, expect, it } from 'vitest';
import type { CharacterId } from '#lib/core/data/index.ts';
import { characterShowing } from './character-showing.ts';

const chef = { characterId: 'chef' as CharacterId };

describe('one showing of a player’s own character', () => {
	it('is none while they may not see it', () => {
		expect(characterShowing(undefined)).toBeUndefined();
		expect(characterShowing({})).toBeUndefined();
	});

	it('is another for Show characters pressed again, and for another character', () => {
		const first = characterShowing({ role: chef, roleUntil: 1 });
		expect(characterShowing({ role: { ...chef }, roleUntil: 1 })).toBe(first);
		expect(characterShowing({ role: chef, roleUntil: 2 })).not.toBe(first);
		expect(
			characterShowing({ role: { characterId: 'imp' as CharacterId }, roleUntil: 1 })
		).not.toBe(first);
	});
});
