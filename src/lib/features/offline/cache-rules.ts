/**
 * Which files the service worker stores up front, and which it stores on first use.
 *
 * Precaching every build file put about 11.5 MB on each device, mostly files a game never
 * needs (measured with `navigator.storage.estimate()` on a fresh visit, 2026-10-16):
 * - character icons for every edition (about 0.7 MB), when a game only shows its script's;
 * - `.woff` fonts (1.0 MB), which no browser with service workers asks for, since they
 *   all take the `.woff2` listed first in each `@font-face`;
 * - Cyrillic, Greek and Vietnamese font subsets, which a browser only fetches when the
 *   page has text in those scripts.
 *
 * - day and night sound recordings (about 2.7 MB, plan U3), which only a device with day and
 *   night sound turned on plays.
 * - Strong noise removal's speech model (0.2 MB), which only a call it is picked in uses.
 * - the fonts only some people or games choose (about 0.5 MB, `FONTS_ON_USE`).
 * - the coverings of the book's other looks (about 0.15 MB, plan M241), stored once one is seen;
 * - the photographs dice are painted from (about 0.1 MB, plan M249), stored with the first die.
 * - the code libraries' licences on Credits (0.6 MB), which only someone reading one needs.
 * - background blur and Keep my face in the middle in calls (about 3 MB as sent, most of it for
 *   both), which only a device that turns one on needs.
 * - the PDF reader and its fonts (about 3 MB, 0.6 MB of it with the first file, plan M262), which
 *   only reading a rulebook or a script's PDF needs.
 * - the photo text reader (`/ocr/`, about 6 MB, plan M54), which only reading a script from a
 *   photo needs.
 *
 * What captions need (24 MB, plan M176) is in neither: a device's owner downloads it in the call
 * set-up, into a cache of its own (voice/captions/captions-model.svelte.ts).
 *
 * The rest are cached on first use instead (`RUNTIME_CACHE`), and the current script's icons
 * are fetched ahead of time (`keep-offline.ts`) so a game still works with no signal.
 */

/** Cache for files stored on first use. Kept across builds, unlike the precache. */
export const RUNTIME_CACHE = 'grim-games-runtime-v1';

/** Message the app posts to have the service worker store these URLs now. */
export interface KeepOfflineMessage {
	type: 'KEEP_OFFLINE';
	urls: string[];
}

/** Where the character icons are (core/data/icons.ts `ICONS_PATH`). */
const ICONS_AT = '/data/icons/';
/** Character icon folders whose icons are cached on first use (`/data/icons/<edition>/`). */
const ICONS = /^\/data\/icons\/(?!generic\/)[^/]+\//;
/** Country flags (about 260), stored once one is seen (core/profile/country-flags.ts). */
const FLAGS = '/data/flags/';
/** Font subsets an English-language game does not show. */
const OTHER_SUBSETS = /-(cyrillic|cyrillic-ext|greek|greek-ext|vietnamese)-[^/]*\.woff2$/;
/** Fonts no theme uses, by catalogue id (ui/fonts/catalogue.ts): stored once text is set in one. */
export const FONTS_ON_USE = [
	'andika',
	'opendyslexic',
	'comic-neue',
	'fraunces',
	'special-elite',
	'creepster',
	'orbitron',
	'caveat',
	'pirata-one',
	'bebas-neue'
] as const;
const CHOSEN_FONTS = new RegExp(`/(${FONTS_ON_USE.join('|')})-[^/]*\\.woff2$`);
/** Strong noise removal in calls (voice/voice-filter.ts, about 200 KB), stored once picked. */
const NOISE_MODEL = /\/(gtcrn|workletProcessor)[^/]*\.(wasm|js)$/;
/** The photo text reader (about 6 MB), stored the first time a photo is read (plan M54). */
const OCR = '/ocr/';

/** The PDF reader (ui/pdf), stored the first time one is opened. */
const PDF = /\/pdf(-reader|\.worker)[-.][^/]*\.js$/;
/** What it asks for by name. */
const PDF_ON_USE = '/pdf/';

