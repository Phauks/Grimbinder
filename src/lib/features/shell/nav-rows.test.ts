import { afterEach, describe, expect, it } from 'vitest';
import { achievementSets } from '#lib/features/achievements/achievement-sets.svelte.ts';
import { newsWaiting } from '#lib/features/news/waiting.svelte.ts';
import { ACHIEVEMENTS_ITEM, APP_ITEMS, NEWS_ITEM, ROADMAP_ITEM } from './nav.ts';
import { hasRow } from './nav-rows.ts';

afterEach(() => {
	achievementSets.show([]);
	newsWaiting.saw([]);
});

describe('the menu’s rows', () => {
	it('leave out a page that is still empty (Trevor, 2026-12-31)', () => {
		expect(APP_ITEMS.filter((item) => !hasRow(item))).toEqual([NEWS_ITEM, ROADMAP_ITEM]);
		expect(hasRow(ACHIEVEMENTS_ITEM)).toBe(false);
	});

	it('bring it back once it has something', () => {
		newsWaiting.saw([{ id: 'a', title: 'A', text: 'Words', at: 1 }]);
		expect(hasRow(NEWS_ITEM)).toBe(true);
		achievementSets.show([
			{ kind: 'achievements', format: 1, id: 's', name: 'S', game: 'g', achievements: [] } as never
		]);
		expect(hasRow(ACHIEVEMENTS_ITEM)).toBe(true);
	});
});
