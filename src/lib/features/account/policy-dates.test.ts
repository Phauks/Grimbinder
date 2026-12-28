import { describe, expect, it } from 'vitest';
import { CHECKED } from '../../../routes/security-and-rules/facts.ts';
import { lastUpdated, POLICY_CHANGED } from './policy-dates.ts';

// Trevor (2026-12-25), of a Terms page "last updated" three weeks ahead: "Impossible date".

describe('the dates the Terms, privacy and Security pages show', () => {
	it.each([...Object.entries(POLICY_CHANGED), ['security', CHECKED]])(
		'%s: a real moment that has already come',
		(_page, at) => {
			expect(Date.parse(at)).not.toBeNaN();
			expect(Date.parse(at)).toBeLessThanOrEqual(Date.now());
		}
	);

	it('gives a policy change to the minute, so it can be the right day everywhere', () => {
		for (const at of Object.values(POLICY_CHANGED))
			expect(at).toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d\dZ$/);
	});

	it('shows the day it was where the reader is', () => {
		const at = new Date(POLICY_CHANGED.terms);
		for (const timeZone of ['America/New_York', 'UTC', 'Asia/Tokyo']) {
			const day = at.toLocaleDateString('en-GB', { day: 'numeric', timeZone });
			expect(lastUpdated('terms', timeZone).split(' ')[0]).toBe(day);
		}
	});
});
