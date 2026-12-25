/**
 * Short share links for scripts. Official editions, BotC Scripts scripts and the app's bundled
 * scripts need no storage (`#e=`, `#bs=`, `#k=`); anything else is stored on our Worker under a six-digit code (`#c=`).
 * If a code can't be made (offline, or the Worker refuses), the long `#s=` link still
 * works. Design: 08-script-loading.md §5.5 and §5.7.
 */
import { toHex } from '#lib/core/codes/hash.ts';
import {
	bundledScript,
	bundledScriptKey,
	scriptToJson,
	type LoadedScript
} from '#lib/core/data/index.ts';
import type { SiteScript } from '#lib/core/connectors/connector-versions.ts';
import { BOTC_SCRIPTS } from '#lib/core/connectors/known-sites.ts';
import { loadOfficialData } from '#lib/features/characters/game-data.svelte.ts';
import { readStored, writeStored } from '#lib/ui/stored.ts';
import { fetchJson, fetchWithTimeout } from '#lib/ui/fetch.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import {
	readCreatedShare,
	SHARE_API,
	shareCodePath,
	type CreatedShare
} from '#lib/core/protocol/scripts/share-codes-api.ts';
import { fetchLinkTarget, type FetchedScript } from './fetch-script.ts';
import { ScriptFetchError } from './script-fetch-error.ts';
import type { SavedScript, ScriptSource } from './saved-scripts.ts';
import {
	decodeSharedScript,
	SharedLinkError,
	encodeSharedScript,
	offlineCode,
	printedLink,
	sharedRefFromHash,
	sharedRefHash,
	type OfflineCode,
	type SharePath,
	type SharedRef
} from './share.ts';

/** What a link is made from: a saved script, or an edition shown before one is chosen. */
export type Shareable = Pick<SavedScript, 'edition' | 'json' | 'source'>;

/**
 * What a script's Share links to, the same on /play and the board's Script sheet (Trevor,
 * 2026-10-23: "parity"): the saved script when there is one, so a BotC Scripts script keeps
 * its own link, otherwise the edition or the script itself.
 */
export function scriptShareable(script: LoadedScript, saved?: Shareable): Shareable {
	return (
		saved ?? {
			edition: script.edition,
			json: script.edition ? [script.edition] : scriptToJson(script),
			source: { kind: 'edition' }
		}
	);
}

/** A link ready to share, and its share code when it has one. */
export interface ShareTarget {
	url: string;
	code?: string;
	/** The same script as an offline code, for phones with no internet (2026-10-26). */
	offline: OfflineCode;
	/** No code could be made (no internet, or the Worker refused): the long link is used. */
	fellBack?: true;
	/**
	 * A share hash that never expires (`#e=`, `#bs=`, `#k=` or `#s=`, never `#c=`), for a script sent
	 * to a friend or shown on a profile (plan F9, F10).
	 */
	lasting: string;
}

/** The key of the app's own script this is, when it is one (`bundled-scripts.ts`). */
async function bundledKeyOf(saved: Shareable): Promise<string | undefined> {
	if (saved.edition) return undefined;
	return bundledScriptKey(saved.json, await loadOfficialData());
}

/** The script's number and version, when it is one on BotC Scripts, which a link can name. */
function botcScriptOf(source: ScriptSource): SiteScript | undefined {
	if (source.kind !== 'connector' || source.item !== BOTC_SCRIPTS.item) return undefined;
	const { number, version } = source;
	return number === undefined ? undefined : { number, ...(version ? { version } : {}) };
}

/** The share hash that never expires: a code's stored copy goes after 30 days unopened. */
export async function lastingHash(saved: Shareable): Promise<string> {
	if (saved.edition) return sharedRefHash({ kind: 'edition', edition: saved.edition });
	const onSite = botcScriptOf(saved.source);
	if (onSite) return sharedRefHash({ kind: 'botcscripts', ref: onSite });
	const key = await bundledKeyOf(saved);
	if (key) return sharedRefHash({ kind: 'bundled', key });
	return sharedRefHash({ kind: 'inline', payload: await encodeSharedScript(saved.json) });
}

