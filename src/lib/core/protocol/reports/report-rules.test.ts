import { expect, it } from 'vitest';
import { byDue, REMOVAL_MS, reportDue, type ReportRule } from './report-rules.ts';

const report = (id: number, createdAt: number, rule?: ReportRule) => ({ id, createdAt, rule });

it('gives the 48 hours of the Terms to intimate pictures and harm to children alone', () => {
	expect(reportDue(report(1, 1000, 'intimate'))).toBe(1000 + REMOVAL_MS);
	expect(reportDue(report(1, 1000, 'minors'))).toBe(1000 + REMOVAL_MS);
	expect(reportDue(report(1, 1000, 'spam'))).toBeUndefined();
	expect(reportDue(report(1, 1000))).toBeUndefined();
});

it('lists the nearest limit first, then the newest', () => {
	const reports = [
		report(1, 100),
		report(2, 400, 'spam'),
		report(3, 300, 'intimate'),
		report(4, 200, 'minors')
	];
	expect(byDue(reports).map((r) => r.id)).toEqual([4, 3, 2, 1]);
});
