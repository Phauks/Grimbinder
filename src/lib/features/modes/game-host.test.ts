import { describe, expect, it } from 'vitest';
import { gameHostBy } from './game-host.ts';
import { MAFIA, WEREWOLF } from '#lib/core/testing/games/index.ts';

describe('who can run a game', () => {
	it.each([
		['botc', 'person'],
		['ultimate-werewolf', 'either'],
		['crooked-council', 'app'],
		['dry-county', 'app'],
		['imposter', 'app']
	])('%s: %s', (id, by) => expect(gameHostBy(id)).toBe(by));

	it('asks a game file itself, and takes a game it does not know to need a person', () => {
		expect(gameHostBy(WEREWOLF)).toBe('either');
		expect(gameHostBy(MAFIA)).toBe('person');
		expect(gameHostBy('a-game-not-here')).toBe('person');
		expect(gameHostBy(undefined)).toBe('person');
	});
});
