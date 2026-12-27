/**
 * Game records and History stats. Rules sources:
 * - Drunk (the Drunk thinks they are a Townsfolk, so the
 *   record counts their true character)
 * - Right Hand (becomes the Demon mid-game, so starting
 *   and final characters differ)
 * - Traveller (Travellers are not counted as players)
 * - Folk Hero (executing the Folk Hero loses the game for good,
 *   an alternate win condition)
 * - Glossary, "Demon" and "Evil" (the usual ends: good
 *   wins when the Demon dies, evil when just 2 players live)
 */
import { MAIN_GAME } from '#lib/core/data/ruleset/main-game.ts';
import { describe, expect, it } from 'vitest';
import type { CharacterName } from '#lib/core/data/index.ts';
import { toSavedGame, type Command } from '#lib/core/engine/index.ts';
import type { SeatId } from '#lib/core/model/index.ts';
import { gameData, newGame, run } from '#lib/core/model/fixtures.test-support.ts';
import { deriveGameRecord } from './derive.ts';
import type { GameRecord } from './record.ts';
import { historyStats, playerCount, winRate } from './stats.ts';

const names = ['Ana', 'Ben', 'Cat', 'Dev', 'Eve', 'Fay'];

function playedGame() {
	const { session, ctx, seats } = newGame(names);
	const [ana, ben, cat, dev, eve, fay] = seats;
	const s = run(
		session,
		ctx,
		{ type: 'AssignCharacter', seatId: ana, characterId: 'outlaw' },
		{ type: 'AssignCharacter', seatId: ben, characterId: 'righthand' },
		{ type: 'AssignCharacter', seatId: cat, characterId: 'cardcounter' },
		{
			type: 'AddReminder',
			seatId: cat,
			reminder: { characterId: 'impostor', label: 'Is The Impostor' }
		},
		{ type: 'AssignCharacter', seatId: dev, characterId: 'gunfighter' },
		{ type: 'AssignCharacter', seatId: eve, characterId: 'pianoplayer' },
		{ type: 'AssignCharacter', seatId: fay, characterId: 'barkeep' },
		// Dawn of the first night.
		{ type: 'NewDay' },
		{ type: 'Nominate', nominator: dev, nominee: ana },
		{ type: 'Nominate', nominator: eve, nominee: ben },
		{ type: 'Execute', seatId: ana },
		{ type: 'NewDay' },
		// The Right Hand becomes the Outlaw; the Outlaw kills the Piano Player at night.
		{ type: 'AssignCharacter', seatId: ben, characterId: 'outlaw' },
		{ type: 'SetDead', seatId: eve, dead: true, cause: 'demon' },
		{ type: 'NewDay' }
	);
	return { saved: toSavedGame(s, Date.UTC(2026, 9, 16)), seats };
}

describe('deriveGameRecord', () => {
	it('records the script, winner, days and each day’s log', () => {
		const { saved, seats } = playedGame();
		const record = deriveGameRecord(saved, { endedAt: 5, winner: 'evil' }, gameData);
		expect(record.script).toEqual({ name: 'Test Brewing' });
		expect(record.game).toBe(MAIN_GAME.id);
		expect(record.winner).toBe('evil');
		expect(record.role).toBe('storyteller');
		expect(record.endedAt).toBe(5);
		expect(record.days).toBe(3);
		expect(record.dayLog).toEqual([
			{ day: 0, nominations: 0, executed: [], exiled: [] },
			{ day: 1, nominations: 2, executed: [seats[0]], exiled: [] },
			{ day: 2, nominations: 0, executed: [], exiled: [] },
			{ day: 3, nominations: 0, executed: [], exiled: [] }
		]);
	});

	it('takes starting characters at the first Dawn and final ones at the end', () => {
		const { saved } = playedGame();
		const record = deriveGameRecord(saved, { endedAt: 5 }, gameData);
		const ben = record.seats[1];
		expect(ben.playerName).toBe('Ben');
		expect(ben.start).toEqual({ characterId: 'righthand', alignment: 'evil' });
		expect(ben.end).toEqual({ characterId: 'outlaw', alignment: 'evil' });
	});

	it('counts the Drunk as the Drunk, not the Townsfolk they were shown', () => {
		const { saved } = playedGame();
		const record = deriveGameRecord(saved, { endedAt: 5 }, gameData);
		expect(record.seats[2].start?.characterId).toBe('impostor');
		expect(record.characters.impostor).toEqual({ name: 'Impostor', type: 'outsider' });
	});

	it('records deaths with their cause and day', () => {
		const { saved } = playedGame();
		const record = deriveGameRecord(saved, { endedAt: 5 }, gameData);
		expect(record.seats[0]).toMatchObject({ dead: true, deathCause: 'execution', diedOnDay: 1 });
		expect(record.seats[4]).toMatchObject({ dead: true, deathCause: 'demon', diedOnDay: 2 });
		expect(record.seats[3]).toMatchObject({ dead: false });
		expect(record.seats[3].diedOnDay).toBeUndefined();
	});

	it('records who ran the game, when a Storyteller was named', () => {
		const { session, ctx } = newGame(['Ana']);
		const named = run(session, ctx, { type: 'SetStorytellerName', name: 'Sam' });
		expect(deriveGameRecord(toSavedGame(named, 1), { endedAt: 2 }, gameData).storyteller).toBe(
			'Sam'
		);
		const record = deriveGameRecord(toSavedGame(session, 1), { endedAt: 2 }, gameData);
		expect(record).not.toHaveProperty('storyteller');
	});

	it('uses the final characters as starting ones when the first night never ended', () => {
		const { session, ctx, seats } = newGame(['Ana']);
		const s = run(session, ctx, {
			type: 'AssignCharacter',
			seatId: seats[0],
			characterId: 'outlaw'
		});
		const record = deriveGameRecord(toSavedGame(s, 1), { endedAt: 2 }, gameData);
		expect(record.days).toBe(0);
		expect(record.seats[0].start).toEqual({ characterId: 'outlaw', alignment: 'evil' });
		expect(record.winner).toBeUndefined();
	});
});

