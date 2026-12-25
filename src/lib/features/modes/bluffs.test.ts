import { describe, expect, it } from 'vitest';
import { stampRevision } from '#lib/core/modes/kept-files.ts';
import { SPECIAL_RULES } from '#lib/core/testing/special-rules/index.ts';
import type { GameRule } from '#lib/core/model/game-rule.ts';
import { castGame, testCharacters } from '#lib/core/model/fixtures.test-support.ts';
import { gameBluffs } from './bluffs.ts';

const cast = [
	'barkeep',
	'cardcounter',
	'pianoplayer',
	'deputy',
	'hiredhand',
	'apothecary',
	'outlaw'
];

const rule = (id: string, count: number): GameRule =>
	stampRevision({
		...SPECIAL_RULES[0],
		id,
		name: id,
		setup: { bluffs: { count } },
		switches: undefined
	});

describe('how many bluffs a game’s Demon learns (Trevor, 2026-12-23)', () => {
	const { game } = castGame(cast).session;

	it('is the game’s own number, 3 in Clocktower', () => {
		expect(gameBluffs(game, testCharacters)).toBe(3);
	});

	it.each([0, 1, 2, 3])('is %i when a special rule says so', (count) => {
		expect(gameBluffs({ ...game, rules: [rule('few-bluffs', count)] }, testCharacters)).toBe(count);
	});

	it('is the earlier rule’s when two disagree', () => {
		const rules = [rule('two', 2), rule('one', 1)];
		expect(gameBluffs({ ...game, rules }, testCharacters)).toBe(2);
	});
});
