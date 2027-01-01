/**
 * How a game was won, for End game and History. Rules sources:
 * - Glossary ("Demon", "Evil": the usual ends)
 * - Folk Hero (executed, its team loses)
 * - Jinxed Coin (flips the winner, not how it was won)
 * - Bungler and /Devil's Duel (decided by public choices the
 *   grimoire doesn't hold, so only End game can say)
 * - Gunfighter (a shot that hits the Demon kills it) and
 *   /Battering Ram (its kill never falls on a Demon)
 */
import { describe, expect, it } from 'vitest';
import type { Command } from '#lib/core/engine/index.ts';
import {
	castGame,
	plainGame,
	testCharacters as characters
} from '#lib/core/model/fixtures.test-support.ts';
import { detectedEndReason, endCharacters, killsDemon } from './end-reason.ts';
import { endReasonCharacter, isAlternateEnd, parseEndReason } from './saved-end-reason.ts';

const execute =
	(i: number) =>
	(s: string[]): Command => ({ type: 'Execute', seatId: s[i] });

const dead =
	(i: number, cause: string) =>
	(s: string[]): Command => ({ type: 'SetDead', seatId: s[i], dead: true, cause });

const TB = ['barkeep', 'cardcounter', 'pianoplayer', 'deputy', 'folkhero', 'apothecary', 'outlaw'];

describe('detectedEndReason', () => {
	it('names the usual end when the Demon dies', () => {
		const { session } = castGame(TB, execute(6));
		expect(detectedEndReason(session.game, characters, 'good')).toBe('demon-dead');
	});

	it('names the Gunfighter when its shot killed the Demon', () => {
		const { session } = castGame(TB, dead(6, 'gunfighter'));
		expect(detectedEndReason(session.game, characters, 'good')).toBe('character:gunfighter');
	});

	it('is the Storyteller’s call when the Demon died some other way', () => {
		const { session } = castGame(TB, dead(6, 'other'));
		expect(detectedEndReason(session.game, characters, 'good')).toBe('other');
	});

	it('names the character whose rule gave the winner', () => {
		const { session } = castGame(TB, execute(4));
		expect(detectedEndReason(session.game, characters, 'evil')).toBe('character:folkhero');
	});

	it('is the Storyteller’s call when no rule gave that winner', () => {
		const { session } = castGame(TB, execute(4));
		expect(detectedEndReason(session.game, characters, 'good')).toBe('other');
	});

	it('keeps the Folk Hero as the reason when the Jinxed Coin flips the winner', () => {
		const { session } = castGame(
			[...TB.slice(0, 3), 'jinxedcoin', 'folkhero', 'apothecary', 'outlaw'],
			execute(4)
		);
		expect(detectedEndReason(session.game, characters, 'good')).toBe('character:folkhero');
	});
});

describe('endCharacters', () => {
	it('lists those on the script or in a seat that can decide the game, checked ones first', () => {
		// The test script has the Folk Hero, the Saloon Owner and The Posse; the Bungler is only in a seat.
		const { session } = castGame(['bungler', 'cardcounter', 'folkhero', 'apothecary', 'outlaw']);
		// The Gunfighter's shot can kill the Demon.
		expect(endCharacters(session.game, characters)).toEqual([
			'saloonowner',
			'folkhero',
			'theposse',
			'bungler',
			'gunfighter'
		]);
	});

	// Carpetbagger: the Storyteller judges who was most
	// responsible for their team losing, so it is offered and never checked.
	it('offers the Carpetbagger in play as a reason', () => {
		const { session } = castGame(['carpetbagger', 'cardcounter', 'apothecary', 'outlaw']);
		expect(endCharacters(session.game, characters)).toContain('carpetbagger');
	});

	it('adds a saved reason that is no longer in play', () => {
		const { session } = castGame(TB);
		expect(endCharacters(session.game, characters, 'character:devilsduel')).toEqual([
			'saloonowner',
			'folkhero',
			'theposse',
			'gunfighter',
			'devilsduel'
		]);
	});
});

describe('killsDemon', () => {
	it('is an ability whose kill can fall on a Demon, not a Minion’s or Demon’s', () => {
		expect(killsDemon(plainGame(), 'gunfighter', characters)).toBe(true);
		expect(killsDemon(plainGame(), 'quickdraw', characters)).toBe(true);
		expect(killsDemon(plainGame(), 'batteringram', characters)).toBe(false);
		expect(killsDemon(plainGame(), 'hiredgun', characters)).toBe(false);
		expect(killsDemon(plainGame(), 'outlaw', characters)).toBe(false);
		expect(killsDemon(plainGame(), 'cardcounter', characters)).toBe(false);
	});
});

describe('end reasons', () => {
	it('counts only a character’s own win condition as an alternate end', () => {
		expect(isAlternateEnd('character:bungler')).toBe(true);
		expect(isAlternateEnd('demon-dead')).toBe(false);
		expect(isAlternateEnd('two-alive')).toBe(false);
		expect(isAlternateEnd('other')).toBe(false);
		expect(isAlternateEnd(undefined)).toBe(false);
		expect(endReasonCharacter('character:saloonowner')).toBe('saloonowner');
	});

	it('reads saved reasons, dropping unknown ones', () => {
		expect(parseEndReason('two-alive')).toBe('two-alive');
		expect(parseEndReason('character:bluffer')).toBe('character:bluffer');
		expect(parseEndReason('character:')).toBeUndefined();
		expect(parseEndReason('folkhero')).toBeUndefined();
		expect(parseEndReason(3)).toBeUndefined();
	});
});
