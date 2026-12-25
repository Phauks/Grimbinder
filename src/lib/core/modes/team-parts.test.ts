import { describe, expect, it } from 'vitest';
import { halfChanged, halfRestored, newWin, winKind, WIN_KINDS } from './team-parts.ts';

const GAME = [
	{ id: 'good', name: 'Village', informed: false, win: [{ eliminatedTag: 'wolf' }] },
	{ id: 'evil', name: 'Wolves', informed: true, win: [{ matchesOthers: true }] }
];

describe("a mode's teams in two halves", () => {
	it('tells a changed win from a changed side, whatever order the keys are in', () => {
		const wins = [GAME[0], { ...GAME[1], win: [{ aliveAtMost: 3 }] }];
		expect(halfChanged(wins, GAME, 'wins')).toBe(true);
		expect(halfChanged(wins, GAME, 'sides')).toBe(false);
		const named = [{ ...GAME[0], name: 'Town' }, GAME[1]];
		expect(halfChanged(named, GAME, 'wins')).toBe(false);
		expect(halfChanged(named, GAME, 'sides')).toBe(true);
		const turned = GAME.map((t) => Object.fromEntries(Object.entries(t).reverse()));
		expect(halfChanged(turned, GAME, 'sides')).toBe(false);
	});

	it('puts one half back and keeps the other', () => {
		const own = [
			{ ...GAME[0], name: 'Town' },
			{ ...GAME[1], win: [{ aliveAtMost: 3 }] }
		];
		expect(halfRestored(own, GAME, 'sides')).toEqual([GAME[0], own[1]]);
		expect(halfRestored(own, GAME, 'wins')).toEqual([own[0], GAME[1]]);
	});

	it('leaves nothing when both halves are the game’s again', () => {
		const own = [GAME[0], { ...GAME[1], win: [], winsAlone: true }];
		expect(halfRestored(own, GAME, 'wins')).toBeUndefined();
	});

	it('keeps how a side of the mode’s own wins, and drops the side with its half', () => {
		const third = { id: 'moon', name: 'Moon', informed: false, win: [], winsAlone: true };
		expect(halfRestored([...GAME, third], GAME, 'wins')).toEqual([...GAME, third]);
		expect(halfRestored([...GAME, third], GAME, 'sides')).toBeUndefined();
	});
});

it('starts every kind of win condition as one of that kind', () => {
	for (const kind of WIN_KINDS) expect(winKind(newWin(kind, [{ id: 'wolf' }]))).toBe(kind);
	expect(winKind('nonsense')).toBeUndefined();
});
