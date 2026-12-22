import { describe, expect, it } from 'vitest';
import { ELECTION_GUIDE } from '#lib/core/modes/format-guide.ts';
import { en } from '#lib/i18n/messages/en.ts';
import { fieldLabel } from './labels.ts';

describe('fieldLabel', () => {
	it('reads the pool’s count as hidden extras and a town’s count as towns', () => {
		// Trevor, 2026-10-18: Infinite Possibilities read as four fixed extras.
		expect(fieldLabel('pool', 'count')).toBe('Hidden extras in all');
		expect(fieldLabel('pool', 'extras')).toBe('Most of each type');
		expect(fieldLabel('towns', 'count')).toBe('Towns');
	});

	it('has a label for every setting of a game of elections the designer lists', () => {
		const listed = [
			'game.alignments',
			'game.types',
			'game.election.words',
			'game.election.policies.cards',
			'game.election.quests.cards'
		];
		const objects = ELECTION_GUIDE.filter((o) => listed.includes(o.path));
		expect(objects.map((o) => o.path).sort()).toEqual(listed.sort());
		const bare = objects.flatMap(({ path, fields }) => {
			const parent = path.split('.').at(-1)!;
			return fields
				.filter(
					({ name }) => !(`modes.field.${parent}.${name}` in en) && !(`modes.field.${name}` in en)
				)
				.map(({ name }) => `${path}.${name}`);
		});
		expect(bare).toEqual([]);
	});
});
