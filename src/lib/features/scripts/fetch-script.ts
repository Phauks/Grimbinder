/**
 * Getting script text from a file, a link or BotC Scripts. Each returns the text (or parsed
 * JSON) plus where it came from, or throws a `ScriptFetchError` with a message for the
 * Storyteller. Design: 08-script-loading.md §5.2.
 */
import { t } from '#lib/i18n/locale.svelte.ts';
import { fetchJson, fetchWithTimeout } from '#lib/ui/fetch.ts';
import {
	proxyPath,
	readProxiedSearchPage,
	readProxiedVersion,
	scriptPdfUrl,
	searchPath,
	withSiteDetails,
	type BotcScriptsQuery,
	type BotcScriptsRef,
	type BotcScriptsSearchPage
} from './botcscripts-api.ts';
import { bloodstarPage, bloodstarScriptPath, type BloodstarScript } from './bloodstar-api.ts';
import { homebrewScriptPage, homebrewScriptPath } from './homebrew-scripts-api.ts';
import { libraryConnectors } from './library-connectors.svelte.ts';
import { fetchSiteScript } from '#lib/features/workshop/workshop-api.ts';
import type { ScriptSource } from './saved-scripts.ts';
import type { LinkTarget } from './script-links.ts';
import { decodeScriptToolPayload, ScriptToolLinkError } from './script-tool-link.ts';

/** Scripts are a few KB; a 201-character homebrew script is still far below this. */
const MAX_SCRIPT_BYTES = 1_000_000;

export class ScriptFetchError extends Error {
	constructor(
		message: string,
		/** For a blocked link: the page to open so the Storyteller can copy the JSON. */
		readonly openUrl?: string
	) {
		super(message);
		this.name = 'ScriptFetchError';
	}
}

export interface FetchedScript {
	text: string;
	source: ScriptSource;
	/** A PDF of the script its source publishes, for Print: linked, never copied. */
	pdf?: string;
}

const tooLarge = () => new ScriptFetchError(t('scripts.error.tooLarge'));

/** Files that are plainly not script JSON (pictures, audio, video, PDFs, archives). */
const NOT_TEXT = /^(image|audio|video|font)\/|^application\/(pdf|zip|gzip|x-7z|x-rar|vnd\.)/;

export async function readScriptFile(file: File): Promise<FetchedScript> {
	if (NOT_TEXT.test(file.type)) {
		throw new ScriptFetchError(t('scripts.error.notScript', { name: file.name }));
	}
	if (file.size > MAX_SCRIPT_BYTES) throw tooLarge();
	return { text: await file.text(), source: { kind: 'file', fileName: file.name } };
}

async function fetchLink(url: string, shownUrl: string): Promise<FetchedScript> {
	let response: Response;
	try {
		response = await fetchWithTimeout(url, { credentials: 'omit', redirect: 'follow' });
	} catch {
		// A CORS refusal and being offline look the same to a page.
		throw new ScriptFetchError(
			navigator.onLine === false ? t('scripts.error.offline') : t('scripts.error.blocked'),
			shownUrl
		);
	}
	if (!response.ok) {
		throw new ScriptFetchError(t('scripts.error.http', { status: response.status }), shownUrl);
	}
	const text = await response.text();
	if (text.length > MAX_SCRIPT_BYTES) throw tooLarge();
	return { text, source: { kind: 'link', url: shownUrl } };
}

async function fetchBotcScripts(ref: BotcScriptsRef): Promise<FetchedScript> {
	let response: Response;
	let body: unknown;
	try {
		({ response, body } = await fetchJson(proxyPath(ref)));
	} catch {
		throw new ScriptFetchError(t('scripts.error.botcUnreachable'));
	}
	if (!response.ok) {
		const message =
			typeof body === 'object' && body !== null && 'error' in body && typeof body.error === 'string'
				? body.error
				: t('scripts.error.botcLookup', { status: response.status });
		throw new ScriptFetchError(message);
	}
	const version = readProxiedVersion(body);
	if (!version) throw new ScriptFetchError(t('scripts.error.botcUnexpected'));
	return {
		text: JSON.stringify(withSiteDetails(version)),
		source: { kind: 'botcscripts', scriptId: version.scriptId, version: version.version },
		...(version.pdf ? { pdf: scriptPdfUrl(version.scriptId, version.version) } : {})
	};
}

