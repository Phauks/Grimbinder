/** The part of fengari that `lua.ts` uses. It ships no types; these follow Lua's own C functions. */
declare module 'fengari' {
	export interface LuaState {
		readonly __state: unique symbol;
	}
	type Text = Uint8Array;
	type Native = (L: LuaState) => number;

	export function to_luastring(text: string): Text;
	export function to_jsstring(text: Text, from?: number, to?: number, replace?: boolean): string;

	export const lua: {
		LUA_OK: number;
		LUA_REGISTRYINDEX: number;
		LUA_MASKCOUNT: number;
		LUA_TBOOLEAN: number;
		LUA_TNUMBER: number;
		LUA_TSTRING: number;
		LUA_TTABLE: number;
		LUA_TFUNCTION: number;
		lua_absindex(L: LuaState, at: number): number;
		lua_call(L: LuaState, args: number, results: number): void;
		lua_concat(L: LuaState, count: number): void;
		lua_createtable(L: LuaState, items: number, named: number): void;
		lua_error(L: LuaState): number;
		lua_getfield(L: LuaState, at: number, name: Text): number;
		lua_getglobal(L: LuaState, name: Text): number;
		lua_getmetatable(L: LuaState, at: number): boolean;
		lua_gettop(L: LuaState): number;
		lua_insert(L: LuaState, at: number): void;
		lua_next(L: LuaState, at: number): number;
		lua_pcall(L: LuaState, args: number, results: number, handler: number): number;
		lua_pop(L: LuaState, count: number): void;
		lua_pushboolean(L: LuaState, value: boolean): void;
		lua_pushcfunction(L: LuaState, run: Native): void;
		lua_pushinteger(L: LuaState, value: number): void;
		lua_pushnil(L: LuaState): void;
		lua_pushnumber(L: LuaState, value: number): void;
		lua_pushstring(L: LuaState, value: Text): void;
		lua_pushvalue(L: LuaState, at: number): void;
		lua_rawget(L: LuaState, at: number): number;
		lua_rawgeti(L: LuaState, at: number, key: number): number;
		lua_rawlen(L: LuaState, at: number): number;
		lua_topointer(L: LuaState, at: number): unknown;
		lua_rawset(L: LuaState, at: number): void;
		lua_rawseti(L: LuaState, at: number, key: number): void;
		lua_remove(L: LuaState, at: number): void;
		lua_setfield(L: LuaState, at: number, name: Text): void;
		lua_setglobal(L: LuaState, name: Text): void;
		lua_sethook(L: LuaState, run: (L: LuaState) => void, mask: number, count: number): void;
		lua_settop(L: LuaState, top: number): void;
		lua_toboolean(L: LuaState, at: number): boolean;
		lua_tonumber(L: LuaState, at: number): number;
		lua_tostring(L: LuaState, at: number): Text | null;
		lua_type(L: LuaState, at: number): number;
	};

	export const lauxlib: {
		luaL_checkstack(L: LuaState, space: number, problem: Text | null): void;
		luaL_error(L: LuaState, problem: Text): number;
		luaL_loadstring(L: LuaState, source: Text): number;
		luaL_newstate(): LuaState;
		luaL_ref(L: LuaState, table: number): number;
		luaL_requiref(L: LuaState, name: Text, open: Native, global: number): void;
		luaL_tolstring(L: LuaState, at: number): Text | null;
		luaL_unref(L: LuaState, table: number, ref: number): void;
		luaL_where(L: LuaState, level: number): void;
	};

	export const lualib: Record<
		| 'luaopen_base'
		| 'luaopen_coroutine'
		| 'luaopen_math'
		| 'luaopen_os'
		| 'luaopen_string'
		| 'luaopen_table'
		| 'luaopen_utf8',
		Native
	>;
}
