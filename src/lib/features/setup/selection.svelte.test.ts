import { beforeEach, describe, expect, it } from 'vitest';
import { setupSelection } from './selection.svelte.ts';

// Trevor (2026-12-17): "we have a plus, but no minus, even though tapping technically is a
// deselect". A tap on the card is in or out, every copy with it; the band's − takes one.
describe('setupSelection copies', () => {
	let game = 0;
	beforeEach(() => setupSelection.open(`copies-test-${++game}`, 8));
	const free = () => false;

	it('a tap chooses one copy, and takes every copy out', () => {
		setupSelection.tap('villager', free);
		expect(setupSelection.copies('villager')).toBe(1);
		setupSelection.addCopy('villager');
		setupSelection.addCopy('villager');
		expect(setupSelection.copies('villager')).toBe(3);
		setupSelection.tap('villager', free);
		expect(setupSelection.copies('villager')).toBe(0);
	});

	it('the − takes one copy, down to none', () => {
		setupSelection.addCopy('villager');
		setupSelection.addCopy('villager');
		setupSelection.removeCopy('villager', free);
		expect(setupSelection.copies('villager')).toBe(1);
		setupSelection.removeCopy('villager', free);
		setupSelection.removeCopy('villager', free);
		expect(setupSelection.copies('villager')).toBe(0);
	});

	it('a held character keeps its last copy, though the − still takes the extra ones', () => {
		const held = () => true;
		setupSelection.addCopy('villager');
		setupSelection.addCopy('villager');
		setupSelection.tap('villager', held);
		expect(setupSelection.copies('villager')).toBe(2);
		setupSelection.removeCopy('villager', held);
		setupSelection.removeCopy('villager', held);
		expect(setupSelection.copies('villager')).toBe(1);
	});
});
