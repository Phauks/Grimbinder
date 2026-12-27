import {
	ADMIN_LOAD_API,
	ADMIN_LOAD_EMAILS_API,
	type LoadPeriod,
	type LoadReport,
	type LoadSettings
} from '#lib/core/protocol/admin/load-protocol.ts';
import { fetchWithTimeout } from '#lib/ui/fetch.ts';

async function ask<T>(path: string, body: unknown): Promise<T> {
	const response = await fetchWithTimeout(path, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify(body)
	});
	if (!response.ok) throw new Error(`HTTP ${response.status}`);
	return (await response.json()) as T;
}

/** How busy the server was, for an admin account. */
export const loadReport = (period: LoadPeriod): Promise<LoadReport> =>
	ask(ADMIN_LOAD_API, { period });

export const saveLoadEmails = (settings: LoadSettings): Promise<LoadSettings> =>
	ask(ADMIN_LOAD_EMAILS_API, settings);
