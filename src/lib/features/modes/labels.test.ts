import { describe, expect, it } from 'vitest';
import { ELECTION_GUIDE, NIGHT_GUIDE, WORD_GUIDE } from '#lib/core/modes/format-guide.ts';
import { en } from '#lib/i18n/messages/en.ts';
import { fieldLabel, valueLabel } from './labels.ts';

describe('fieldLabel', () => {
	it('reads the pool’s count as hidden extras and a town’s count as towns', () => {
		// Trevor, 2026-10-18: Infinite Possibilities read as four fixed extras.
		expect(fieldLabel('pool', 'count')).toBe('Hidden extras in all');
		expect(fieldLabel('pool', 'extras')).toBe('Most of each type');
		expect(fieldLabel('towns', 'count')).toBe('Towns');
	});

	it.each([
		[
			'elections',
			ELECTION_GUIDE,
			[
				'game.alignments',
				'game.types',
				'game.election.words',
				'game.election.policies.cards',
				'game.election.quests.cards'
			]
		],
		[
			'one night',
			NIGHT_GUIDE,
			['game.alignments', 'game.types', 'game.vote', 'game.night.cards', 'game.night.dice']
		],
		[
			'secret words',
			WORD_GUIDE,
			[
				'game.alignments',
				'game.types',
				'game.types.count',
				'game.word',
				'game.word.master',
				'game.clues',
				'game.clues.rounds',
				'game.vote',
				'game.vote.points'
			]
		]
	])('has a label for every setting of a game of %s the designer lists', (_, guide, listed) => {
		const objects = guide.filter((o) => listed.includes(o.path));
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

describe('valueLabel', () => {
	it('reads a value as the part it sits in does, and any other by its usual words', () => {
		expect(valueLabel('secretChoices', 'wins', 'highest')).toBe('Highest number');
		expect(valueLabel('play', 'wins', 'highest')).toBe('The highest of the suit led');
	});
});
