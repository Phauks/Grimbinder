/**
 * What the Terms say is not allowed, as what a report says is wrong and as the rule an admin
 * says was broken. One list, so a report, the answer to it and the Terms page
 * (src/routes/terms) speak of the same things.
 */
export const REPORT_RULES = [
	'minors',
	'intimate',
	'harassment',
	'private',
	'sexual',
	'violence',
	'pretending',
	'ownership',
	'spam',
	'other'
] as const;
export type ReportRule = (typeof REPORT_RULES)[number];

export function isReportRule(value: unknown): value is ReportRule {
	return (REPORT_RULES as readonly unknown[]).includes(value);
}

/** The Terms promise intimate pictures are gone this long after a request. */
export const REMOVAL_MS = 48 * 60 * 60 * 1000;
/** What is wrong that has that limit: the worst things a report can be about. */
const TIMED: readonly ReportRule[] = ['minors', 'intimate'];

/** When a report must have been acted on; undefined when it has no limit. */
export function reportDue(report: { rule?: ReportRule; createdAt: number }): number | undefined {
	return report.rule && TIMED.includes(report.rule) ? report.createdAt + REMOVAL_MS : undefined;
}

/** Reports in the order to answer them: the nearest limit first, then the newest. */
export function byDue<R extends { rule?: ReportRule; createdAt: number }>(
	reports: readonly R[]
): R[] {
	const due = (report: R) => reportDue(report) ?? Infinity;
	return [...reports].sort((a, b) => {
		const [first, second] = [due(a), due(b)];
		return first === second ? b.createdAt - a.createdAt : first - second;
	});
}
