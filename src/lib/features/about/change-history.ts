import { fetchJson, SLOW_FETCH_TIMEOUT_MS } from '#lib/ui/fetch.ts';
import { CHANGE_HISTORY_PATH, parseHistory, type ChangeHistory } from './changelog.ts';

/** Every merged change, from the server; null when it can't be reached. */
export async function fetchHistory(): Promise<ChangeHistory | null> {
	try {
		const { response, body } = await fetchJson(CHANGE_HISTORY_PATH, {
			timeoutMs: SLOW_FETCH_TIMEOUT_MS
		});
		return response.ok ? parseHistory(body) : null;
	} catch {
		return null;
	}
}
