/**
 * Getting script text from a file, a link or a connector's site. Each returns the text (or parsed
 * JSON) plus where it came from, or throws a `ScriptFetchError` with a message for the
 * Storyteller. Screens that only fetch when asked load this then (`import()`), so New game opens
 * without it. Design: 08-script-loading.md §5.2.
 */
import { t } from '#lib/i18n/locale.svelte.ts';
import { fetchWithTimeout } from '#lib/ui/fetch.ts';
import { libraryConnectors } from './library-connectors.svelte.ts';
import { outside } from '#lib/features/workshop/outside.svelte.ts';
import { fetchSiteScript } from '#lib/features/workshop/workshop-api.ts';
import type { ScriptSource } from './saved-scripts.ts';
import { withSiteDetails } from './site-scripts.ts';
import { resolveLink, type LinkTarget } from './script-links.ts';
import { ScriptFetchError } from './script-fetch-error.ts';
import { decodeScriptToolPayload, ScriptToolLinkError } from './script-tool-link.ts';

/** Scripts are a few KB; a 201-character homebrew script is still far below this. */
const MAX_SCRIPT_BYTES = 1_000_000;
/** Every piece of a table is in its file, scripts and all: the largest mod tried was 11 MB. */
const MAX_TABLE_BYTES = 64_000_000;

export interface FetchedScript {
	text: string;
	source: ScriptSource;
}

const tooLarge = () => new ScriptFetchError(t('scripts.error.tooLarge'));

/** Files that are plainly not script JSON (pictures, audio, video, PDFs, archives). */
const NOT_TEXT = /^(image|audio|video|font)\/|^application\/(pdf|zip|gzip|x-7z|x-rar|vnd\.)/;

export async function readScriptFile(file: File): Promise<FetchedScript> {
	if (NOT_TEXT.test(file.type)) {
		throw new ScriptFetchError(t('scripts.error.notScript', { name: file.name }));
	}
	const read = { source: { kind: 'file', fileName: file.name } as const };
	if (file.size <= MAX_SCRIPT_BYTES) return { ...read, text: await file.text() };
	// Only a Tabletop Simulator table is ever this large.
	const text = file.size <= MAX_TABLE_BYTES ? await file.text() : '';
	if (!text.includes('"ObjectStates"')) throw tooLarge();
	return { ...read, text };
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

/** One version of a script on a connector's site, through our Worker. */
async function fetchFromConnector(
	target: Extract<LinkTarget, { kind: 'connector' }>
): Promise<FetchedScript> {
	const { item } = target;
	const ref = 'id' in target ? { id: target.id } : { number: target.number };
	const wanted = 'id' in target ? undefined : target.version;
	const connector = libraryConnectors.get(item);
	// One in the Workshop is asked through its newest version, in the Library or not.
	if (!connector) await outside.load();
	const name = connector?.file.name ?? outside.site(item)?.name;
	if (name === undefined) throw new ScriptFetchError(t('scripts.error.connectorGone'));
	const { script } = await fetchSiteScript(
		item,
		connector?.version,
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
			name,
			...ref,
			...(version ? { version } : {}),
			...(page ? { page } : {})
		}
	};
}

/** What a link opens, once the Workshop has said which sites it knows. */
export async function linkTarget(typed: string): Promise<LinkTarget> {
	const target = resolveLink(typed);
	if (target.kind !== 'fetch') return target;
	await outside.load();
	return resolveLink(typed);
}

/** Loads the script a link names. */
export const fetchFromLink = async (link: string): Promise<FetchedScript> =>
	fetchLinkTarget(await linkTarget(link), link);

/** Loads whatever `resolveLink` decided. */
export function fetchLinkTarget(target: LinkTarget, typed: string): Promise<FetchedScript> {
	switch (target.kind) {
		case 'invalid':
			return Promise.reject(new ScriptFetchError(target.message));
		case 'connector':
			return fetchFromConnector(target);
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
