/**
 * How our server reads a connector's list (security review, 2026-12-18: "any https site with
 * strict limits"): only the link a published connector holds, https to a named host, no
 * redirects, a few seconds, at most `MAX_CONNECTOR_BYTES`, JSON only. What comes back is cut
 * down to scripts (`readConnectorScripts`) before it reaches the app.
 */
import {
	connectorUrl,
	MAX_CONNECTOR_BYTES,
	readConnectorScripts,
	type ConnectorScript
} from './connector-file.ts';

/** How long the site has to answer. */
export const CONNECTOR_TIMEOUT_MS = 8000;

export type ConnectorFetchResult =
	{ ok: true; scripts: ConnectorScript[] } | { ok: false; problem: string };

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

/** Fetches and reads a connector's list with `fetcher` (the Worker's own fetch). */
export async function fetchConnectorList(
	link: string,
	fetcher: typeof fetch,
	userAgent: string
): Promise<ConnectorFetchResult> {
	const url = connectorUrl(link);
	if (!url) return { ok: false, problem: 'This connector links somewhere it may not reach.' };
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
	if (!response.ok) return { ok: false, problem: `${host} answered ${response.status}.` };
	const text = await readCapped(response, MAX_CONNECTOR_BYTES);
	if (text === undefined) return { ok: false, problem: `${host} sent too much.` };
	let parsed: unknown;
	try {
		parsed = JSON.parse(text.replace(/^\uFEFF/, ''));
	} catch {
		return { ok: false, problem: `${host} did not send a list.` };
	}
	return { ok: true, scripts: readConnectorScripts(parsed) };
}
