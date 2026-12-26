import {
	SITE_STATUS_API,
	type SiteProblems
} from '#lib/core/protocol/admin/site-status-protocol.ts';
import type { Problem, ProblemChange } from '#lib/core/status/status.ts';
import { fetchWithTimeout } from '#lib/ui/fetch.ts';

/** The status page's problems, after `change` when there is one; throws when it can't be done. */
export async function siteProblems(change?: ProblemChange): Promise<Problem[]> {
	const response = await fetchWithTimeout(SITE_STATUS_API, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify(change ?? {})
	});
	if (!response.ok) throw new Error(`HTTP ${response.status}`);
	return ((await response.json()) as SiteProblems).problems;
}
