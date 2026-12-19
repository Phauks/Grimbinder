import { describe, expect, it } from 'vitest';
import { STORYTELLER_HELP_KEYS } from '#lib/ui/assistance.test-support.ts';
import { GAME_ASSIST_KEYS } from '#lib/ui/assistance.ts';
import { STORYTELLER_GROUPS } from './storyteller-groups.ts';

describe('Storyteller settings groups', () => {
	it('list every Storyteller switch exactly once', () => {
		const grouped = Object.values(STORYTELLER_GROUPS).flat();
		expect([...grouped].sort()).toEqual([...STORYTELLER_HELP_KEYS].sort());
	});

	it("puts each game's own help in its tab, and the board's look in Board", () => {
		const { board, ...game } = STORYTELLER_GROUPS;
		expect(Object.values(game).flat().sort()).toEqual([...GAME_ASSIST_KEYS].sort());
		expect(board.some((key) => GAME_ASSIST_KEYS.includes(key))).toBe(false);
	});
});
