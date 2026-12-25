import { describe, expect, it } from 'vitest';
import { SPECIAL_RULES } from '#lib/core/testing/special-rules/index.ts';
import { shortJson } from './short-json.ts';

describe('JSON laid out to be read', () => {
	it('keeps what fits on one line together', () => {
		const file = {
			name: 'House',
			games: [{ id: 'botc', version: 1 }],
			none: [],
			empty: {},
			left: undefined,
			text: [
				'A long sentence that goes on for longer than one line of the file may be, on its own.'
			]
		};
		expect(shortJson(file)).toBe(`{
  "name": "House",
  "games": [{ "id": "botc", "version": 1 }],
  "none": [],
  "empty": {},
  "text": [
    "A long sentence that goes on for longer than one line of the file may be, on its own."
  ]
}`);
	});

	it('reads back as the same value', () => {
		for (const value of [...SPECIAL_RULES, [], {}, 'x', null, [1, [2, { a: null }]]])
			expect(JSON.parse(shortJson(value))).toEqual(value);
	});
});
