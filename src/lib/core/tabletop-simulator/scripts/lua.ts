/**
 * Runs Lua for a table's scripts (fengari, a Lua 5.3 written in JavaScript), with nothing in it
 * but the language: no files, no network, no way to the page. What a script can do to the table
 * is what `command` answers.
 */
import { lauxlib, lua, lualib, to_jsstring, to_luastring, type LuaState } from 'fengari';
import { plainLua } from './dialect.ts';
import { PRELUDE } from './prelude.ts';

/** A function of a script's, kept so it can be called later. */
export interface LuaFunction {
	fn: number;
}
/** An object on the table, by the id its maker's scripts know it by; Global is `-1`. */
export interface ThingRef {
	guid: string;
}
export interface PlayerRef {
	player: string;
}
export type LuaValue =
	| undefined
	| boolean
	| number
	| string
	| LuaFunction
	| ThingRef
	| PlayerRef
	| LuaValue[]
	| { [key: string]: LuaValue };

/** The names a script may use, so a command the app hasn't got is told from a mistake. */
export interface KnownNames {
	thing: readonly string[];
	person: readonly string[];
	global: readonly string[];
	/** With their group's name, such as `Wait.time`. */
	group: readonly string[];
}

export const GLOBAL = '-1';
/** Marks a key that was a number in Lua, where 1 and "1" are two different keys. */
export const NUMBERED = '\u0001';
/** The longest one event of a script may take, in milliseconds. */
const LONGEST_MS = 4000;
/** How many of Lua's steps go by between looks at the clock. */
const STEPS = 100_000;
/** How deep a table in a table is read: a screen's has two for each part that is in another. */
const DEEPEST = 60;
/** How many tables are read of one value, so many that hold each other end. */
const MOST_TABLES = 200_000;

const has = (value: object, key: string) => Object.hasOwn(value, key);
export const isLuaFunction = (value: LuaValue): value is LuaFunction =>
	typeof value === 'object' && !Array.isArray(value) && has(value, 'fn');
export const isThing = (value: LuaValue): value is ThingRef =>
	typeof value === 'object' &&
	!Array.isArray(value) &&
	has(value, 'guid') &&
	Object.keys(value).length === 1;
export const isPlayer = (value: LuaValue): value is PlayerRef =>
	typeof value === 'object' &&
	!Array.isArray(value) &&
	has(value, 'player') &&
	Object.keys(value).length === 1;

/**
 * What a script may use of Lua's `os`: the clock and the calendar, and no way out to the device.
 * Times are never whole numbers here, as those only go up to two thousand million.
 */
const CLOCK = String.raw`
local all, now = ...
os = {
	clock = now,
	difftime = all.difftime,
	time = function(at) return at and all.time(at) + 0.0 or now() end,
	date = function(form, at)
		form, at = form or '%c', math.floor(at or now())
		-- In UTC: its library knows that only for the parts in a table.
		if form:match('^!') and form ~= '!*t' then
			form, at = form:sub(2), all.time(all.date('!*t', at))
		end
		return all.date(form, at)
	end
}
`;

export class LuaProblem extends Error {}

export class Lua {
	readonly #L: LuaState = lauxlib.luaL_newstate();
	/** The prelude's own table of ways in. */
	readonly #ways: number;
	#until = 0;
	readonly #longest: number;
	#deep = 0;
	#stopped = false;

