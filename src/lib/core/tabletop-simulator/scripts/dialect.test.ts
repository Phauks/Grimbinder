import { describe, expect, it } from 'vitest';
import { plainLua } from './dialect.ts';

describe("a Tabletop Simulator script's own Lua, as plain Lua", () => {
	it('writes "not equal" the way Lua does, but not in a string or a comment', () => {
		expect(plainLua('if a != b then print("a != b") end -- a != b')).toBe(
			'if a ~= b then print("a != b") end -- a != b'
		);
		expect(plainLua('x = [==[ != ]==] --[[ != ]] .. y')).toBe('x = [==[ != ]==] --[[ != ]] .. y');
	});

	it.each([
		['f(|x| x + 1)', 'f(function(x) return x + 1.0 end)'],
		['f(|a, b| a.n < b.n, 2)', 'f(function(a, b) return a.n < b.n end, 2.0)'],
		['g = |x| x * 2\nh = 1', 'g = function(x) return x * 2.0 end\nh = 1.0'],
		['f(|| g(1, 2))', 'f(function() return g(1.0, 2.0) end)'],
		[
			'each(t, |x| map(x, |y| y != x))',
			'each(t, function(x) return map(x, function(y) return y ~= x end) end)'
		],
		[
			'Wait.time(|| obj.setLock(true), 1)',
			'Wait.time(function() return obj.setLock(true) end, 1.0)'
		],
		['t = { |x| x, 3 }', 't = { function(x) return x end, 3.0 }'],
		['a = |x| x and\n  y', 'a = function(x) return x and\n  y end']
	])('writes out a short function: %s', (short, long) => {
		expect(plainLua(short)).toBe(long);
	});

	it('leaves plain Lua as it is', () => {
		const lua = 'local t2 = {1.5, 2.5e3}\nfor i, x in ipairs(t2) do t[i] = t[i] .. "\\"|" end\n';
		expect(plainLua(lua)).toBe(lua);
	});

	it('writes a whole number as a fraction, but not in a name, a string or a comment', () => {
		expect(plainLua('a1[2] = 0xFF + 3000000000 .. "4" -- 5')).toBe(
			'a1[2.0] = 255.0 + 3000000000.0 .. "4" -- 5'
		);
	});
});
