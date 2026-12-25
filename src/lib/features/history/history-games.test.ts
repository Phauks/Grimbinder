import { describe, expect, it } from 'vitest';
import { gameName, gamesPlayed, teamName } from './history-games.ts';
import { addTestGames, BAR_THE_DOORS } from '#lib/core/testing/games/index.ts';

describe('History by game', () => {
	it('counts each game played, most played first', () => {
		const records = [{ game: 'botc' }, { game: 'werewolf' }, { game: 'werewolf' }];
		expect(gamesPlayed(records)).toEqual([
			{ game: 'werewolf', games: 2 },
			{ game: 'botc', games: 1 }
		]);
	});

	it("names a game and its teams in that game's words", () => {
		// One that moved to the Workshop keeps its name; its teams need the game.
		expect(gameName('werewolf')).toBe('Werewolf');
		expect(teamName('werewolf', 'good')).toBe('good');
		expect(teamName('botc', 'evil')).toBe('Evil');
		// A game the app no longer plays reads as its ids.
		expect(gameName('gone')).toBe('gone');
		expect(teamName('gone', 'good')).toBe('good');
		addTestGames();
		expect(teamName(BAR_THE_DOORS.id, 'good')).toBe('Settlers');
	});
});
