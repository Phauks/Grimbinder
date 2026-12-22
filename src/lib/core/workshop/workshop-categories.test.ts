import { describe, expect, it } from 'vitest';
import { gameTotals, kindTotals } from './workshop-categories.ts';
import { ANY_GAME } from './workshop-search.ts';
import type { WorkshopItem, WorkshopKind } from './workshop.ts';

function item(id: string, kind: WorkshopKind, updated: number, game?: string): WorkshopItem {
	return {
		id,
		kind,
		name: id,
		about: '',
		...(game === undefined ? {} : { game }),
		tags: [],
		author: 'jonah',
		version: 1,
		published: 0,
		updated,
		downloads: 0,
		favourites: 0,
		access: 'everyone',
		needs: []
	};
}

const items = [
	item('hidden-wolves', 'game', 1),
	item('double-lynch', 'special-rule', 4, 'hidden-wolves'),
	item('village', 'script', 3, 'werewolf'),
	item('full-moon', 'script', 7, 'werewolf'),
	item('ivy', 'laurel', 5)
];

describe('gameTotals', () => {
	it('counts each game, a Workshop game under itself, and what fits any game last', () => {
		expect([...gameTotals(items, ['werewolf', 'mafia', 'hidden-wolves'])]).toEqual([
			['werewolf', { count: 2, updated: 7 }],
			['mafia', { count: 0 }],
			['hidden-wolves', { count: 2, updated: 4 }],
			[ANY_GAME, { count: 1, updated: 5 }]
		]);
	});
});

describe('kindTotals', () => {
	it('counts every kind of one game', () => {
		const totals = kindTotals(items, 'werewolf');
		expect(totals.get('script')).toEqual({ count: 2, updated: 7 });
		expect(totals.get('game-mode')).toEqual({ count: 0 });
		expect(kindTotals(items, ANY_GAME).get('laurel')).toEqual({ count: 1, updated: 5 });
	});
});
