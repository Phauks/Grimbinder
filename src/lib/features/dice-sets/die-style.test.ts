import { describe, expect, it } from 'vitest';
import { PIECE_COLOURS } from '#lib/core/open-table/piece-colours.ts';
import { dieStyle, picturesOf } from './die-style.ts';

const [{ colour: OWN }, { colour: OTHER }] = PIECE_COLOURS;
const image = {} as CanvasImageSource;
const six = [{ picture: 'a' }, null, { picture: 'b', whole: true as const }, null, null, null];
const design = { look: 'wood' as const, sides: { 6: six } };

describe('a die painted from a design', () => {
	it('keeps its own colour unless the design has one', () => {
		expect(dieStyle(design, 6, OWN, new Map()).colour).toBe(OWN);
		const one = dieStyle({ ...design, colour: OTHER }, 6, OWN, new Map());
		expect(one.colour).toBe(OTHER);
	});

	it('shows a side’s number until its picture is there, and is painted again then', () => {
		const before = dieStyle(design, 6, OWN, new Map());
		const after = dieStyle(design, 6, OWN, new Map([['a', image]]));
		expect(before.faces?.[0]).toBeUndefined();
		expect(after.faces?.[0]).toEqual({ picture: image });
		expect(after.faces?.[2]).toBeUndefined();
		expect(after.key).not.toBe(before.key);
	});

	it('puts pictures only on dice with as many sides', () => {
		expect(dieStyle(design, 8, OWN, new Map([['a', image]])).faces).toBeUndefined();
		expect(picturesOf(design.sides)).toEqual(['a', 'b']);
	});
});
