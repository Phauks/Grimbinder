import { describe, expect, it } from 'vitest';
import { NAME_COLOURS, parseNameColour } from './name-colour.ts';

describe('parseNameColour', () => {
	it('keeps every ready-made colour and a picked one', () => {
		for (const { colour } of NAME_COLOURS) expect(parseNameColour(colour)).toBe(colour);
		expect(parseNameColour('#12AbEf')).toBe('#12abef');
	});

	it('drops anything that is not a colour, so nothing else reaches a style', () => {
		for (const raw of [undefined, 7, '', 'red', '#fff', '#12345g', '#123456; color: red'])
			expect(parseNameColour(raw)).toBeUndefined();
	});
});
