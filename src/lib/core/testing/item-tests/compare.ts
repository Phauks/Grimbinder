/**
 * How a check's expected value meets the engine's answer (`format.ts`): `is` is equal,
 * `matches` has the expected fields (an object may have more; a list matches item by item),
 * `includes` is a list with an item that matches, and `contains` is text with the expected text
 * in it or a list with an item equal to it.
 */
import type { Expectation } from './format.ts';

export function equal(actual: unknown, expected: unknown): boolean {
	if (Object.is(actual, expected)) return true;
	if (Array.isArray(actual) && Array.isArray(expected)) {
		return actual.length === expected.length && actual.every((a, i) => equal(a, expected[i]));
	}
	if (
		isRecord(actual) &&
		isRecord(expected) &&
		!Array.isArray(actual) &&
		!Array.isArray(expected)
	) {
		const keys = Object.keys(actual).filter((k) => actual[k] !== undefined);
		const want = Object.keys(expected).filter((k) => expected[k] !== undefined);
		return keys.length === want.length && want.every((k) => equal(actual[k], expected[k]));
	}
	return false;
}

export function matches(actual: unknown, expected: unknown): boolean {
	if (Array.isArray(expected)) {
		return (
			Array.isArray(actual) &&
			actual.length === expected.length &&
			expected.every((e, i) => matches(actual[i], e))
		);
	}
	if (isRecord(expected)) {
		return (
			isRecord(actual) &&
			!Array.isArray(actual) &&
			Object.entries(expected).every(([k, e]) => matches(actual[k], e))
		);
	}
	return equal(actual, expected);
}

export function meets(expect: Expectation, actual: unknown, expected: unknown): boolean {
	switch (expect) {
		case 'is':
			return equal(actual, expected);
		case 'matches':
			return matches(actual, expected);
		case 'includes':
			return Array.isArray(actual) && actual.some((a) => matches(a, expected));
		case 'contains':
			if (typeof actual === 'string')
				return typeof expected === 'string' && actual.includes(expected);
			return Array.isArray(actual) && actual.some((a) => equal(a, expected));
	}
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null;
}
