/**
 * Breaking madness (`madness` in a character's rules): the Storyteller may execute a player
 * the Stage Manager made mad who is not trying to seem the character chosen
 * (Stage Manager), and the Oddity who tries to seem an
 * Outsider; for the Finger Pointer, the 1st player,
 * the 2nd, both or neither might die, never a dead one
 * (Finger Pointer); for the Defence Counsel, the player a nominee chose
 * to speak for them might die.
 */
import { describe, expect, it } from 'vitest';
import type { Command } from '#lib/core/engine/index.ts';
import { testGameCharacters } from '#lib/core/testing/game-data.ts';
import { castGame, testCharacters as characters } from '#lib/core/model/fixtures.test-support.ts';
import { madnessOffer } from './madness.ts';

const remind =
	(i: number, characterId: string, label: string) =>
	(s: string[]): Command => ({
		type: 'AddReminder',
		seatId: s[i],
		reminder: { characterId, label }
	});
const dead =
	(i: number) =>
	(s: string[]): Command => ({ type: 'SetDead', seatId: s[i], dead: true, cause: 'execution' });

describe('breaking madness (madness)', () => {
	it('is the Defence Counsel, the Stage Manager, the Finger Pointer and the Oddity', () => {
		const mad = [...testGameCharacters().values()].filter((c) => c.rules?.madness).map((c) => c.id);
		expect(mad.sort()).toEqual(['defencecounsel', 'fingerpointer', 'oddity', 'stagemanager']);
	});

	it('offers to execute the player with the Stage Manager token, and no one else', () => {
		const { session, seats } = castGame(
			['stagemanager', 'cardcounter', 'pianoplayer', 'outlaw'],
			remind(1, 'stagemanager', 'Bluffing')
		);
		const game = session.game;
		expect(madnessOffer(game, 'stagemanager', seats[1], characters)).toEqual({
			characterId: 'stagemanager',
			seatId: seats[1],
			breaking: 'execution',
			dies: []
		});
		expect(madnessOffer(game, 'stagemanager', seats[2], characters)).toBeUndefined();
	});

	it('offers to execute the Oddity only while their ability works', () => {
		const sober = castGame(['oddity', 'cardcounter', 'outlaw']);
		expect(madnessOffer(sober.session.game, 'oddity', sober.seats[0], characters)?.breaking).toBe(
			'execution'
		);
		expect(madnessOffer(sober.session.game, 'oddity', sober.seats[1], characters)).toBeUndefined();
		const poisoned = castGame(
			['oddity', 'apothecary', 'outlaw'],
			remind(0, 'apothecary', 'Poisoned')
		);
		expect(
			madnessOffer(poisoned.session.game, 'oddity', poisoned.seats[0], characters)
		).toBeUndefined();
	});

	it('offers the Finger Pointer’s 1st and 2nd players to die, leaving out a dead one', () => {
		const both = castGame(
			['fingerpointer', 'cardcounter', 'pianoplayer', 'outlaw'],
			remind(1, 'fingerpointer', 'Bluffing'),
			remind(2, 'fingerpointer', '2nd')
		);
		expect(madnessOffer(both.session.game, 'fingerpointer', both.seats[1], characters)).toEqual({
			characterId: 'fingerpointer',
			seatId: both.seats[1],
			breaking: 'death',
			dies: [both.seats[1], both.seats[2]]
		});
		const deadSecond = castGame(
			['fingerpointer', 'cardcounter', 'pianoplayer', 'outlaw'],
			remind(1, 'fingerpointer', 'Bluffing'),
			remind(2, 'fingerpointer', '2nd'),
			dead(2)
		);
		expect(
			madnessOffer(deadSecond.session.game, 'fingerpointer', deadSecond.seats[1], characters)?.dies
		).toEqual([deadSecond.seats[1]]);
	});

	it('offers the player a nominee chose today to die, for the Defence Counsel', () => {
		const { game, seats } = castGame(
			['cardcounter', 'pianoplayer', 'deputy', 'outlaw'],
			{ type: 'AddRuleCharacter', characterId: 'defencecounsel' },
			(s) => ({ type: 'Nominate', nominator: s[0], nominee: s[1] })
		);
		const entryId = game.today.entries[0]!.entryId;
		const chose = castGame(
			['cardcounter', 'pianoplayer', 'deputy', 'outlaw'],
			{ type: 'AddRuleCharacter', characterId: 'defencecounsel' },
			(s) => ({ type: 'Nominate', nominator: s[0], nominee: s[1] }),
			(s) => ({ type: 'ChooseForNomination', entryId, chosen: s[2] })
		);
		// Nobody chose yet: no one is mad.
		expect(madnessOffer(game, 'defencecounsel', seats[2], characters)).toBeUndefined();
		expect(madnessOffer(chose.game, 'defencecounsel', chose.seats[2], characters)).toEqual({
			characterId: 'defencecounsel',
			seatId: chose.seats[2],
			breaking: 'death',
			dies: [chose.seats[2]]
		});
		expect(madnessOffer(chose.game, 'defencecounsel', chose.seats[1], characters)).toBeUndefined();
	});
});
