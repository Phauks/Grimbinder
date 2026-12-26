import { fetchWithTimeout } from '#lib/ui/fetch.ts';
import {
	ADMIN_COUNTS_API,
	type AppCounts,
	type CountPeriod
} from '#lib/core/protocol/errors/counts-protocol.ts';

/** The counts of the last `days` days, for an admin account. */
export async function loadCounts(days: CountPeriod): Promise<AppCounts> {
	const response = await fetchWithTimeout(ADMIN_COUNTS_API, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({ days })
	});
	if (!response.ok) throw new Error(`HTTP ${response.status}`);
	return (await response.json()) as AppCounts;
}
