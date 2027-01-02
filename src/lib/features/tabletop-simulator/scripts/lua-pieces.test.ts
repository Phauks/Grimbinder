import { describe, expect, it } from 'vitest';
import { luaLines } from './lua-pieces.ts';

describe("a script's lines in colour", () => {
	it('keeps every character, over as many lines as it was written on', () => {
		const code = '--[[ One\ntwo ]] x = "a\\"b" -- end\n\n\tif not go(1.5) then return nil end';
		const lines = luaLines(code);
		expect(lines.map((line) => line.map(({ text }) => text).join('')).join('\n')).toBe(code);
		expect(lines[0]).toEqual([{ text: '--[[ One', kind: 'note' }]);
		expect(lines[1]).toEqual([
			{ text: 'two ]]', kind: 'note' },
			{ text: ' x = ' },
			{ text: '"a\\"b"', kind: 'string' },
			{ text: ' ' },
			{ text: '-- end', kind: 'note' }
		]);
		expect(lines[3].filter(({ kind }) => kind)).toEqual([
			{ text: 'if', kind: 'key' },
			{ text: 'not', kind: 'key' },
			{ text: 'go', kind: 'literal' },
			{ text: '1.5', kind: 'number' },
			{ text: 'then', kind: 'key' },
			{ text: 'return', kind: 'key' },
			{ text: 'nil', kind: 'number' },
			{ text: 'end', kind: 'key' }
		]);
	});
});
