import { describe, expect, it } from 'vitest';
import { newGame } from '#lib/core/model/fixtures.test-support.ts';
import { publicTravellerTest } from './travellers-in-play.ts';
import { addTestGames, BAR_THE_DOORS } from '#lib/core/testing/games/index.ts';

addTestGames();

const characters = new Map([
	['gunslinger', { type: 'traveller' }],
	['imp', { type: 'demon' }]
]);

describe('publicTravellerTest', () => {
	it('shows the town a Clocktower Traveller, never a dealt character', () => {
		const isPublic = publicTravellerTest(newGame(8).session.game, characters);
		expect(isPublic({ characterId: 'gunslinger' })).toBe(true);
		expect(isPublic({ characterId: 'imp' })).toBe(false);
	});

	it('shows nothing in a game with no type that joins beyond the table (Werewolf)', () => {
		const game = newGame(8).session.game;
		const werewolf = {
			...game,
			script: {
				...game.script,
				meta: { ...game.script.meta, id: '_meta' as const, name: 'W', ruleset: BAR_THE_DOORS.id }
			}
		};
		expect(publicTravellerTest(werewolf, characters)({ characterId: 'gunslinger' })).toBe(false);
	});
});
