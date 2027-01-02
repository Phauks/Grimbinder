import { describe, expect, it } from 'vitest';
import { isLuaFunction, Lua, type LuaValue } from './lua.ts';

const known = {
	thing: ['getName', 'setPosition', 'call'],
	person: ['broadcast'],
	global: ['printToAll', 'getObjectFromGUID'],
	group: ['Wait.time', 'JSON.encode', 'Player.getPlayers']
};

/** A Lua with a script open, what its commands were asked, and what they answer. */
function script(source: string, answers: Record<string, (...args: LuaValue[]) => LuaValue> = {}) {
	const asked: LuaValue[][] = [];
	const lua = new Lua(
		(name, args) => {
			asked.push([name, ...args]);
			return answers[name]?.(...args);
		},
		known,
		300
	);
	lua.open('-1', source, 'Global');
	return { lua, asked, call: (name: string, ...args: LuaValue[]) => lua.call('-1', name, args) };
}

describe("a table's Lua", () => {
	it('runs a script and calls its functions', () => {
		const { call } = script('function onLoad(saved) return saved .. 10 / 2 end');
		expect(call('onLoad', 'x')).toBe('x5');
		expect(call('notThere')).toBeUndefined();
	});

	it('hands tables, lists, functions, objects and people over both ways', () => {
		const { lua, call } = script(
			'function same(v) return v end function f() return function(n) return n + 1 end end'
		);
		for (const value of [[1, 'two', true], { a: 1, b: [2] }, { guid: 'abc123' }, { player: 'Red' }])
			expect(call('same', value as LuaValue)).toEqual(value);
		// A table that holds itself is read once.
		const { call: own } = script('function loop() local t = { a = 1 } t.own = t return t end');
		expect(own('loop')).toEqual({ a: 1, own: undefined });
		const add = call('f');
		if (!isLuaFunction(add)) throw new Error('not a function');
		expect(lua.run(add, [2])).toBe(3);
	});

	it("calls an object's commands with a dot or a colon, and reads its values", () => {
		const { asked } = script(
			`local o = getObjectFromGUID('abc123')
			o.setPosition({1, 2, 3}) o:setPosition({x = 1}) o.held = true
			print(o.getName(), o == getObjectFromGUID('abc123'))`,
			{ getObjectFromGUID: (guid) => ({ guid: String(guid) }), 'thing.getName': () => 'Card' }
		);
		expect(asked).toEqual([
			['getObjectFromGUID', 'abc123'],
			['thing.setPosition', { guid: 'abc123' }, [1, 2, 3]],
			['thing.setPosition', { guid: 'abc123' }, { x: 1 }],
			['thing.set', { guid: 'abc123' }, 'held', true],
			['thing.getName', { guid: 'abc123' }],
			['getObjectFromGUID', 'abc123'],
			['print', 'Card\ttrue']
		]);
	});

	it('gives places as vectors, read by letter or number and added up', () => {
		const { call } = script(
			'function f(p) local q = p + {0, 1, 0} * vector(1, 2, 1) return { p.x, p[2], q.y, p:distance(q) } end'
		);
		expect(call('f', { x: 1, y: 2, z: 3 })).toEqual([1, 2, 4, 2]);
	});

	it("keeps each script's globals apart, with the commands in common", () => {
		const { lua } = script('name = "global"');
		lua.open(
			'abc123',
			'who = tostring(name) .. tostring(self.getName()) function f() return who end',
			'Card'
		);
		lua.open('def456', 'function f() return who end', 'Other');
		expect(lua.get('-1', 'name')).toBe('global');
		expect(lua.call('abc123', 'f', [])).toBe('nilnil');
		expect(lua.call('def456', 'f', [])).toBeUndefined();
	});

	it('goes on with a routine once a frame', () => {
		const { lua, asked } = script(
			`function count() for i = 1, 2 do print(i) coroutine.yield(0) end return 1 end
			startLuaCoroutine(Global, 'count')`
		);
		for (let i = 0; i < 4; i++) lua.resume();
		expect(asked).toEqual([
			['print', '1'],
			['print', '2']
		]);
	});

	it('tells the time in a routine', () => {
		const { lua, asked } = script(
			`function tell() print(os.time() > 1000, os.clock() > 1000) return 1 end
			startLuaCoroutine(Global, 'tell')`
		);
		lua.resume();
		expect(asked).toEqual([['print', 'true\ttrue']]);
	});

	it('joins a list up to its first gap', () => {
		const { call } = script(
			`function join(from) local all = {} all[2] = 'b' all[3] = 'c' return table.concat(all, '-', from) end`
		);
		expect([call('join'), call('join', 2)]).toEqual(['', 'b-c']);
	});

	it('finds a command written with a capital', () => {
		const { asked, call } = script(
			`function f(thing) Wait.Time(1) thing.Call('g') return thing.Other end`
		);
		call('f', { guid: 'aaaaaa' });
		expect(asked).toEqual([
			['Wait.time', 1],
			['thing.call', { guid: 'aaaaaa' }, 'g'],
			['thing.get', { guid: 'aaaaaa' }, 'Other']
		]);
	});

	it('picks a number from a range past 32 bits', () => {
		const { call } = script(
			`function f() local n = math.random(9999999999999) return n >= 1 and n <= 9999999999999 and n % 1 == 0 end
			function g() return math.random(3, 3) end`
		);
		expect(call('f')).toBe(true);
		expect(call('g')).toBe(3);
	});

	it.each([
		['100000 * 100000', 10000000000],
		['2147483647 + 1', 2147483648],
		['-2147483648 - 1', -2147483649],
		[
			'(function() local s = 42 for _ = 1, 3 do s = s * 16807 % 2147483647 end return s end)()',
			1579310009
		],
		['math.floor(99999.5) * math.ceil(99999.5)', 9999900000],
		['math.random(50000, 50000) * math.random(50000, 50000)', 2500000000],
		['tonumber("50000") * tonumber("50000")', 2500000000],
		['tonumber("0xFFFFFFFF")', 4294967295],
		['tonumber("-zz", 36) + tonumber("+10", 2)', -1293],
		['tonumber("12", 2) == nil and tonumber("x") == nil', true],
		['n * n', 2500000000],
		['bit32.band(0xFFFFFFFF, 0xF0000000)', 4026531840],
		['bit32.rshift(0xFFFFFFFF, 28)', 15],
		['tostring(100000 * 100000) .. " " .. 7 .. " " .. 10 / 2', '10000000000 7 5'],
		[
			'string.format("%d %5d%% %x %s", 3000000000, 7, 4294967295, 2)',
			'3000000000     7% ffffffff 2'
		],
		['({ "a", "b", [3000000000] = "c" })[1000000000 * 3]', 'c'],
		['({ "a", "b" })[4 / 2]', 'b'],
		['("abc"):sub(2, 3) .. #{ 1, 2, 3 }', 'bc3']
	])('counts as Tabletop Simulator does: %s', (sum, answer) => {
		const { call } = script(`function f(n) return ${sum} end`);
		expect(call('f', 50000)).toBe(answer);
	});

	it('says which line went wrong, and goes on after it', () => {
		const { call } = script('function f() local a\n return a.b end function g() return 1 end');
		expect(() => call('f')).toThrow(/^Global:2: attempt to index a nil value/);
		expect(call('g')).toBe(1);
	});

	it('stops a script that never ends, in a routine too', () => {
		const { lua, call } = script(
			`function f() while true do end end
			function h() while true do pcall(f) end end
			startLuaCoroutine(Global, 'f')`
		);
		expect(() => call('f')).toThrow(/too long/);
		expect(() => call('h')).toThrow(/too long/);
		expect(() => lua.resume()).toThrow(/too long/);
	});

	it('tells the date, here and in UTC, and how long ago something was', () => {
		const { call } = script(
			`function parts(at) return { os.date('!%Y-%m-%d %H:%M:%S', at), os.date('!*t', at).hour, os.date('%Y', at) } end
			function back() return os.time(os.date('*t', 86400 * 365)) end
			function ago() return os.difftime(os.time(), os.time() - 60) end
			function plain() return #os.date() > 0 and #os.date('%x') > 0 end
			function late() return os.time() * 1000 > 2 ^ 40 end`
		);
		expect(call('parts', 1_700_000_000.5)).toEqual(['2023-11-14 22:13:20', 22, '2023']);
		expect(call('back')).toBe(86400 * 365);
		expect(call('ago')).toBe(60);
		expect(call('plain')).toBe(true);
		expect(call('late')).toBe(true);
	});

	it('has no way out of the language', () => {
		const { call } = script(
			'function f() return { tostring(io), tostring(require), tostring(package), tostring(debug), tostring(dofile), tostring(js), tostring(os.execute), tostring(os.getenv), tostring(os.exit), tostring(os.remove) } end'
		);
		expect(call('f')).toEqual(Array(10).fill('nil'));
	});

	it('reads text as code only when it is Lua text', () => {
		const { call } = script(
			'function f() return { load("return 1 + 1")(), load("\\27Lua") == nil } end'
		);
		expect(call('f')).toEqual([2, true]);
	});

	it("has that game's vectors and colours", () => {
		// What its own page shows for each (api.tabletopsimulator.com/vector).
		const { call } = script(`
			local vec = Vector(1, 2, 3)
			function words() return vec:string('Prefix') end
			function letters()
				local out = ''
				for axis, value in pairs(vec) do out = out .. axis .. '=' .. value .. ' ' end
				return out
			end
			function between() return Vector.between(vec, Vector(4, 3, 2)) end
			function untouched() return vec end
			function near() return Vector(2, 2, 2) == Vector(1.99, 2.01, 2) end
			function far() return Vector(2, 2, 2) == Vector(1.9, 2, 2) end
			function some() return vec:copy():set(nil, 5) end
			function plane() return Vector(2, 1, 4):projectOnPlane(Vector(0, 1, 0)) end
			function towards() return Vector(0, 0, 0):moveTowards(Vector(0, 0, 4), 1) end
			function heading() return math.floor(vec:heading('z') * 100 + 0.5) end`);
		expect(call('words')).toBe('Prefix: { 1, 2, 3 }');
		expect(call('letters')).toBe('x=1 y=2 z=3 ');
		expect(call('between')).toEqual([3, 1, -1]);
		expect(call('untouched')).toEqual([1, 2, 3]);
		expect([call('near'), call('far')]).toEqual([true, false]);
		expect(call('some')).toEqual([1, 5, 3]);
		expect(call('plane')).toEqual([2, 0, 4]);
		expect(call('towards')).toEqual([0, 0, 1]);
		expect(call('heading')).toBe(2657);
	});
});
