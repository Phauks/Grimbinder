import { describe, expect, it } from 'vitest';
import { outside } from '#lib/features/workshop/outside.svelte.ts';
import { choiceName, mixesGames } from './choice-name.ts';

const parts = {
	scripts: [
		{ value: 'tb', label: 'First Round' },
		{ value: 'collection:classic-werewolf', label: 'Classic Werewolf' }
	],
	modes: [{ value: 'sushi-buffet', label: 'Sushi Buffet (Beta)' }],
	rules: [{ value: 'plus-one', label: '+1' }]
};

// Trevor, 2026-12-17: "allow room vote to also vote on the kind of game, not just the
// specifics of a clocktower game".
describe('a room vote choice’s name', () => {
	it('is the game alone when the choice is only the game', () => {
		expect(choiceName({ game: 'werewolf', rules: [] }, parts, true)).toBe('Werewolf');
		expect(choiceName({ game: 'mafia', rules: [] }, parts, true)).toBe('Mafia');
	});

	it('reads as before on a ballot of one game', () => {
		const ballot = [
			{ game: 'botc', script: 'tb', rules: ['plus-one'] },
			{ game: 'botc', mode: 'sushi-buffet', rules: [] }
		];
		expect(mixesGames(ballot)).toBe(false);
		expect(ballot.map((c) => choiceName(c, parts, false))).toEqual([
			'First Round · +1',
			'Sushi Buffet (Beta)'
		]);
	});

	it('names the game of a choice of only rules on a ballot of more than one game', () => {
		outside.show({ games: [{ id: 'botc', name: 'Clocktower' }], sites: [] });
		const ballot = [
			{ game: 'botc', script: 'tb', rules: ['plus-one'] },
			{ game: 'botc', mode: 'sushi-buffet', rules: [] },
			{ game: 'botc', rules: ['plus-one'] },
			{ game: 'werewolf', script: 'collection:classic-werewolf', rules: [] },
			{ game: 'mafia', rules: [] }
		];
		expect(mixesGames(ballot)).toBe(true);
		expect(ballot.map((c) => choiceName(c, parts, true))).toEqual([
			'First Round · +1',
			'Sushi Buffet (Beta)',
			'Clocktower · +1',
			'Classic Werewolf',
			'Mafia'
		]);
	});
});