	constructor(
		run: (name: string, args: LuaValue[]) => LuaValue,
		known: KnownNames,
		longest = LONGEST_MS
	) {
		this.#longest = longest;
		// Text a script makes and opens itself is written as its maker's Lua too.
		const command = (name: string, args: LuaValue[]) =>
			name === 'plain' ? plainLua(String(args[0])) : run(name, args);
		const L = this.#L;
		for (const [name, open] of [
			['_G', lualib.luaopen_base],
			['string', lualib.luaopen_string],
			['table', lualib.luaopen_table],
			['math', lualib.luaopen_math],
			['coroutine', lualib.luaopen_coroutine],
			['utf8', lualib.luaopen_utf8]
		] as const) {
			lauxlib.luaL_requiref(L, to_luastring(name), open, 1);
			lua.lua_pop(L, 1);
		}
		this.#limit(L);
		this.#must(lauxlib.luaL_loadstring(L, to_luastring(PRELUDE)));
		lua.lua_pushcfunction(L, (from: LuaState) => {
			// A coroutine has a state of its own, with no limit until it is given one.
			this.#limit(from);
			const args: LuaValue[] = [];
			const count = lua.lua_gettop(from);
			for (let i = 1; i <= count; i++) args.push(this.#read(from, i));
			while (args.length && args[args.length - 1] === undefined) args.pop();
			const [name, ...rest] = args;
			let answer: LuaValue;
			try {
				answer = command(String(name), rest);
			} catch (error) {
				lua.lua_settop(from, 0);
				lauxlib.luaL_where(from, 2);
				lua.lua_pushstring(from, to_luastring(error instanceof Error ? error.message : 'Failed'));
				lua.lua_concat(from, 2);
				return lua.lua_error(from);
			}
			lua.lua_settop(from, 0);
			this.#push(from, answer);
			return 1;
		});
		const sets = Object.fromEntries(
			Object.entries(known).map(([kind, names]) => [
				kind,
				Object.fromEntries((names as string[]).map((name) => [name, true]))
			])
		);
		const groups = [...new Set(known.group.map((name) => name.split('.')[0]))];
		this.#push(L, { ...sets, groups });
		this.#until = Date.now() + this.#longest;
		this.#must(lua.lua_pcall(L, 2, 1, 0));
		this.#ways = lauxlib.luaL_ref(L, lua.LUA_REGISTRYINDEX);
		this.#must(lauxlib.luaL_loadstring(L, to_luastring(CLOCK)));
		lualib.luaopen_os(L);
		lua.lua_pushcfunction(L, (from: LuaState) => {
			lua.lua_pushnumber(from, Math.floor(Date.now() / 1000));
			return 1;
		});
		this.#must(lua.lua_pcall(L, 2, 0, 0));
	}

	/** Reads a script and runs it, so its functions are there to be called. */
	open(owner: string, source: string, name: string): void {
		this.#way('open', [owner, plainLua(source), name]);
	}
	/** Calls a script's function by name; nothing when it has none. */
	call(owner: string, name: string, args: LuaValue[]): LuaValue {
		return this.#way('call', [owner, name, ...args]);
	}
	has(owner: string, name: string): boolean {
		return this.#way('has', [owner, name]) === true;
	}
	get(owner: string, name: string): LuaValue {
		return this.#way('get', [owner, name]);
	}
	set(owner: string, name: string, value: LuaValue): void {
		this.#way('set', [owner, name, value]);
	}
	forget(owner: string): void {
		this.#way('forget', [owner]);
	}
	/** Whether a coroutine is under way. */
	get busy(): boolean {
		return this.#way('busy', []) === true;
	}
	/** Goes on with every coroutine under way. */
	resume(): void {
		this.#way('resume', []);
	}
	run({ fn }: LuaFunction, args: LuaValue[]): LuaValue {
		lua.lua_rawgeti(this.#L, lua.LUA_REGISTRYINDEX, fn);
		return this.#call(args);
	}
	release({ fn }: LuaFunction): void {
		lauxlib.luaL_unref(this.#L, lua.LUA_REGISTRYINDEX, fn);
	}

	#way(name: string, args: LuaValue[]): LuaValue {
		const L = this.#L;
		lua.lua_rawgeti(L, lua.LUA_REGISTRYINDEX, this.#ways);
		lua.lua_getfield(L, -1, to_luastring(name));
		lua.lua_remove(L, -2);
		return this.#call(args);
	}

	/** Calls the function on top. One called while another runs shares its time. */
	#call(args: LuaValue[]): LuaValue {
		const L = this.#L;
		if (!this.#deep) {
			this.#until = Date.now() + this.#longest;
			if (this.#stopped) this.#limit(L);
			this.#stopped = false;
		}
		this.#deep++;
		try {
			for (const arg of args) this.#push(L, arg);
			this.#must(lua.lua_pcall(L, args.length, 1, 0));
			const answer = this.#read(L, -1);
			lua.lua_pop(L, 1);
			return answer;
		} finally {
			this.#deep--;
		}
	}

	#must(status: number): void {
		if (status === lua.LUA_OK) return;
		const L = this.#L;
		const said = lauxlib.luaL_tolstring(L, -1);
		const words = said ? to_jsstring(said) : 'Failed';
		lua.lua_pop(L, 2);
		throw new LuaProblem(words);
	}

	#limit(L: LuaState, steps = STEPS): void {
		lua.lua_sethook(
			L,
			(from: LuaState) => {
				if (Date.now() <= this.#until) return;
				// Every step from here fails, so a script that catches its problems ends as well.
				this.#limit(from, 1);
				this.#stopped = true;
				lauxlib.luaL_error(from, to_luastring('This took too long, so it was stopped'));
			},
			lua.LUA_MASKCOUNT,
			steps
		);
	}

	#push(L: LuaState, value: LuaValue): void {
		lauxlib.luaL_checkstack(L, 8, null);
		if (value === undefined || value === null) lua.lua_pushnil(L);
		else if (typeof value === 'boolean') lua.lua_pushboolean(L, value);
		else if (typeof value === 'number') lua.lua_pushnumber(L, value);
		else if (typeof value === 'string') lua.lua_pushstring(L, to_luastring(value));
		else if (isLuaFunction(value)) lua.lua_rawgeti(L, lua.LUA_REGISTRYINDEX, value.fn);
		else if (isThing(value)) this.#made(L, '__thing', value.guid);
		else if (isPlayer(value)) this.#made(L, '__player', value.player);
		else if (Array.isArray(value)) {
			lua.lua_createtable(L, value.length, 0);
			value.forEach((item, i) => {
				this.#push(L, item);
				lua.lua_rawseti(L, -2, i + 1);
			});
		} else {
			const vector = has(value, 'x') && has(value, 'y') && has(value, 'z');
			const colour = has(value, 'r') && has(value, 'g') && has(value, 'b');
			if (vector || colour) lua.lua_getglobal(L, to_luastring(vector ? '__vector' : '__color'));
			lua.lua_createtable(L, 0, 8);
			for (const [key, item] of Object.entries(value)) {
				if (key.startsWith(NUMBERED)) this.#push(L, Number(key.slice(1)));
				else lua.lua_pushstring(L, to_luastring(key));
				this.#push(L, item);
				lua.lua_rawset(L, -3);
			}
			if (vector || colour) lua.lua_call(L, 1, 1);
		}
	}

	#made(L: LuaState, maker: string, name: string): void {
		lua.lua_getglobal(L, to_luastring(maker));
		lua.lua_pushstring(L, to_luastring(name));
		lua.lua_call(L, 1, 1);
	}