/** The captions model, and the runtime it runs in with the script that opens it. */
const CAPTIONS = /^\/captions\/|\/ort-wasm[^/]*\.wasm$|\/captions-model\.worker[^/]*\.js$/;

/** What a call's camera is changed with (voice/blur/, voice/centre/), stored once a device asks. */
const CAMERA = /^\/(blur|face)\/|\/vision_wasm[^/]*\.(wasm|js)$|\/(segment|face)\.worker[^/]*\.js$/;

/** The code libraries' licences (features/about/LibraryCredits.svelte), stored once one is read. */
const LICENCES = /\/assets\/texts\.[^/]*\.json$/;

/** The grain of a look other than the book's first (ui/themes/ledger/grains.ts). */
const BOOK_COVERS = /\/leather-[a-z]+\.[^/]*\.webp$/;

/** What solid dice are painted from (features/open-table/dice-3d), stored with the first die. */
const DICE = /\/dice-[a-z]+\.[^/]*\.webp$/;

/** True for a build file the service worker should store at install time. */
export function precached(path: string): boolean {
	// Cloudflare reads the headers file and never serves it.
	if (path === '/_headers') return false;
	if (ICONS.test(path)) return false;
	if (path.startsWith(FLAGS)) return false;
	if (path.endsWith('.woff')) return false;
	if (CHOSEN_FONTS.test(path)) return false;
	if (path.startsWith(OCR)) return false;
	if (path.startsWith(PDF_ON_USE) || PDF.test(path)) return false;
	if (NOISE_MODEL.test(path)) return false;
	if (CAPTIONS.test(path)) return false;
	if (CAMERA.test(path)) return false;
	if (LICENCES.test(path)) return false;
	if (BOOK_COVERS.test(path)) return false;
	if (DICE.test(path)) return false;
	return !OTHER_SUBSETS.test(path);
}

/** True for a same-origin GET the service worker should store when first fetched. */
export function cachedOnUse(path: string): boolean {
	// Source maps are read only to explain a problem (source-stack.ts), so none are kept.
	if (path.endsWith('.map')) return false;
	// Already in the captions' own cache, and too big to keep twice.
	if (path.endsWith('.wasm') && CAPTIONS.test(path)) return false;
	return (
		path.startsWith(ICONS_AT) ||
		path.startsWith(FLAGS) ||
		path.startsWith('/_app/immutable/') ||
		path.startsWith(OCR) ||
		path.startsWith(PDF_ON_USE) ||
		CAMERA.test(path)
	);
}

/**
 * True when a response for a file is the app's page instead of the file. The Worker answers
 * any address it has no file for with the page, status 200 (worker/app-page.ts), and a file
 * asked for while a deploy is still reaching every location can be missing for a moment. Build
 * files were answered so too until 2026-12-22, and browsers may still hold one: stored, it broke
 * every start of the app (Trevor, 2026-12-17: "Grimbinder couldn't start", a script "served
 * as text/html"), and since a build file's name carries its content, each later build kept the
 * copy. So such a response is neither stored nor served from storage.
 */
export function servedPageInstead(path: string, contentType: string | null): boolean {
	if (path.endsWith('/') || path.endsWith('.html')) return false;
	return (contentType ?? '').toLowerCase().startsWith('text/html');
}

/** Prefix of each build's precache name (`grim-games-<version>`). */
export const BUILD_CACHE_PREFIX = 'grim-games-';

/**
 * The caches a newly active build may delete. Refresh in one tab activates the new build for
 * every tab, and the other tabs keep running the build they loaded until they reload. So the
 * build being replaced (`previous`) keeps its cache until the next update: those tabs can
 * still load the chunks they have not used yet, even offline, while Cloudflare only serves
 * the new build's files (developers.cloudflare.com/workers/static-assets/routing/advanced/gradual-rollouts/).
 */
export function staleCaches(
	keys: string[],
	current: string,
	previous: string | undefined
): string[] {
	const keep = new Set([current, RUNTIME_CACHE]);
	if (previous) keep.add(previous);
	return keys.filter((key) => key.startsWith(BUILD_CACHE_PREFIX) && !keep.has(key));
}

