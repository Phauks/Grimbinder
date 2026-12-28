import { describe, expect, it } from 'vitest';
import type { PlayedGame } from '#lib/core/protocol/history/played-game.ts';
import { breakdown, playsOfPlayed, playsOfRecords } from './breakdown.ts';
import type { GameRecord } from './record.ts';

const played = (endedAt: number, more: Partial<PlayedGame> = {}): PlayedGame =>
	({
		playedVersion: 1,
		gameId: `g${endedAt}`,
		game: 'botc',
		script: 'First Round',
		endedAt,
		winner: 'good',
		me: { seatId: 's1', characterId: 'barkeep', alignment: 'good' },
		others: [
			{ name: 'Ben', team: 'good' },
			{ name: 'Cat', team: 'evil' }
		],
		...more
	}) as PlayedGame;

describe('a player’s own games', () => {
	const found = breakdown(
		playsOfPlayed([
			played(1),
			played(2, { winner: 'evil' as never }),
			played(3, {
				winner: undefined,
				others: [{ name: ' ben ' as never }, { name: 'Ben' as never }]
			})
		])
	);

	it('counts wins by team, character and script, leaving out undecided games', () => {
		expect(found.all).toEqual({ games: 3, decided: 2, wins: 1 });
		expect(found.teams.good).toEqual({ games: 3, decided: 2, wins: 1 });
		expect(found.characters).toMatchObject([{ characterId: 'barkeep', games: 3, wins: 1 }]);
		expect(found.scripts).toMatchObject([{ name: 'First Round', games: 3, decided: 2 }]);
	});

	it('matches others by name, once a game, and by team only where it is known', () => {
		expect(found.players).toEqual([
			{
				name: 'ben',
				games: 3,
				same: { games: 2, decided: 2, wins: 1 },
				other: { games: 0, decided: 0, wins: 0 }
			},
			{
				name: 'Cat',
				games: 2,
				same: { games: 0, decided: 0, wins: 0 },
				other: { games: 2, decided: 2, wins: 1 }
			}
		]);
	});
});

describe('a player in a Storyteller’s records', () => {
	const seat = (seatId: string, playerName: string, characterId: string, alignment: string) => ({
		seatId,
		playerName,
		start: { characterId, alignment },
		end: { characterId, alignment },
		dead: false
	});
	const record = {
		game: 'botc',
		endedAt: 1,
		script: { name: 'First Round' },
		winner: 'evil',
		characters: { outlaw: { name: 'Outlaw', type: 'minion' } },
		seats: [seat('a', 'Ana', 'outlaw', 'evil'), seat('b', 'Ben', 'barkeep', 'good')]
	} as unknown as GameRecord;

	it('reads their character, team and the others, and skips games without them', () => {
		expect(playsOfRecords([record], ' ana ')).toEqual([
			{
				game: 'botc',
				script: 'First Round',
				characterId: 'outlaw',
				characterName: 'Outlaw',
				team: 'evil',
				won: true,
				others: [{ name: 'Ben', team: 'good' }]
			}
		]);
		expect(playsOfRecords([record], 'Zed')).toEqual([]);
	});
});
