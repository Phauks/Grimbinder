import { describe, expect, it } from 'vitest';
import { TABLE_READERS, tableKindOf } from '#lib/core/data/ruleset/table-kinds.ts';
import { Issues } from '#lib/core/data/validate.ts';
import { TABLE_KINDS } from './table-kinds.ts';
import { kindOfStart, startIds, startingParts } from './table-starts.ts';

const STARTS = TABLE_KINDS.flatMap((kind) => startIds(kind.id).map((id) => [id, kind] as const));

describe('what a new game starts as', () => {
	it('has an id of its own', () => {
		const ids = STARTS.map(([id]) => id);
		expect(new Set(ids).size).toBe(ids.length);
		expect(kindOfStart('board')).toBeUndefined();
	});

	it.each(STARTS)('%s is a whole game of its kind', (id, kind) => {
		const parts = startingParts(id);
		const issues = new Issues();
		TABLE_READERS[kind.id].parts(parts, '', issues);
		expect(issues.list).toEqual([]);
		expect(tableKindOf(parts)).toBe(kind.id);
		expect(kind.like(parts)).toBe(id);
	});

	it('is a new copy each time', () => {
		expect(startingParts('quick')).not.toBe(startingParts('quick'));
	});
});