/** Fetches the script stored under a share code. */
const SHARED_LINK_ERRORS = {
	tooLarge: 'scripts.error.sharedTooLarge',
	newer: 'scripts.error.shareNewer',
	damaged: 'scripts.error.shareDamaged'
} as const;

async function fetchSharedCode(code: string): Promise<FetchedScript> {
	let response: Response;
	let body: unknown;
	try {
		({ response, body } = await fetchJson(shareCodePath(code), { credentials: 'omit' }));
	} catch {
		throw new ScriptFetchError(t('scripts.error.serverUnreachable'));
	}
	if (response.status === 404) {
		throw new ScriptFetchError(t('scripts.error.noCode'));
	}
	if (response.status === 429) {
		throw new ScriptFetchError(t('scripts.error.tooManyCodes'));
	}
	const json = typeof body === 'object' && body !== null ? (body as { json?: unknown }).json : null;
	if (!response.ok || !Array.isArray(json)) {
		throw new ScriptFetchError(t('scripts.error.codeHttp', { status: response.status }));
	}
	return { text: JSON.stringify(json), source: { kind: 'share', code } };
}

/** Whether a code still exists; opening it also pushes back its expiry. */
async function codeExists(code: string): Promise<boolean> {
	const response = await fetchWithTimeout(shareCodePath(code), { credentials: 'omit' });
	if (response.status === 404) return false;
	if (!response.ok) throw new Error(`HTTP ${response.status}`);
	return true;
}

async function createShareCode(json: unknown[]): Promise<CreatedShare> {
	const { response, body } = await fetchJson(SHARE_API, {
		method: 'POST',
		credentials: 'omit',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify(json)
	});
	const created = response.ok ? readCreatedShare(body) : undefined;
	if (!created) throw new Error(`Share code not made (HTTP ${response.status})`);
	return created;
}

/* Codes this device made, so sharing the same script again reuses its code. Kept in localStorage (a convenience: losing it only means a new code). */
const STORE_KEY = 'grim-games.share-codes';
const STORE_VERSION = 1;
const MAX_STORED = 50;

interface StoredCode extends CreatedShare {
	at: number;
}
interface CodeStore {
	v: typeof STORE_VERSION;
	codes: Record<string, StoredCode>;
}

function readStore(): CodeStore {
	// Unreadable or blocked storage: start again.
	const raw = readStored<Partial<CodeStore>>(STORE_KEY);
	if (raw?.v === STORE_VERSION && typeof raw.codes === 'object') return raw as CodeStore;
	return { v: STORE_VERSION, codes: {} };
}

function writeStore(store: CodeStore): void {
	const entries = Object.entries(store.codes)
		.sort(([, a], [, b]) => b.at - a.at)
		.slice(0, MAX_STORED);
	// Storage full or blocked: the code still works, it just isn't remembered.
	writeStored(STORE_KEY, { v: STORE_VERSION, codes: Object.fromEntries(entries) });
}

async function scriptKey(json: unknown[]): Promise<string> {
	const bytes = new TextEncoder().encode(JSON.stringify(json));
	const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
	return toHex(digest.slice(0, 12));
}

/** A code for this script: the one it was opened with, one made earlier, or a new one. */
async function codeFor(saved: Shareable): Promise<string> {
	const key = await scriptKey(saved.json);
	const store = readStore();
	const mine = store.codes[key];
	if (mine && (await codeExists(mine.code))) {
		store.codes[key] = { ...mine, at: Date.now() };
		writeStore(store);
		return mine.code;
	}
	delete store.codes[key];
	if (saved.source.kind === 'share' && saved.source.code && (await codeExists(saved.source.code))) {
		writeStore(store);
		return saved.source.code;
	}
	const created = await createShareCode(saved.json);
	store.codes[key] = { ...created, at: Date.now() };
	writeStore(store);
	return created.code;
}

/**
 * The shortest link for a saved script. Makes (or reuses) a six-digit code for custom scripts;
 * if that fails, falls back to the long link with the whole script in it.
 */
