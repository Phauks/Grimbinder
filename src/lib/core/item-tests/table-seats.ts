/**
 * What the tests of every game the app runs at a table share (elections, one night games): a
 * seat is its place in the cast or a role, the first seat cast with it, written "@2" or
 * "@lookout" in a free-form value; answers name seats by place, as the games themselves do.
 */
import { isObject } from '#lib/core/data/validate.ts';

export type SeatRef = number | string;

export const isText = (value: unknown): value is string =>
	typeof value === 'string' && value !== '';

export const seatProblem = (value: unknown, seats: number): string | undefined =>
	isText(value) || (Number.isInteger(value) && (value as number) >= 0 && (value as number) < seats)
		? undefined
		: 'a seat: its place in the cast (0 is the first) or a role in the cast';

export const seatsProblem = (value: unknown, seats: number): string | undefined =>
	Array.isArray(value) ? value.map((v) => seatProblem(v, seats)).find(Boolean) : 'a list of seats';

export const flagProblem = (value: unknown) => (value === true ? undefined : 'true');

/** The place `ref` names among the seats' roles; throws when the cast has no such seat. */
export function castSeat(roles: readonly string[], ref: SeatRef): number {
	const seat = typeof ref === 'number' ? ref : roles.indexOf(ref);
	if (seat < 0 || seat >= roles.length) throw new Error(`no seat "${ref}" in the cast`);
	return seat;
}

/** The value with each "@lookout" or "@2" text as the place it names, once a game is in play. */
export function withPlaces(
	value: unknown,
	placeOf: ((ref: SeatRef) => number) | undefined
): unknown {
	if (!placeOf) return value;
	if (typeof value === 'string' && value.startsWith('@')) {
		const ref = value.slice(1);
		return placeOf(/^\d+$/.test(ref) ? Number(ref) : ref);
	}
	if (Array.isArray(value)) return value.map((v) => withPlaces(v, placeOf));
	if (isObject(value))
		return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, withPlaces(v, placeOf)]));
	return value;
}

/** An answer as JSON holds it, so a tests file can write what it expects. */
export const plain = (answer: unknown): unknown => JSON.parse(JSON.stringify(answer ?? null));

/** The same shuffle every run, so a test gives the same answer each time. */
export function seeded(): () => number {
	let s = 1;
	return () => {
		s = (s * 16807) % 2147483647;
		return (s - 1) / 2147483646;
	};
}