/**
 * Each `static/` file's content hash, written by vite.config.ts (precacheSizes). A new build
 * keeps the previous build's copy of a file whose hash is the same, instead of downloading
 * it again (Trevor, 2026-10-19: updates "stutter and are somewhat slow").
 */
export const PRECACHE_HASHES_PATH = '/precache-hashes.json';

export type FileHashes = Record<string, string>;

/** The hashes file as read, keeping only string hashes. */
export function parseHashes(raw: unknown): FileHashes {
	const hashes: FileHashes = {};
	if (!raw || typeof raw !== 'object') return hashes;
	for (const [path, hash] of Object.entries(raw)) if (typeof hash === 'string') hashes[path] = hash;
	return hashes;
}

/** The character icons' part of a build's hashes, to tell which stored icons a build changed. */
export function iconHashes(hashes: FileHashes): FileHashes {
	return Object.fromEntries(Object.entries(hashes).filter(([path]) => path.startsWith(ICONS_AT)));
}

/**
 * True when a stored copy of a file from an earlier build is the same file. A build file's
 * name carries a hash of its content (`/_app/immutable/`), so any copy under that name is it;
 * other files only when the build and the previous one give the same content hash.
 */
export function unchanged(path: string, hashes: FileHashes, previous: FileHashes): boolean {
	if (path.startsWith('/_app/immutable/')) return true;
	const hash = hashes[path];
	return hash !== undefined && hash === previous[path];
}

/**
 * The entry of each table about the build's files (hashes, sizes, chunk names) that names the
 * build it describes (vite.config.ts `buildLine`, the service worker's `version`). Not a served
 * path.
 */
export const TABLE_BUILD_KEY = '/__build';

/**
 * The build a table was made by, when it isn't `version`; undefined when it is, or doesn't say. A
 * table can come from another deploy, as a page can (`otherBuild`). An older chunk names table
 * matched no file of the new build, so none was rebuilt from its stored copy, and one small change
 * downloaded 905 files instead of 14 (measured 2026-12-31).
 */
export function tableOfOther(table: unknown, version: string): string | undefined {
	const made = (table as Record<string, unknown> | null | undefined)?.[TABLE_BUILD_KEY];
	return typeof made === 'string' && made !== version ? made : undefined;
}

/**
 * The build a copy of the app's page was made by: app.html stamps SvelteKit's version name on
 * boot-failure.js's tag (`data-build`). Undefined when the page has no stamp.
 */
export function shellBuild(html: string): string | undefined {
	const stamp = /data-build="([^"]*)"/.exec(html)?.[1];
	return stamp
		?.replaceAll('&quot;', '"')
		.replaceAll('&#39;', "'")
		.replaceAll('&lt;', '<')
		.replaceAll('&gt;', '>')
		.replaceAll('&amp;', '&');
}

/**
 * Why a file fetched while a build installs is another build's, or undefined when it is this
 * build's as far as can be told. Cloudflare takes seconds to bring a deploy to every location
 * (developers.cloudflare.com/workers/versions-and-deployments/deployment-management/), and beta
 * deploys many times a day, so a file asked for during the install can come from the next
 * deploy. Storing it would mix two builds in one precache: a page naming chunks this build
 * never stored. The install fails instead, and the newer build installs on the next check.
 * - The page names its build (`shellBuild`).
 * - A data file has the content hash this build published for it (`hash`, the first 16 hex
 *   digits of SHA-256, as vite.config.ts writes them).
 */
export function otherBuild(
	path: string,
	content: { html?: string; hash?: string },
	build: { version: string; hashes: FileHashes }
): string | undefined {
	if (content.html !== undefined) {
		const made = shellBuild(content.html);
		return made !== undefined && made !== build.version ? `${path}: made by ${made}` : undefined;
	}
	const expected = build.hashes[path];
	if (content.hash === undefined || expected === undefined) return undefined;
	return content.hash === expected ? undefined : `${path}: content of another build`;
}
