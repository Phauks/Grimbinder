/**
 * Seats in a test's free-form values (`format.ts`): a `do` step's command, an `any` argument or
 * a check's expected value names a seat as "@" and its place in the cast ("@2") or the
 * character first cast there ("@imp"), as `scenario` names seats. The engine's answers name
 * seats by id, so before comparing, each seat id in an answer becomes "@" and its place, and
 * each "@imp" in the expected value becomes the same.
 */
import type { Scenario } from '../scenario.ts';

const REF = /^@(.+)$/;

function refOf(text: string): number | string | undefined {
	const m = REF.exec(text);
	if (!m) return undefined;
	return /^\d+$/.test(m[1]) ? Number(m[1]) : m[1];
}

/** The value with each "@seat" text turned into that seat's id. */
export function withSeatIds(value: unknown, at: Scenario | undefined): unknown {
	return mapStrings(value, (text) => {
		const ref = refOf(text);
		if (ref === undefined) return text;
		if (!at) throw new Error(`${text} needs a cast`);
		return at.seat(ref);
	});
}

/** The expected value with each "@imp" turned into "@" and that seat's place. */
export function expectedSeats(value: unknown, at: Scenario | undefined): unknown {
	return mapStrings(value, (text) => {
		const ref = refOf(text);
		if (ref === undefined || !at) return text;
		return `@${at.seats.indexOf(at.seat(ref))}`;
	});
}

/**
 * The engine's answer as a tests file writes it: each seat id as "@" and its place, sets as
 * lists, maps as objects, and nothing (undefined) as null in a list or as the whole answer.
 */
export function answerSeats(value: unknown, at: Scenario | undefined): unknown {
	const places = new Map((at?.seats ?? []).map((id, i) => [id, `@${i}`]));
	const walk = (v: unknown): unknown => {
		if (v === undefined) return null;
		if (typeof v === 'string') return places.get(v) ?? v;
		if (v instanceof Set) return [...v].map(walk);
		if (v instanceof Map) return Object.fromEntries([...v].map(([k, x]) => [String(k), walk(x)]));
		if (Array.isArray(v)) return v.map(walk);
		if (typeof v === 'object' && v !== null) {
			return Object.fromEntries(
				Object.entries(v).flatMap(([k, x]) =>
					x === undefined ? [] : [[places.get(k) ?? k, walk(x)]]
				)
			);
		}
		return v;
	};
	return walk(value);
}

function mapStrings(value: unknown, f: (text: string) => unknown): unknown {
	if (typeof value === 'string') return f(value);
	if (Array.isArray(value)) return value.map((v) => mapStrings(v, f));
	if (typeof value === 'object' && value !== null) {
		return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, mapStrings(v, f)]));
	}
	return value;
}
