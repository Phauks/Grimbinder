import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { CLOSED_DAYS, ERASED_AT, erasedAt } from './closing.ts';

const DAY_MS = 24 * 60 * 60 * 1000;

it('erases on the first night after seven whole days', () => {
	expect(erasedAt(Date.UTC(2026, 11, 27, 4, 16))).toBe(Date.UTC(2027, 0, 3, 4, 17));
	expect(erasedAt(Date.UTC(2026, 11, 27, 4, 17))).toBe(Date.UTC(2027, 0, 3, 4, 17));
	expect(erasedAt(Date.UTC(2026, 11, 27, 4, 18))).toBe(Date.UTC(2027, 0, 4, 4, 17));
	const now = Date.UTC(2026, 11, 27, 18, 30);
	expect(erasedAt(now) - now).toBeGreaterThanOrEqual(CLOSED_DAYS * DAY_MS);
});

it('names the time the nightly job runs', () => {
	expect(readFileSync('wrangler.jsonc', 'utf8')).toContain(
		`"${ERASED_AT.minute} ${ERASED_AT.hour} * * *"`
	);
});