export async function shareTargetFor(
	saved: Shareable,
	origin: string,
	path: SharePath = '/play'
): Promise<ShareTarget> {
	const link = (ref: SharedRef) => `${origin}${path}${sharedRefHash(ref)}`;
	const bundled = await bundledKeyOf(saved);
	const [offline, lasting] = await Promise.all([
		offlineCode(origin, { ...saved, bundled }),
		lastingHash(saved)
	]);
	if (saved.edition) {
		return { url: link({ kind: 'edition', edition: saved.edition }), offline, lasting };
	}
	const onSite = botcScriptOf(saved.source);
	if (onSite) return { url: link({ kind: 'botcscripts', ref: onSite }), offline, lasting };
	if (bundled) return { url: link({ kind: 'bundled', key: bundled }), offline, lasting };
	try {
		const code = await codeFor(saved);
		return { url: link({ kind: 'code', code }), code, offline, lasting };
	} catch {
		// Offline or refused: the long link needs no server.
		return { url: `${origin}${path}${lasting}`, offline, lasting, fellBack: true };
	}
}

/** The script a share link points at, as text for the loader (an edition id or JSON). */
export async function fetchSharedRef(ref: SharedRef): Promise<FetchedScript> {
	switch (ref.kind) {
		case 'edition':
			return { text: ref.edition, source: { kind: 'edition' } };
		case 'bundled': {
			const script = bundledScript(ref.key);
			if (script) return { text: JSON.stringify(script.json), source: { kind: 'bundled' } };
			// A community script that came with the app was named by its BotC Scripts number.
			if (/^\d+$/.test(ref.key))
				return fetchLinkTarget(
					{ kind: 'connector', item: BOTC_SCRIPTS.item, number: Number(ref.key) },
					''
				);
			throw new ScriptFetchError(t('scripts.error.shareMoved'));
		}
		case 'botcscripts':
			return fetchLinkTarget({ kind: 'connector', item: BOTC_SCRIPTS.item, ...ref.ref }, '');
		case 'code':
			return fetchSharedCode(ref.code);
		case 'inline':
			try {
				return {
					text: JSON.stringify(await decodeSharedScript(ref.payload)),
					source: { kind: 'share' }
				};
			} catch (e) {
				if (!(e instanceof SharedLinkError)) throw e;
				throw new ScriptFetchError(t(SHARED_LINK_ERRORS[e.reason]));
			}
	}
}

/**
 * A short share hash for a script offered in a room's vote (Trevor, 2026-12-03: players share a
 * script from the ballot): its lasting hash when that is at most `max` long, else its share code,
 * else none (a long script with no internet).
 */
export async function voteShareHash(saved: Shareable, max: number): Promise<string | undefined> {
	const lasting = await lastingHash(saved);
	if (lasting.length <= max) return lasting;
	try {
		return sharedRefHash({ kind: 'code', code: await codeFor(saved) });
	} catch {
		return undefined;
	}
}

/**
 * What Share links to for a script known only by its share hash (`voteShareHash`): the script
 * is fetched from that hash, then shared as any other.
 */
export async function shareTargetFromHash(hash: string, origin: string): Promise<ShareTarget> {
	const ref = sharedRefFromHash(hash);
	if (!ref) throw new ScriptFetchError(t('scripts.error.shareDamaged'));
	if (ref.kind === 'edition') {
		const saved: Shareable = {
			edition: ref.edition,
			json: [ref.edition],
			source: { kind: 'edition' }
		};
		return shareTargetFor(saved, origin);
	}
	const fetched = await fetchSharedRef(ref);
	const json: unknown = JSON.parse(fetched.text);
	if (!Array.isArray(json)) throw new ScriptFetchError(t('scripts.error.shareDamaged'));
	return shareTargetFor({ json, source: fetched.source }, origin);
}

/**
 * The link for a printed sheet's QR code (M56): `printedLink`'s, or for a script too long for
 * that, its share code's link, which lasts while someone opens it every 30 days. Undefined when
 * neither can be made (a long script with no internet).
 */
export async function printLinkFor(saved: Shareable, origin: string): Promise<string | undefined> {
	const lasting = await printedLink(origin, {
		edition: saved.edition,
		botcscripts: botcScriptOf(saved.source),
		bundled: await bundledKeyOf(saved),
		json: saved.json
	});
	if (lasting) return lasting;
	try {
		return `${origin}/play${sharedRefHash({ kind: 'code', code: await codeFor(saved) })}`;
	} catch {
		return undefined;
	}
}
