import { describe, expect, it } from 'vitest';
import { WEREWOLF } from '#lib/core/data/ruleset/werewolf.ts';
import { gameHostBy } from './game-host.ts';

describe('who can run a game', () => {
	it.each([
		['botc', 'person'],
		['mafia', 'person'],
		['werewolf', 'either'],
		['ultimate-werewolf', 'either'],
		['crooked-council', 'app'],
		['dry-county', 'app'],
		['imposter', 'app']
	])('%s: %s', (id, by) => expect(gameHostBy(id)).toBe(by));

	it('asks a game file itself, and takes a game it does not know to need a person', () => {
		expect(gameHostBy(WEREWOLF)).toBe('either');
		expect(gameHostBy('a-game-not-here')).toBe('person');
		expect(gameHostBy(undefined)).toBe('person');
	});
});
