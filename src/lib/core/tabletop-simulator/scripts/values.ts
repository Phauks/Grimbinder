/** Reading what a script hands a command: anything at all, in the ways makers write it. */
import { isLuaFunction, isPlayer, isThing, NUMBERED, type LuaValue } from './lua.ts';
import type { Place } from '../lying.ts';

export type Table = { [key: string]: LuaValue };

/** Its named fields; a list, a function or an object has none. */
export const table = (value: LuaValue): Table =>
	typeof value === 'object' &&
	!Array.isArray(value) &&
	!isLuaFunction(value) &&
	!isThing(value) &&
	!isPlayer(value)
		? value
		: // `{ guid = '0edac2' }` and nothing else reads the same as the object itself.
			typeof value === 'object' && isThing(value)
			? { guid: value.guid }
			: {};
export const list = (value: LuaValue): LuaValue[] => (Array.isArray(value) ? value : []);
export const words = (value: LuaValue): string =>
	value === undefined ? '' : typeof value === 'object' ? '' : String(value);
export function num(value: LuaValue, otherwise: number): number {
	const read = typeof value === 'string' ? Number(value) : value;
	return typeof read === 'number' && Number.isFinite(read) ? read : otherwise;
}

/** A place or a turn, as `{x=, y=, z=}` or `{1, 2, 3}`, with what it leaves out as it was. */
export function place(value: LuaValue, was: Place): Place {
	if (typeof value !== 'object') return was;
	const at = Array.isArray(value) ? value : [];
	const by = table(value);
	const part = (name: 'x' | 'y' | 'z', i: number) =>
		num(by[name] ?? by[NUMBERED + (i + 1)] ?? at[i], was[name]);
	return { x: part('x', 0), y: part('y', 1), z: part('z', 2) };
}
export const isPlace = (value: LuaValue): boolean => typeof value === 'object';

const COLORS: Record<string, readonly [number, number, number]> = {
	white: [1, 1, 1],
	brown: [0.443, 0.231, 0.09],
	red: [0.856, 0.1, 0.094],
	orange: [0.956, 0.392, 0.113],
	yellow: [0.905, 0.898, 0.172],
	green: [0.192, 0.701, 0.168],
	teal: [0.129, 0.694, 0.607],
	blue: [0.118, 0.53, 1],
	purple: [0.627, 0.125, 0.941],
	pink: [0.96, 0.439, 0.807],
	grey: [0.5, 0.5, 0.5],
	gray: [0.5, 0.5, 0.5],
	black: [0.25, 0.25, 0.25]
};
/** A colour of theirs by its name. */
export function colorNamed(name: string): Table | undefined {
	const found = COLORS[name.toLowerCase()];
	return found && { r: found[0], g: found[1], b: found[2], a: 1 };
}

/** A colour as `#rrggbb`, given as shares of red, green and blue or by its name; its own alpha. */
export function color(value: LuaValue): { hex: string; alpha: number } | undefined {
	const by = typeof value === 'string' ? (colorNamed(value) ?? {}) : table(value);
	const at = list(value);
	const parts = (['r', 'g', 'b'] as const).map((name, i) => num(by[name] ?? at[i], -1));
	if (parts.some((part) => part < 0)) return undefined;
	const hex = parts
		.map((part) =>
			Math.round(Math.min(part, 1) * 255)
				.toString(16)
				.padStart(2, '0')
		)
		.join('');
	return { hex: `#${hex}`, alpha: num(by.a ?? at[3], 1) };
}