	/** The tables being read now, and how many this value had so far. */
	readonly #within = new Set<unknown>();
	#tables = 0;

	#read(L: LuaState, at: number, depth = 0): LuaValue {
		switch (lua.lua_type(L, at)) {
			case lua.LUA_TBOOLEAN:
				return lua.lua_toboolean(L, at);
			case lua.LUA_TNUMBER:
				return lua.lua_tonumber(L, at);
			case lua.LUA_TSTRING:
				return to_jsstring(lua.lua_tostring(L, at)!, undefined, undefined, true);
			case lua.LUA_TFUNCTION:
				lua.lua_pushvalue(L, at);
				return { fn: lauxlib.luaL_ref(L, lua.LUA_REGISTRYINDEX) };
			case lua.LUA_TTABLE:
				return this.#readTable(L, lua.lua_absindex(L, at), depth);
			default:
				return undefined;
		}
	}

	#readTable(L: LuaState, at: number, depth: number): LuaValue {
		if (!depth) this.#tables = 0;
		const self = lua.lua_topointer(L, at);
		// One that holds itself is read once.
		if (depth > DEEPEST || ++this.#tables > MOST_TABLES || this.#within.has(self)) return undefined;
		this.#within.add(self);
		try {
			return this.#readFields(L, at, depth);
		} finally {
			this.#within.delete(self);
		}
	}

	#readFields(L: LuaState, at: number, depth: number): LuaValue {
		lauxlib.luaL_checkstack(L, 8, null);
		const raw = (name: string): LuaValue => {
			lua.lua_pushstring(L, to_luastring(name));
			lua.lua_rawget(L, at);
			const value = lua.lua_type(L, -1) === lua.LUA_TSTRING ? this.#read(L, -1) : undefined;
			lua.lua_pop(L, 1);
			return value;
		};
		if (lua.lua_getmetatable(L, at)) {
			lua.lua_pop(L, 1);
			const [guid, color] = [raw('guid'), raw('color')];
			if (typeof guid === 'string') return { guid };
			if (typeof color === 'string') return { player: color };
		}
		const length = lua.lua_rawlen(L, at);
		const list: LuaValue[] = [];
		const named: Record<string, LuaValue> = {};
		let others = 0;
		lua.lua_pushnil(L);
		while (lua.lua_next(L, at)) {
			const value = this.#read(L, -1, depth + 1);
			lua.lua_pop(L, 1);
			const numbered = lua.lua_type(L, -1) === lua.LUA_TNUMBER;
			const key = numbered ? lua.lua_tonumber(L, -1) : this.#read(L, -1);
			if (numbered && Number.isInteger(key) && (key as number) > 0 && (key as number) <= length)
				list[(key as number) - 1] = value;
			else others++;
			if (typeof key === 'string') named[key] = value;
			else if (typeof key === 'number') named[NUMBERED + key] = value;
		}
		return length && !others ? list : named;
	}
}
