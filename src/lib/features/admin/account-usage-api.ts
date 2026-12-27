import { fetchWithTimeout } from '#lib/ui/fetch.ts';
import {
	ADMIN_PERSON_USAGE_API,
	ADMIN_USAGE_API,
	type PersonUsage,
	type UsageList
} from '#lib/core/protocol/admin/usage-protocol.ts';

async function ask<T>(path: string, body: unknown): Promise<T> {
	const response = await fetchWithTimeout(path, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify(body)
	});
	if (!response.ok) throw new Error(`HTTP ${response.status}`);
	return (await response.json()) as T;
}

/** What every account used in a month, this one if none is named. */
export const loadUsage = (month?: string) => ask<UsageList>(ADMIN_USAGE_API, { month });

/** One account's last six months. The admin log says it was opened. */
export const loadPersonUsage = (account: string) =>
	ask<PersonUsage>(ADMIN_PERSON_USAGE_API, { account });
