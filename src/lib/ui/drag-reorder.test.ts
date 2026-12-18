import { describe, expect, it } from 'vitest';
import { moveOnto } from '#lib/ui/drag-reorder.ts';

describe('moveOnto', () => {
	it('moves an item down to where another is', () => {
		expect(moveOnto(['a', 'b', 'c', 'd'], 'a', 'c')).toEqual(['b', 'c', 'a', 'd']);
	});
	it('moves an item up to where another is', () => {
		expect(moveOnto(['a', 'b', 'c', 'd'], 'd', 'b')).toEqual(['a', 'd', 'b', 'c']);
	});
	it('leaves the list as it is for an item not in it', () => {
		expect(moveOnto(['a', 'b'], 'x', 'a')).toEqual(['a', 'b']);
		expect(moveOnto(['a', 'b'], 'a', 'x')).toEqual(['a', 'b']);
	});
});
