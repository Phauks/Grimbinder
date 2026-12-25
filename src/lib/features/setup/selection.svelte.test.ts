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

// Trevor (2026-12-23): "One step back, everywhere", with the choices kept: a town's setup is gone
// back to from the next town's.
describe('setupSelection between games', () => {
	it('finds a game as it was left, after another one was open', () => {
		setupSelection.open('town-1', 7);
		setupSelection.setCopies('outlaw', 1);
		setupSelection.toggleLock('outlaw');
		setupSelection.open('town-2', 5);
		expect(setupSelection.copies('outlaw')).toBe(0);
		expect(setupSelection.of('town-1')?.selection).toEqual({ outlaw: 1 });
		setupSelection.setCopies('deputy', 1);

		setupSelection.open('town-1', 5);
		expect(setupSelection.state.players).toBe(7);
		expect(setupSelection.copies('outlaw')).toBe(1);
		expect(setupSelection.isLocked('outlaw')).toBe(true);
		expect(setupSelection.copies('deputy')).toBe(0);
		expect(setupSelection.of('town-2')?.selection).toEqual({ deputy: 1 });
	});

	it('keeps only the last few', () => {
		for (let n = 1; n <= 7; n++) setupSelection.open(`many-${n}`, 8);
		expect(setupSelection.of('many-1')).toBeUndefined();
		expect(setupSelection.of('many-3')).toBeDefined();
	});
});
