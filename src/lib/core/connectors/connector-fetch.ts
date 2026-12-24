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
	readConnectorScript,
	type ConnectorFile,
	type ConnectorPage,
	type ConnectorScript
} from './connector-file.ts';
import { connectorSearchUrl } from './connector-search.ts';
import { relaxJson } from '#lib/core/data/relaxed-json.ts';
import { openAddress, pageOfId } from './connector-open.ts';
import { readVersionIds, versionAddress, versionsAddress } from './connector-versions.ts';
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

type Answer = { ok: true; body: unknown } | { ok: false; problem: string; status?: number };

/** One JSON answer from a site, within the limits; `url` is already one a connector may reach. */
async function askSite(
	url: string,
	max: number,
	fetcher: typeof fetch,
	userAgent: string
): Promise<Answer> {
	const host = new URL(url).hostname;
	let response: Response;
	try {
		response = await fetcher(url, {
			headers: { 'User-Agent': userAgent, Accept: 'application/json' },
			redirect: 'manual',
			signal: AbortSignal.timeout(CONNECTOR_TIMEOUT_MS)
		});
	} catch {
		return { ok: false, problem: `${host} did not answer.` };
	}
	if (response.status >= 300 && response.status < 400) {
		return { ok: false, problem: `${host} sent the list somewhere else.` };
	}
	if (!response.ok) {
		return {
			ok: false,
			problem: `${host} answered ${response.status}.`,
			status: response.status
		};
	}
	const text = await readCapped(response, max);
	if (text === undefined) return { ok: false, problem: `${host} sent too much.` };
	try {
		// Script files are often edited by hand.
		return { ok: true, body: JSON.parse(relaxJson(text.replace(/^\uFEFF/, ''))) };
	} catch {
		return { ok: false, problem: `${host} did not send a list.` };
	}
}

/** Asks a connector's site with `fetcher` (the Worker's own fetch), and reads its answer. */
export async function fetchConnector(
	file: Pick<ConnectorFile, 'url' | 'fields' | 'search' | 'open'>,
	fetcher: typeof fetch,
	userAgent: string,
	ask?: ConnectorAsk
): Promise<ConnectorFetchResult> {
	const url = connectorUrl(file.url);
	if (!url) return { ok: false, problem: 'This connector links somewhere it may not reach.' };
	const searching = file.search && ask;
	const answer = await askSite(
		searching ? connectorSearchUrl(url, file.search!, ask.query, ask.page) : url,
		searching ? MAX_CONNECTOR_PAGE_BYTES : MAX_CONNECTOR_BYTES,
		fetcher,
		userAgent
	);
	// Some sites answer 404 for a page past the end.
	if (searching && ask.page > 1 && !answer.ok && answer.status === 404) {
		return { ok: true, found: { scripts: [], hasMore: false } };
	}
	if (!answer.ok) return { ok: false, problem: answer.problem };
	const found = readConnectorPage(answer.body, file.fields, file.open);
	// A list that isn't searched comes whole.
	return { ok: true, found: searching ? found : { ...found, hasMore: false } };
}

/** What a site has of one script: its versions, newest first, and the one asked for. */
export interface ConnectorSiteScript {
	versions: string[];
	script?: ConnectorScript;
}

/**
 * One script's versions, and one of them when `want` says so: `latest`, or a version's name. A
 * version the site doesn't list is a problem, not another version in its place.
 */
export async function fetchConnectorScript(
	file: Pick<ConnectorFile, 'url' | 'fields' | 'versions'>,
	fetcher: typeof fetch,
	userAgent: string,
	number: number,
	want?: string
): Promise<{ ok: true; found: ConnectorSiteScript } | { ok: false; problem: string }> {
	const { versions: part } = file;
	const listUrl = part && connectorUrl(versionsAddress(part, number));
	if (!listUrl) return { ok: false, problem: 'This connector has no versions.' };
	const listed = await askSite(listUrl, MAX_CONNECTOR_BYTES, fetcher, userAgent);
	if (!listed.ok) return listed;
	const ids = readVersionIds(listed.body, part);
	const versions = ids.map((v) => v.version);
	if (want === undefined) return { ok: true, found: { versions } };
	const id = (want === 'latest' ? ids[0] : ids.find((v) => v.version === want))?.id;
	const url = id === undefined ? undefined : connectorUrl(versionAddress(part, id));
	const host = new URL(listUrl).hostname;
	if (!url) return { ok: false, problem: `${host} doesn’t have that version.` };
	const one = await askSite(url, MAX_CONNECTOR_BYTES, fetcher, userAgent);
	if (!one.ok) return one;
	const script = readConnectorScript(one.body, file.fields);
	return script
		? { ok: true, found: { versions, script } }
		: { ok: false, problem: `${host} did not send a script.` };
}

/** One script a list only named, by its id. */
export async function openConnectorScript(
	file: Pick<ConnectorFile, 'fields' | 'open'>,
	fetcher: typeof fetch,
	userAgent: string,
	id: string
): Promise<{ ok: true; found: ConnectorSiteScript } | { ok: false; problem: string }> {
	const { open, fields = {} } = file;
	const url = open && connectorUrl(openAddress(open, id));
	if (!url) return { ok: false, problem: 'This connector has no such script.' };
	const answer = await askSite(url, MAX_CONNECTOR_BYTES, fetcher, userAgent);
	if (!answer.ok) return { ok: false, problem: answer.problem };
	const script = readConnectorScript(answer.body, fields);
	if (!script) return { ok: false, problem: `${new URL(url).hostname} did not send a script.` };
	const page = connectorUrl(pageOfId(fields, id));
	return {
		ok: true,
		found: {
			versions: [],
			script: { ...script, ...(page ? { page } : {}) }
		}
	};
}
