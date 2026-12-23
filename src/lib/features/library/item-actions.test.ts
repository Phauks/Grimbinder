import { describe, expect, it } from 'vitest';
import { entry, rowEntries } from './item-actions.ts';

const nothing = () => {};
const values = (entries: { value: string }[]) => entries.map(({ value }) => value);

describe('a row’s ⋯', () => {
	it('opens first, deletes last, with the item’s folder and tags just before', () => {
		const actions = {
			main: entry('play', nothing),
			edit: entry('edit', nothing),
			more: [entry('rename', nothing), entry('delete', nothing), entry('publish', nothing)]
		};
		expect(values(rowEntries(entry('open', nothing), actions, entry('labels', nothing)))).toEqual([
			'open',
			'play',
			'edit',
			'rename',
			'publish',
			'labels',
			'delete'
		]);
	});

	it('leaves out what a kind doesn’t have, and Submit feedback, which needs the item open', () => {
		const report = { value: 'report', label: 'Submit feedback', onSelect: nothing };
		expect(
			values(rowEntries(entry('open', nothing), { more: [report] }, entry('labels', nothing)))
		).toEqual(['open', 'labels']);
	});
});
