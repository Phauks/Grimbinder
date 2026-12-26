import { describe, expect, it } from 'vitest';
import type { GameFile } from '#lib/core/modes/types.ts';
import werewolf from '#lib/core/testing/games/werewolf.game.json';
import { tableFromGame, type TableWords } from './from-game.ts';

const words: TableWords = {
	about: 'Rules',
	players: 'Players',
	firstNight: 'First night',
	otherNights: 'Other nights',
	roles: 'Roles',
	playerCount: (n) => `${n} players`
};

const table = tableFromGame(
	werewolf as unknown as GameFile,
	{ back: 'back.png', face: (c) => `${c.id}.png`, reminder: (c, words) => `${c.id}-${words}.png` },
	words
);
const note = (title: string) => table.notes.find((n) => n.title === title)?.body ?? '';

describe('tableFromGame', () => {
	it('gives each character its pictures', () => {
		expect(table.characters.map((c) => [c.name, c.face])).toContainEqual([
			'Villager',
			'villager.png'
		]);
	});

	it('deals enough of a repeated card for the biggest table', () => {
		const copies = Object.fromEntries(table.characters.map((c) => [c.name, c.copies]));
		expect(copies.Villager).toBeGreaterThan(1);
		expect(copies.Seer).toBe(1);
	});

	it('says who is dealt at each number of players, in the game’s own words', () => {
		expect(note('Players').split('\n')[0]).toMatch(/^6 players: .*Villagers?.*Werewolves/);
	});

	it('keeps the rules and the night order in notebook tabs', () => {
		expect(note('Rules')).toContain('Werewolves');
		expect(note('First night')).toMatch(/^1\. /);
		expect(note('Roles')).toContain('Seer: ');
	});
});