function fiveGame(...steps: ((seats: SeatId[]) => Command)[]) {
	const { session, ctx, seats } = newGame(names.slice(0, 5));
	const [ana, ben, cat, dev, eve] = seats;
	const s = run(
		session,
		ctx,
		{ type: 'AssignCharacter', seatId: ana, characterId: 'outlaw' },
		{ type: 'AssignCharacter', seatId: ben, characterId: 'folkhero' },
		{ type: 'AssignCharacter', seatId: cat, characterId: 'cardcounter' },
		{ type: 'AssignCharacter', seatId: dev, characterId: 'pianoplayer' },
		{ type: 'AssignCharacter', seatId: eve, characterId: 'barkeep' },
		{ type: 'NewDay' },
		...steps.map((step) => step(seats))
	);
	return toSavedGame(s, 1);
}

describe('deriveGameRecord: how the game was won', () => {
	it('records a usual end when the Demon is executed', () => {
		const saved = fiveGame((seats) => ({ type: 'Execute', seatId: seats[0] }));
		const r = deriveGameRecord(saved, { endedAt: 2, winner: 'good' }, gameData);
		expect(r.endReason).toBe('demon-dead');
	});

	it('records the Folk Hero as an alternate win condition', () => {
		const saved = fiveGame((seats) => ({ type: 'Execute', seatId: seats[1] }));
		const r = deriveGameRecord(saved, { endedAt: 2, winner: 'evil' }, gameData);
		expect(r.endReason).toBe('character:folkhero');
	});

	it('records the Storyteller’s call when no checked rule gave the winner', () => {
		const r = deriveGameRecord(fiveGame(), { endedAt: 2, winner: 'evil' }, gameData);
		expect(r.endReason).toBe('other');
		expect(deriveGameRecord(fiveGame(), { endedAt: 2 }, gameData).endReason).toBeUndefined();
	});

	it('keeps the reason End game saved over what the grimoire shows', () => {
		const ending = { endedAt: 2, winner: 'evil', reason: 'character:bungler' } as const;
		expect(deriveGameRecord(fiveGame(), ending, gameData).endReason).toBe('character:bungler');
	});

	it('notes when exactly 3 players were alive', () => {
		const kill =
			(i: number) =>
			(seats: SeatId[]): Command => ({
				type: 'SetDead',
				seatId: seats[i],
				dead: true,
				cause: 'demon'
			});
		expect(deriveGameRecord(fiveGame(kill(2)), { endedAt: 2 }, gameData).finalThree).toBe(false);
		expect(deriveGameRecord(fiveGame(kill(2), kill(3)), { endedAt: 2 }, gameData).finalThree).toBe(
			true
		);
	});
});

function record(overrides: Partial<GameRecord>): GameRecord {
	return {
		recordVersion: 1,
		gameId: 'g',
		game: MAIN_GAME.id,
		role: 'storyteller',
		createdAt: 0,
		endedAt: 0,
		script: { name: 'Trouble Brewing' },
		days: 3,
		finalThree: false,
		seats: [],
		ruleCharacters: [],
		dayLog: [],
		characters: {
			outlaw: { name: 'Outlaw' as CharacterName, type: 'demon' },
			cardcounter: { name: 'Card Counter' as CharacterName, type: 'townsfolk' },
			quickdraw: { name: 'Quick Draw' as CharacterName, type: 'traveller' }
		},
		...overrides
	};
}

