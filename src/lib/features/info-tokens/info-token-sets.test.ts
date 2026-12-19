import { describe, expect, it } from 'vitest';
import { parseStoredSets } from './info-token-sets.svelte.ts';

const set = (id: string, game = 'botc') => ({
	kind: 'info-tokens',
	format: 1,
	id,
	name: id,
	game,
	cards: [{ id: 'a', text: 'A', group: 'info' }]
});

describe('stored info token sets', () => {
	it('keeps each set read as a file is, once, and only in-play ids it has', () => {
		const stored = parseStoredSets({
			sets: [set('one'), set('one'), set('two', 'werewolf'), { kind: 'art-pack' }],
			on: ['two', 'gone', 3]
		});
		expect(stored.sets.map((s) => s.id)).toEqual(['one', 'two']);
		expect(stored.on).toEqual(['two']);
	});

	it('reads anything else as no sets', () => {
		expect(parseStoredSets(undefined)).toEqual({ sets: [], on: [] });
		expect(parseStoredSets('sets')).toEqual({ sets: [], on: [] });
	});
});
