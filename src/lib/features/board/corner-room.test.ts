import { describe, expect, it } from 'vitest';
import { cornerHeights, cornerRoom, fitCornerLines } from './corner-room.ts';

const board = { width: 400, height: 600 };

describe('cornerRoom', () => {
	it('takes the whole width when every seat is above the name', () => {
		const seats = [{ x: 100, y: 400, w: 80, h: 80 }];
		expect(cornerRoom(seats, board, 40, 8)).toBe(392);
	});

	it('stops short of a seat that reaches down beside it', () => {
		const seats = [
			{ x: 100, y: 570, w: 80, h: 40 },
			{ x: 380, y: 570, w: 20, h: 40 }
		];
		expect(cornerRoom(seats, board, 40, 8)).toBe(52);
	});

	// Trevor (2026-10-18): it moved to the lower right with large tokens; it stays left.
	it('stays in the lower left even when the right has more room', () => {
		const seats = [{ x: 30, y: 580, w: 40, h: 40 }];
		expect(cornerRoom(seats, board, 40, 8)).toBe(2);
	});
});

describe('fitCornerLines', () => {
	const heights = { base: 45, game: 14, clock: 28, rule: 15 };
	const content = { rules: 1, game: true, gameCanShare: true, clock: true, clockCanShare: true };
	const roomBelow = (seat: number) => (height: number) => (height < seat ? 150 : 20);

	it('gives every line its own where all fit', () => {
		expect(fitCornerLines(heights, content, roomBelow(88), 32)).toEqual({
			room: 150,
			stack: false,
			game: true,
			clock: true
		});
	});

	it('shares lines rather than losing the corner', () => {
		const fit = (seat: number) => fitCornerLines(heights, content, roomBelow(seat), 32);
		expect(fit(87)).toEqual({ room: 150, stack: false, game: true, clock: false });
		expect(fit(59)).toEqual({ room: 150, stack: false, game: false, clock: false });
	});

	it('gives special rules a line each before the game and Game time', () => {
		const fit = fitCornerLines(heights, { ...content, rules: 3 }, roomBelow(76), 32);
		expect(fit).toEqual({ room: 150, stack: true, game: false, clock: false });
	});

	// Trevor (2026-12-23): the corner flashed in and out, its choice changing its own measure.
	it('measures the same base whichever lines are drawn', () => {
		const all = cornerHeights(
			87.59375,
			[
				{ line: 'game', height: 13.796875 },
				{ line: 'clock', height: 27.59375 }
			],
			{ base: 0, game: 0, clock: 0, rule: 0 }
		);
		expect(cornerHeights(46.203125, [], all)).toEqual(all);
	});
});
