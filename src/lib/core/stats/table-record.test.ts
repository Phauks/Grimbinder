import { describe, expect, it } from 'vitest';
import { historyStats } from './stats.ts';
import { tableRecord, type TableResult } from './table-record.ts';

const ids = { gameId: 'g1', createdAt: 1, endedAt: 2 };

const imposterCaught: TableResult = {
	game: 'imposter',
	winner: 'players',
	rounds: 0,
	seats: [
		{ name: 'Ana', role: 'imposter', roleName: 'Imposter', team: 'imposter', won: false },
		{ name: 'Ben', role: 'player', roleName: 'Player', team: 'players', won: true },
		{ name: 'Cy', role: 'player', roleName: 'Player', team: 'players', won: true }
	]
};

describe("a game played without a board, in History's records", () => {
	it('keeps each seat on its role and team, and who won', () => {
		const record = tableRecord(imposterCaught, ids);
		expect(record.game).toBe('imposter');
		expect(record.winner).toBe('players');
		expect(record.winners).toEqual(['1', '2']);
		expect(record.seats[0]).toMatchObject({
			playerName: 'Ana',
			start: { characterId: 'imposter/imposter', alignment: 'imposter' }
		});
		// A role is typed by its team, as the game has no character types.
		expect(record.characters['imposter/player']).toEqual({ name: 'Player', type: 'players' });
	});

	it('counts wins by seat, so a player can win alone or no one at all', () => {
		const insiderLost: TableResult = {
			game: 'insider',
			rounds: 0,
			seats: [
				{ name: 'Ana', role: 'insider', roleName: 'Insider', team: 'insider', won: false },
				{ name: 'Ben', role: 'master', roleName: 'Master', team: 'commons', won: false }
			]
		};
		const stats = historyStats([
			tableRecord(imposterCaught, ids),
			tableRecord(insiderLost, { ...ids, gameId: 'g2' })
		]);
		const ana = stats.players.find((p) => p.name === 'Ana');
		const ben = stats.players.find((p) => p.name === 'Ben');
		expect(ana).toMatchObject({ games: 2, decided: 2, wins: 0 });
		expect(ben).toMatchObject({ games: 2, decided: 2, wins: 1 });
		expect(stats.summary.wins).toMatchObject({ players: 1 });
		expect(stats.games.find((g) => g.game === 'insider')).toMatchObject({ games: 1, decided: 1 });
	});
});
