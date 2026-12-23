import { describe, expect, it } from 'vitest';
import { choiceName, mixesGames } from './choice-name.ts';

const parts = {
	scripts: [
		{ value: 'tb', label: 'Trouble Brewing' },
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
		expect(choiceName({ game: 'undercover', rules: [] }, parts, true)).toBe('Undercover');
	});

	it('reads as before on a ballot of one game', () => {
		const ballot = [
			{ game: 'botc', script: 'tb', rules: ['plus-one'] },
			{ game: 'botc', mode: 'sushi-buffet', rules: [] }
		];
		expect(mixesGames(ballot)).toBe(false);
		expect(ballot.map((c) => choiceName(c, parts, false))).toEqual([
			'Trouble Brewing · +1',
			'Sushi Buffet (Beta)'
		]);
	});

	it('names the game of a choice of only rules on a ballot of more than one game', () => {
		const ballot = [
			{ game: 'botc', script: 'tb', rules: ['plus-one'] },
			{ game: 'botc', mode: 'sushi-buffet', rules: [] },
			{ game: 'botc', rules: ['plus-one'] },
			{ game: 'werewolf', script: 'collection:classic-werewolf', rules: [] },
			{ game: 'mafia', rules: [] }
		];
		expect(mixesGames(ballot)).toBe(true);
		expect(ballot.map((c) => choiceName(c, parts, true))).toEqual([
			'Trouble Brewing · +1',
			'Sushi Buffet (Beta)',
			'Blood on the Clocktower · +1',
			'Classic Werewolf',
			'Mafia'
		]);
	});
});
