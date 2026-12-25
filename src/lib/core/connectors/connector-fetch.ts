/**
 * How our server reads a connector's list, or one page of its search (security review, 2026-12-18: "any https site with
 * strict limits"): only the link a published connector holds, https to a named host, no
 * redirects, a few seconds, at most `MAX_CONNECTOR_BYTES`, JSON only. What comes back is cut
 * down to scripts (`readConnectorPage`) before it reaches the app.
 */
import {
	connectorUrl,
	MAX_CONNECTOR_BYTES,
	MAX_CONNECTOR_PAGE_BYTES,
	readConnectorPage,
	type ConnectorFile,
	type ConnectorPage
} from './connector-file.ts';
import { connectorSearchUrl } from './connector-search.ts';
import type { ScriptQuery } from './script-query.ts';

/** How long the site has to answer. */
export const CONNECTOR_TIMEOUT_MS = 8000;

export type ConnectorFetchResult =
	{ ok: true; found: ConnectorPage } | { ok: false; problem: string };

/** The body as text, or undefined once it passes `max` bytes. */
async function readCapped(response: Response, max: number): Promise<string | undefined> {
	const reader = response.body?.getReader();
	if (!reader) return '';
	const chunks: Uint8Array[] = [];
	let size = 0;
	for (;;) {
		const { done, value } = await reader.read();
		if (done) break;
		size += value.byteLength;
		if (size > max) {
			await reader.cancel();
			return undefined;
		}
		chunks.push(value);
	}
	const all = new Uint8Array(size);
	let at = 0;
	for (const chunk of chunks) {
		all.set(chunk, at);
		at += chunk.byteLength;
	}
	return new TextDecoder().decode(all);
}

/** One page of a search, for a connector that searches. */
export interface ConnectorAsk {
	query: ScriptQuery;
	page: number;
}

/** Asks a connector's site with `fetcher` (the Worker's own fetch), and reads its answer. */
export async function fetchConnector(
	file: Pick<ConnectorFile, 'url' | 'fields' | 'search'>,
	fetcher: typeof fetch,
	userAgent: string,
	ask?: ConnectorAsk
): Promise<ConnectorFetchResult> {
	const url = connectorUrl(file.url);
	if (!url) return { ok: false, problem: 'This connector links somewhere it may not reach.' };
	const host = new URL(url).hostname;
	const searching = file.search && ask;
	let response: Response;
	try {
		response = await fetcher(
			searching ? connectorSearchUrl(url, file.search!, ask.query, ask.page) : url,
			{
				headers: { 'User-Agent': userAgent, Accept: 'application/json' },
				redirect: 'manual',
				signal: AbortSignal.timeout(CONNECTOR_TIMEOUT_MS)
			}
		);
	} catch {
		return { ok: false, problem: `${host} did not answer.` };
	}
	if (response.status >= 300 && response.status < 400) {
		return { ok: false, problem: `${host} sent the list somewhere else.` };
	}
	// Some sites answer 404 for a page past the end.
	if (searching && ask.page > 1 && response.status === 404) {
		return { ok: true, found: { scripts: [], hasMore: false } };
	}
	if (!response.ok) return { ok: false, problem: `${host} answered ${response.status}.` };
	const text = await readCapped(
		response,
		searching ? MAX_CONNECTOR_PAGE_BYTES : MAX_CONNECTOR_BYTES
	);
	if (text === undefined) return { ok: false, problem: `${host} sent too much.` };
	let parsed: unknown;
	try {
		parsed = JSON.parse(text.replace(/^\uFEFF/, ''));
	} catch {
		return { ok: false, problem: `${host} did not send a list.` };
	}
	const found = readConnectorPage(parsed, file.fields);
	// A list that isn't searched comes whole.
	return { ok: true, found: searching ? found : { ...found, hasMore: false } };
}
