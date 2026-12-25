import { expect, it, vi } from 'vitest';
import { gameOptions, kindOptions } from './workshop-options.ts';

vi.mock('./workshop-list.svelte.ts', () => ({
	workshopList: {
		games: [
			{ id: 'z', name: 'Zebra' },
			{ id: 'a', name: 'apple' }
		]
	}
}));

it('lists kinds and games from A to Z, after All (Trevor, 2026-12-25)', () => {
	for (const options of [kindOptions(), gameOptions()]) {
		const [all, ...rest] = options.map((option) => option.label);
		expect(all).toMatch(/^All /);
		expect(rest).toEqual([...rest].sort((a, b) => a.localeCompare(b, 'en')));
	}
	expect(gameOptions().at(1)?.label).toBe('apple');
	expect(gameOptions().at(-1)?.label).toBe('Zebra');
});