describe('historyStats', () => {
	const a = record({
		gameId: 'a',
		endedAt: 2,
		winner: 'evil',
		endReason: 'two-alive',
		finalThree: true,
		days: 4,
		seats: [
			{
				seatId: '1',
				playerName: 'Ana',
				start: { characterId: 'outlaw', alignment: 'evil' },
				dead: false
			},
			{
				seatId: '2',
				playerName: 'Ben',
				start: { characterId: 'cardcounter', alignment: 'good' },
				dead: true
			},
			{
				seatId: '3',
				playerName: 'Cat',
				start: { characterId: 'quickdraw', alignment: 'good' },
				dead: false
			}
		]
	});
	const b = record({
		gameId: 'b',
		endedAt: 1,
		winner: 'good',
		endReason: 'character:saloonowner',
		days: 2,
		script: { name: 'Sects & Violets', author: 'TPI' },
		seats: [
			{
				seatId: '1',
				playerName: ' ana ',
				start: { characterId: 'cardcounter', alignment: 'good' },
				dead: false
			},
			{
				seatId: '2',
				playerName: 'Ben',
				start: { characterId: 'outlaw', alignment: 'evil' },
				dead: true
			}
		]
	});
	const c = record({ gameId: 'c', endedAt: 3, days: 3, finalThree: true, seats: [] });

	it('counts each game played, its wins, and the game each player played most', () => {
		const w = record({
			gameId: 'w',
			game: 'werewolf',
			endedAt: 4,
			winner: 'good',
			seats: [
				{ seatId: '1', playerName: 'Ben', start: { characterId: 'cardcounter' }, dead: false }
			]
		});
		const w2 = record({ ...w, gameId: 'w2', endedAt: 5, winner: undefined });
		const { games, players } = historyStats([a, b, c, w, w2]);
		expect(games).toEqual([
			{ game: 'werewolf', games: 2, wins: { good: 1, evil: 0 }, decided: 1, lastPlayed: 5 },
			{ game: MAIN_GAME.id, games: 3, wins: { good: 1, evil: 1 }, decided: 2, lastPlayed: 3 }
		]);
		expect(players.find((p) => p.name === 'Ana')?.mostPlayed).toBe(MAIN_GAME.id);
		// Ben: 2 of each; ties go to the most recent.
		expect(players.find((p) => p.name === 'Ben')?.mostPlayed).toBe('werewolf');
	});

	it('summarises games, wins by team, and average days and players', () => {
		const { summary } = historyStats([a, b, c]);
		expect(summary).toEqual({
			games: 3,
			wins: { good: 1, evil: 1 },
			alternateWins: 1,
			finalThree: { games: 2, wins: { good: 0, evil: 1 } },
			averageDays: 3,
			averagePlayers: (2 + 2 + 0) / 3
		});
		expect(historyStats([]).summary).toEqual({
			games: 0,
			wins: { good: 0, evil: 0 },
			alternateWins: 0,
			finalThree: { games: 0, wins: { good: 0, evil: 0 } }
		});
	});

	it('leaves Travellers out of the player count', () => {
		expect(playerCount(a)).toBe(2);
	});

	it('counts games and wins per script, telling scripts apart by name and author', () => {
		const { scripts } = historyStats([a, b, c]);
		expect(scripts.map((s) => [s.name, s.author, s.games, s.wins])).toEqual([
			['Trouble Brewing', undefined, 2, { good: 0, evil: 1 }],
			['Sects & Violets', 'TPI', 1, { good: 1, evil: 0 }]
		]);
		expect(scripts[0].lastPlayed).toBe(3);
		// Each script's games, most recent first, for the players' feedback kept per game.
		expect(scripts.map((s) => s.gameIds)).toEqual([['c', 'a'], ['b']]);
	});

	it('counts wins per starting character over decided games', () => {
		const { characters } = historyStats([a, b, c]);
		const outlaw = characters.find((x) => x.characterId === 'outlaw');
		const cardcounter = characters.find((x) => x.characterId === 'cardcounter');
		expect(outlaw).toMatchObject({ name: 'Outlaw', type: 'demon', games: 2, decided: 2, wins: 1 });
		expect(cardcounter).toMatchObject({ games: 2, decided: 2, wins: 1 });
	});

	it('matches players by name, ignoring case and spaces', () => {
		const { players } = historyStats([a, b]);
		const ana = players.find((p) => p.name === 'Ana');
		expect(ana).toEqual({
			name: 'Ana',
			games: 2,
			teams: { good: 1, evil: 1 },
			decided: 2,
			wins: 2,
			deaths: 0,
			mostPlayed: MAIN_GAME.id
		});
		expect(players.find((p) => p.name === 'Ben')).toMatchObject({ games: 2, wins: 0, deaths: 2 });
	});

	it('counts games per Storyteller by name, with unnamed games together', () => {
		const { storytellers } = historyStats([
			{ ...a, storyteller: 'Sam' },
			{ ...b, storyteller: ' sam ' },
			c
		]);
		expect(storytellers).toEqual([
			{ key: '', games: 1, wins: { good: 0, evil: 0 } },
			{ key: 'sam', name: 'Sam', games: 2, wins: { good: 1, evil: 1 } }
		]);
	});

	it('gives no win rate when nothing was decided', () => {
		expect(winRate(0, 0)).toBeUndefined();
		expect(winRate(1, 4)).toBe(0.25);
	});
});