/** One version of a script on the site of a connector in the Library, through our Worker. */
async function fetchFromConnector(
	target: Extract<LinkTarget, { kind: 'connector' }>
): Promise<FetchedScript> {
	const { item } = target;
	const ref = 'id' in target ? { id: target.id } : { number: target.number };
	const wanted = 'id' in target ? undefined : target.version;
	const connector = libraryConnectors.get(item);
	if (!connector) throw new ScriptFetchError(t('scripts.error.connectorGone'));
	const { script } = await fetchSiteScript(
		item,
		connector.version,
		'id' in ref ? ref : { ...ref, version: wanted ?? 'latest' }
	).catch((e: unknown) => {
		throw new ScriptFetchError(e instanceof Error ? e.message : String(e));
	});
	if (!script) throw new ScriptFetchError(t('scripts.error.connectorNoScript'));
	const { version = wanted, page } = script;
	return {
		text: JSON.stringify(withSiteDetails({ ...script, content: script.json })),
		source: {
			kind: 'connector',
			item,
			name: connector.file.name,
			...ref,
			...(version ? { version } : {}),
			...(page ? { page } : {})
		}
	};
}

/** One BOTC HomeBrew Wiki script in TPI's format, through our Worker. */
export async function fetchHomebrewScript(slug: string): Promise<FetchedScript> {
	const page = homebrewScriptPage(slug);
	let response: Response;
	try {
		response = await fetchWithTimeout(homebrewScriptPath(slug));
	} catch {
		throw new ScriptFetchError(
			navigator.onLine === false ? t('scripts.error.offline') : t('scripts.error.blocked'),
			page
		);
	}
	if (!response.ok) {
		throw new ScriptFetchError(t('scripts.error.http', { status: response.status }), page);
	}
	const text = await response.text();
	if (text.length > MAX_SCRIPT_BYTES) throw tooLarge();
	return { text, source: { kind: 'link', url: page, page } };
}

/**
 * One Bloodstar Clocktica script, through our Worker (the site sends no CORS headers). Saved
 * with the site's new address, so a link from its old one keeps working.
 */
export async function fetchBloodstarScript(script: BloodstarScript): Promise<FetchedScript> {
	const page = bloodstarPage(script);
	let response: Response;
	try {
		response = await fetchWithTimeout(bloodstarScriptPath(script));
	} catch {
		throw new ScriptFetchError(
			navigator.onLine === false ? t('scripts.error.offline') : t('scripts.error.blocked'),
			page
		);
	}
	if (!response.ok) {
		throw new ScriptFetchError(t('scripts.error.http', { status: response.status }), page);
	}
	const text = await response.text();
	if (text.length > MAX_SCRIPT_BYTES) throw tooLarge();
	return { text, source: { kind: 'link', url: page, page } };
}

/** Loads whatever `resolveLink` decided. */
export function fetchLinkTarget(target: LinkTarget, typed: string): Promise<FetchedScript> {
	switch (target.kind) {
		case 'invalid':
			return Promise.reject(new ScriptFetchError(target.message));
		case 'botcscripts':
			return fetchBotcScripts(target.ref);
		case 'connector':
			return fetchFromConnector(target);
		case 'bloodstar':
			return fetchBloodstarScript(target.script);
		case 'scripttool':
			return decodeScriptToolPayload(target.payload).then(
				(text) => ({ text, source: { kind: 'link', url: target.url } }),
				(e: unknown) => {
					throw e instanceof ScriptToolLinkError
						? new ScriptFetchError(
								t(
									e.reason === 'tooLarge'
										? 'scripts.error.scriptTooLarge'
										: 'scripts.error.scriptToolDamaged'
								)
							)
						: e;
				}
			);
		case 'fetch':
			return fetchLink(target.url, /^https?:\/\//i.test(typed.trim()) ? typed.trim() : target.url);
	}
}

/** One page of BotC Scripts search results, through our Worker. */
export async function searchBotcScripts(
	query: BotcScriptsQuery,
	page: number,
	signal?: AbortSignal
): Promise<BotcScriptsSearchPage> {
	let response: Response;
	let body: unknown;
	try {
		({ response, body } = await fetchJson(searchPath(query, page), { signal }));
	} catch (e) {
		if (e instanceof DOMException && e.name === 'AbortError') throw e;
		throw new ScriptFetchError(t('scripts.error.botcUnreachable'));
	}
	const found = response.ok ? readProxiedSearchPage(body) : undefined;
	if (!found) throw new ScriptFetchError(t('scripts.error.botcSearch'));
	return found;
}
