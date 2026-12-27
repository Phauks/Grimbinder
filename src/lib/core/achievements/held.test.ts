/**
 * Everything a seat held during a game counts (Trevor, 2026-10-27: a changed character or
 * alignment "should count as unlocking anything they touch"). Rules sources:
 * - Taxidermist (changes a player's character mid-game,
 *   here done by the Storyteller's own reassignment, as the grimoire records it)
 * - Alignment (a player's alignment can change while
 *   their character stays the same)
 * - Glossary, "Win" (a player wins when their team wins,
 *   whatever their character)
 */
import { MAIN_GAME } from '#lib/core/data/ruleset/main-game.ts';
import { describe, expect, it } from 'vitest';
import { toSavedGame } from '#lib/core/engine/index.ts';
import { gameData, newGame, run } from '#lib/core/model/fixtures.test-support.ts';
import { deriveGameRecord } from '#lib/core/stats/index.ts';
import { charactersOf, earned } from './engine.ts';
import { takenPart } from './taken-part.ts';
import type { Achievement, AchievementSet, TakenPart } from './types.ts';

const set = (...achievements: Achievement[]): AchievementSet => ({
	id: 'set',
	name: 'Set',
	game: MAIN_GAME.id,
	achievements
});

function playedGame() {
	const { session, ctx, seats } = newGame(['Ana', 'Ben', 'Cat', 'Dev', 'Eve', 'Fay']);
	const [ana, ben, cat, dev, eve, fay] = seats;
	const s = run(
		session,
		ctx,
		{ type: 'AssignCharacter', seatId: ana, characterId: 'outlaw' },
		{ type: 'AssignCharacter', seatId: ben, characterId: 'apothecary' },
		{ type: 'AssignCharacter', seatId: cat, characterId: 'cardcounter' },
		{ type: 'AssignCharacter', seatId: dev, characterId: 'pianoplayer' },
		{ type: 'AssignCharacter', seatId: eve, characterId: 'folkhero' },
		{ type: 'AssignCharacter', seatId: fay, characterId: 'barkeep' },
		{ type: 'NewDay' },
		// Cat is made the Deputy for a night, then the Card Counter again.
		{ type: 'AssignCharacter', seatId: cat, characterId: 'deputy' },
		{ type: 'NewDay' },
		{ type: 'AssignCharacter', seatId: cat, characterId: 'cardcounter' },
		// Dev turns evil, still the Piano Player.
		{ type: 'SetAlignment', seatId: dev, alignment: 'evil' },
		{ type: 'NewDay' }
	);
	const record = deriveGameRecord(toSavedGame(s, 1), { endedAt: 5, winner: 'evil' }, gameData);
	return { record, seats };
}

describe('characters and alignments held mid-game', () => {
	it('records a character the seat had only in the middle of the game', () => {
		const { record, seats } = playedGame();
		const cat = record.seats.find((seat) => seat.seatId === seats[2]);
		expect(cat?.start?.characterId).toBe('cardcounter');
		expect(cat?.end?.characterId).toBe('cardcounter');
		expect(cat?.held?.map((c) => c.characterId)).toEqual(['cardcounter', 'deputy', 'cardcounter']);
		expect(charactersOf(takenPart(record, seats[2]))).toEqual(['cardcounter', 'deputy']);
		// A seat that never changed keeps no list.
		expect(record.seats[0].held).toBeUndefined();
	});

	it('counts the middle character for "played as"', () => {
		const { record, seats } = playedGame();
		const cat: TakenPart = takenPart(record, seats[2]);
		const asMonk: Achievement = {
			id: 'as-monk',
			name: 'Deputy',
			check: { kind: 'playedAs', character: 'deputy' }
		};
		expect(earned(set(asMonk), [cat])).toHaveLength(1);
	});

	it('earns "changed alignment" and a win as a Townsfolk on the evil team', () => {
		const { record, seats } = playedGame();
		const dev: TakenPart = takenPart(record, seats[3]);
		const turned: Achievement = {
			id: 'turned',
			name: 'Turned',
			check: { kind: 'changed', what: 'alignment' }
		};
		const wonTownsfolk: Achievement = {
			id: 'won-townsfolk',
			name: 'Won as a Townsfolk',
			check: { kind: 'playedType', type: 'townsfolk', won: true }
		};
		expect(earned(set(turned, wonTownsfolk), [dev]).map((e) => e.id)).toEqual([
			'turned',
			'won-townsfolk'
		]);
		// Fay stayed a good Barkeep, so evil's win is not hers.
		const fay: TakenPart = takenPart(record, seats[5]);
		expect(earned(set(turned, wonTownsfolk), [fay])).toEqual([]);
	});
});
