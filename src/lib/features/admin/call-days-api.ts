import { fetchWithTimeout } from '#lib/ui/fetch.ts';
import {
	ADMIN_CALL_DAYS_API,
	type CallDay,
	type CallDays
} from '#lib/core/protocol/admin/call-days-protocol.ts';

/** Every day's call data there is, for an admin account. */
export async function loadCallDays(): Promise<CallDay[]> {
	const response = await fetchWithTimeout(ADMIN_CALL_DAYS_API, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: '{}'
	});
	if (!response.ok) throw new Error(`HTTP ${response.status}`);
	return ((await response.json()) as CallDays).days;
}
