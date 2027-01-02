import { expect, it } from 'vitest';
import { blockName, blockNamed, blocksOf, largeBlocks } from './screen-blocks.ts';
import type { ScreenPart } from './screens.ts';

const VIEW = { id: 'view', width: 1920, height: 1080 };
const button = (id: number, more: Partial<ScreenPart>): ScreenPart => ({
	...{ id, kind: 'button', width: 100, height: 40, press: true },
	...more
});

it('cuts a screen over the whole view into what has something on it, from the top down', () => {
	const parts: ScreenPart[] = [
		{
			...{ id: 1, kind: 'box' },
			parts: [
				button(2, { hold: [100, 100], dx: -10, dy: -10 }),
				{ id: 3, kind: 'box', width: 300, height: 200, hold: [0, 0], ground: '#112233' },
				button(4, { hold: [0, 0], dx: 20, dy: 20 })
			]
		},
		{ id: 5, kind: 'box' }
	];
	const blocks = blocksOf({ ...VIEW, parts });
	expect(blocks.map(({ id, x, y, width, height }) => [id, x, y, width, height])).toEqual([
		[3, 0, 0, 300, 200],
		[2, 1810, 1030, 100, 40]
	]);
	// Each keeps what its parts are placed in, and nothing of the others.
	expect(blocks[1].parts).toMatchObject([{ id: 1, parts: [{ id: 2 }] }]);
	expect(blocks[1].parts[0].parts).toHaveLength(1);
});

it('counts shares and sizes, and leaves out what is off the edge or has nothing on it', () => {
	const parts: ScreenPart[] = [
		{ id: 9, kind: 'box', hold: [0, 50], width: 30, height: 30, ground: '#112233' },
		button(1, { width: '50%', height: '10%', hold: [50, 0] }),
		button(2, { width: 200, height: 100, scale: 0.5, hold: [0, 100] }),
		button(3, { hold: [100, 50], dx: 60 }),
		button(4, { hold: [100, 50], dx: 500 })
	];
	const blocks = blocksOf({ ...VIEW, parts });
	expect(blocks.map(({ id, x, y, width, height }) => [id, x, y, width, height])).toEqual([
		[1, 480, 0, 960, 108],
		[3, 1880, 520, 40, 40],
		[2, 50, 1005, 100, 50]
	]);
});

it('opens a screen whose menus are far apart as those menus, and any other whole', () => {
	const at = { x: 0, y: 0, turn: 0, unit: 0.1 };
	const menu = (id: number, dx: number): ScreenPart =>
		button(id, { width: 1000, height: 1700, dx });
	const screen = { id: 'menus', width: 6000, height: 5000, at };
	const apart = [menu(1, -2000), menu(2, 2000)];
	expect(largeBlocks({ ...screen, parts: apart }).map((block) => block?.id)).toEqual([1, 2]);
	// The one opened is found again when it has grown, and when another came over it.
	const left = blockName({ ...screen, parts: apart }, largeBlocks({ ...screen, parts: apart })[0]);
	const later = { ...screen, height: 7000, parts: [menu(3, 0), menu(4, -2000), menu(5, 2000)] };
	expect(blockNamed([later], left)?.block?.id).toBe(4);
	expect(blockNamed([{ ...later, parts: [menu(5, 2000)] }], left)).toBeUndefined();
	const empty = { ...screen, parts: [{ id: 6, kind: 'box', ground: '#112233' } as const] };
	expect([largeBlocks(empty), blockNamed([empty], 'menus')]).toEqual([[], undefined]);
	expect(largeBlocks({ ...screen, at: { ...at, on: 'm7' }, parts: apart })).toEqual([undefined]);
	expect(largeBlocks({ ...screen, width: 1200, height: 1700, parts: [menu(1, 0)] })).toEqual([
		undefined
	]);
});
