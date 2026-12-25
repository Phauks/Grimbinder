/// <reference no-default-lib="true"/>
/// <reference lib="esnext" />
/// <reference lib="webworker" />

// Offline-first service worker (04-architecture.md §1 "Offline"). Every build is precached
// under its own cache name, so a game can run with no signal. A new build waits until the
// user chooses to refresh (UpdateBanner), or until the app takes it where that interrupts
// nothing (auto-update.svelte.ts), so an open game is never reloaded in front of anyone. A
// new build still starts by itself when the app is next launched with no tab open (web.dev/
// articles/service-worker-lifecycle). The game then reopens from its save (persistence.ts)
// only when the new build reads the same saved-game format: there are no migrations, so a
// format change loses a game the app was killed in (platform-gaps.md).
import { version } from '$app/env';
import {
	ACCOUNT_CHANNEL,
	type DeviceAccounts
} from '#lib/core/protocol/account/account-protocol.ts';
import { BRAND } from '#lib/core/brand.ts';
import { assets, immutable } from '$app/manifest';
import { self as sw } from '$app/service-worker';
import {
	BUILD_CACHE_PREFIX,
	cachedOnUse,
	HASHES_BUILD_KEY,
	iconHashes,
	otherBuild,
	parseHashes,
	precached,
	PRECACHE_HASHES_PATH,
	RUNTIME_CACHE,
	servedPageInstead,
	staleCaches,
	unchanged,
	type FileHashes,
	type KeepOfflineMessage
} from '#lib/features/offline/cache-rules.ts';
import { streamerModeMarked } from '#lib/features/offline/streamer-mark.ts';
import {
	byShape,
	fileName,
	namePattern,
	parseChunks,
	PRECACHE_CHUNKS_PATH,
	REBUILDABLE,
	renamed,
	type Chunks
} from '#lib/features/offline/chunk-renames.ts';
import {
	parseSizes,
	percentDone,
	PRECACHE_PROGRESS,
	PRECACHE_SIZES_PATH,
	totalBytes,
	type PrecacheProgress
} from '#lib/features/about/update-progress.ts';
import {
	BUILD_INFO,
	notesMatchBuild,
	STORED_NOTES_KEY,
	type WaitingBuild
} from '#lib/features/about/waiting-build.ts';
import { BUILD_NOTES_PATH, parseBuildNotes } from '#lib/features/about/update-notes.ts';
import { SAVED_GAME_VERSION } from '#lib/core/engine/saved-game-version.ts';
import { isPublicGamePagePath, publicGamePagePath } from '#lib/core/sync/game-alerts.ts';
import type { PushMessage } from '#lib/core/sync/room-push.ts';
import {
	APP_NOTIFIED,
	GROUP_PUSH_PATH,
	groupGameNotification,
	INVITE_PUSH_PATH,
	inviteNotification,
	RULING_PUSH_PATH
} from '#lib/core/sync/invite-push.ts';
import { chatPath, isChatPath, messageNotification } from '#lib/core/sync/message-push.ts';
import {
	isSchedulePagePath,
	schedulePagePath,
	scheduleOpenNotification
} from '#lib/core/schedule/schedule-push.ts';
import { publicGames } from '#lib/i18n/messages/en/public-games.ts';
import { schedule } from '#lib/i18n/messages/en/schedule.ts';
import { friends } from '#lib/i18n/messages/en/friends.ts';
import { groups } from '#lib/i18n/messages/en/groups.ts';
import { rulings } from '#lib/i18n/messages/en/rulings.ts';
import { messages } from '#lib/i18n/messages/en/messages.ts';
import { room } from '#lib/i18n/messages/en/room.ts';
import { errors } from '#lib/i18n/messages/en/errors.ts';

const CACHE = `${BUILD_CACHE_PREFIX}${version}`;
const SHELL = '/';
// Manifest paths are relative to the worker; the cache rules match absolute paths.
const BUILD = [...immutable, ...assets].map(
	(file) => new URL(file.path, sw.location.href).pathname
);
// Only what a game needs is stored at install; the rest is stored on first use.
const ASSETS = [SHELL, ...BUILD.filter(precached)];

/** The content hashes of the icons the runtime cache holds, as the build that stored them had. */
const ICON_DATA_KEY = '/__icon-data';
/** Names the precache of the build that is active, so the next build knows which it replaces. */
const ACTIVE_BUILD_KEY = '/__active-build';

/**
 * Icon file names carry no hash, so when a build brings changed icons, the ones already stored
 * whose content changed are fetched again. This runs at install, which happens online.
 */
async function refreshIcons(cache: Cache): Promise<void> {
	const icons = iconHashes(await storedHashes(cache, PRECACHE_HASHES_PATH));
	if (Object.keys(icons).length === 0) return;
	const runtime = await caches.open(RUNTIME_CACHE);
	const before = await storedHashes(runtime, ICON_DATA_KEY);
	const stored = (await runtime.keys())
		.map((request) => new URL(request.url))
		.filter((url) => url.origin === sw.location.origin)
		.map((url) => url.pathname);
	await Promise.all(
		stored
			.filter((path) => path in icons && !unchanged(path, icons, before))
			.map(async (path) => {
				// One that couldn't be fetched is tried again by the next build.
				if (!(await store(runtime, path))?.ok) delete icons[path];
			})
	);
	await runtime.put(ICON_DATA_KEY, Response.json(icons));
}

/** A table of content hashes kept in `cache`; empty when there is none or it can't be read. */
async function storedHashes(cache: Cache | undefined, key: string): Promise<FileHashes> {
	const kept = await cache
		?.match(key)
		.then((response) => response?.json())
		.catch(() => ({}));
	return parseHashes(kept);
}

/** A JSON file of this build, straight from the network; `{}` when it can't be read. */
function fetchJson(path: string): Promise<unknown> {
	return fetch(path, { cache: 'no-store' })
		.then((response) => (response.ok ? response.json() : {}))
		.catch(() => ({}));
}

/**
 * A stored copy of a file, from the given cache or any. A copy that is the app's page instead
 * of the file (servedPageInstead) is deleted from every cache and not returned, so a device
 * that stored one heals on its next fetch instead of failing to start on every launch.
 */
async function storedFile(path: string, cache?: Cache): Promise<Response | undefined> {
	const copy = await (cache ? cache.match(path) : caches.match(path));
	if (!copy || !servedPageInstead(path, copy.headers.get('Content-Type'))) return copy;
	for (const name of await caches.keys()) await (await caches.open(name)).delete(path);
	return undefined;
}

/**
 * Fetches a file. A build file is taken from the browser's own cache when it has one, without
 * asking the server again (its name carries its content). When the answer is the app's page
 * instead (servedPageInstead), it asks once more past the browser's cache, which keeps build
 * files for a year (static/_headers) and may hold that page from a deploy that was still
 * arriving; the second answer replaces it there and is returned as it is, for the caller to
 * check.
 */
async function fetchFile(path: string): Promise<Response> {
	const response = await fetch(
		path,
		path.startsWith('/_app/immutable/') ? { cache: 'force-cache' } : undefined
	);
	if (!servedPageInstead(path, response.headers.get('Content-Type'))) return response;
	return fetch(path, { cache: 'reload' });
}

/** The precache of the build this one replaces, while it is still active. */
async function previousBuild(): Promise<Cache | undefined> {
	const marker = await (await caches.open(RUNTIME_CACHE)).match(ACTIVE_BUILD_KEY);
	const name = marker ? await marker.text() : undefined;
	return name && name !== CACHE && (await caches.has(name)) ? caches.open(name) : undefined;
}

/**
 * The stored copy of a file an earlier build already holds unchanged, if any: a build file
 * from any cache (its name is its content), another file from the previous build when its
 * content hash is the same.
 */
async function keptCopy(
	path: string,
	hashes: FileHashes,
	previous: { cache: Cache | undefined; hashes: FileHashes }
): Promise<Response | undefined> {
	if (!unchanged(path, hashes, previous.hashes)) return undefined;
	if (path.startsWith('/_app/immutable/')) return storedFile(path);
	return previous.cache ? storedFile(path, previous.cache) : undefined;
}

/** First 16 hex digits of SHA-256 over the text's UTF-8 bytes, as the build hashes files. */
function hashText(text: string): Promise<string> {
	return hashBytes(new TextEncoder().encode(text));
}

/** First 16 hex digits of SHA-256 over the bytes, as the build hashes files. */
async function hashBytes(bytes: BufferSource): Promise<string> {
	const digest = await crypto.subtle.digest('SHA-256', bytes);
	return [...new Uint8Array(digest).slice(0, 8)]
		.map((b) => b.toString(16).padStart(2, '0'))
		.join('');
}

/**
 * Rebuilds a build file that only got a new name because a file it imports changed, from the
 * stored file with the same shape (chunk-renames.ts). Undefined when there is none, or when the
 * result is not the published content.
 */
async function rebuiltCopy(
	path: string,
	chunks: Chunks,
	previous: { shapes: Map<string, string>; pattern: RegExp | undefined }
): Promise<Response | undefined> {
	const info = chunks[path];
	const from = info && REBUILDABLE.test(path) ? previous.shapes.get(info.shape) : undefined;
	const stored = from ? await storedFile(from) : undefined;
	if (!info || !stored) return undefined;
	const text = renamed(await stored.text(), previous.pattern, info.names);
	if (text === undefined || (await hashText(text)) !== info.hash) return undefined;
	return new Response(text, {
		headers: { 'Content-Type': stored.headers.get('Content-Type') ?? 'text/javascript' }
	});
}

/**
 * Stores the build. Files the previous build already holds unchanged are copied from it, so
 * an update only downloads what changed (Trevor, 2026-10-19: a full download each time
 * stuttered). Files that were only renamed are rebuilt from their stored copy (Trevor,
 * 2026-10-23: updates still felt slow). The rest come a few at a time, telling every open page how far it has got
 * (About's Check for updates shows it). Any file failing fails the install, as addAll did.
 */
async function precache(cache: Cache): Promise<void> {
	// The build's file sizes, so the page can say "2.4 MB of 6.1 MB"; without them, files only.
	const [sizes, hashes, chunks] = await Promise.all([
		fetchJson(PRECACHE_SIZES_PATH).then(parseSizes),
		fetchJson(PRECACHE_HASHES_PATH).then(parseHashes),
		fetchJson(PRECACHE_CHUNKS_PATH).then(parseChunks)
	]);
	// A table from a deploy that went live after this worker was fetched (otherBuild).
	const tableBuild = hashes[HASHES_BUILD_KEY];
	if (tableBuild !== undefined && tableBuild !== version) {
		throw new Error(`${PRECACHE_HASHES_PATH}: made by ${tableBuild}`);
	}
	const build = { version, hashes };
	const previousCache = await previousBuild().catch(() => undefined);
	const previous = {
		cache: previousCache,
		hashes: await storedHashes(previousCache, PRECACHE_HASHES_PATH)
	};
	const previousChunks = parseChunks(
		await previousCache
			?.match(PRECACHE_CHUNKS_PATH)
			.then((response) => response?.json())
			.catch(() => ({}))
	);
	const renames = {
		shapes: byShape(previousChunks),
		pattern: namePattern(Object.keys(previousChunks).map(fileName))
	};
	// All at once: one at a time, the ~400 stored copies took over a second.
	const stored = await Promise.all(
		ASSETS.map(async (path) => {
			const copy =
				(await keptCopy(path, hashes, previous).catch(() => undefined)) ??
				(await rebuiltCopy(path, chunks, renames).catch(() => undefined));
			if (copy) await cache.put(path, copy);
			return !!copy;
		})
	);
	const queue = ASSETS.filter((_, i) => !stored[i]);
	// Kept with the build, for the next one to compare against.
	await cache.put(PRECACHE_HASHES_PATH, Response.json(hashes));
	await cache.put(PRECACHE_CHUNKS_PATH, Response.json(chunks));

	const total = queue.length;
	const allBytes = totalBytes(queue, sizes);
	let done = 0;
	let bytes = 0;
	let told = -1;
	const tell = async () => {
		const progress = {
			done,
			total,
			...(allBytes === undefined ? {} : { bytes, totalBytes: allBytes })
		};
		// Each whole percent at most once, so a large build doesn't flood the pages.
		const percent = percentDone(progress);
		if (percent === told) return;
		told = percent;
		const message: PrecacheProgress = { type: PRECACHE_PROGRESS, ...progress };
		for (const client of await sw.clients.matchAll({ includeUncontrolled: true, type: 'window' }))
			client.postMessage(message);
	};
	// Set when a file fails, so the other downloads stop instead of filling a cache that is
	// about to be emptied.
	let failed = false;
	const next = async (): Promise<void> => {
		const path = queue.shift();
		if (!path || failed) return;
		try {
			const response = await fetchFile(path);
			if (!response.ok) throw new Error(`${path}: ${response.status}`);
			// The file is not live everywhere yet: the next update check installs again.
			if (servedPageInstead(path, response.headers.get('Content-Type'))) {
				throw new Error(`${path}: not deployed yet`);
			}
			const mixed = await fromOtherBuild(path, response.clone(), build);
			if (mixed) throw new Error(mixed);
			await cache.put(path, response);
		} catch (error) {
			failed = true;
			throw error;
		}
		done++;
		bytes += sizes[path] ?? 0;
		await tell();
		await next();
	};
	await tell();
	await Promise.all([next(), next(), next(), next()]);
}

/** Why a downloaded file is another build's, if it is (cache-rules.ts `otherBuild`). */
async function fromOtherBuild(
	path: string,
	response: Response,
	build: { version: string; hashes: FileHashes }
): Promise<string | undefined> {
	if (path === SHELL) return otherBuild(path, { html: await response.text() }, build);
	// Only data files are checked by content: their hashes are of the bytes as served.
	if (!path.endsWith('.json') || build.hashes[path] === undefined) return undefined;
	return otherBuild(path, { hash: await hashBytes(await response.arrayBuffer()) }, build);
}

/**
 * Keeps this build's notes with it, so an open page's "What changed" lists what this build
 * brings (waiting-build.ts). Notes the server already replaced with a newer deploy's are not
 * kept; the page then asks the network.
 */
async function keepNotes(cache: Cache): Promise<void> {
	const notes = parseBuildNotes(await fetchJson(BUILD_NOTES_PATH));
	if (notes && notesMatchBuild(notes, version)) {
		await cache.put(STORED_NOTES_KEY, Response.json(notes));
	}
}

/** What this build tells a page that asks before it takes over (waiting-build.ts). */
async function describeBuild(): Promise<WaitingBuild> {
	const stored = await caches
		.open(CACHE)
		.then((cache) => cache.match(STORED_NOTES_KEY))
		.then((response) => response?.json())
		.catch(() => undefined);
	return { savedGame: SAVED_GAME_VERSION, notes: parseBuildNotes(stored) };
}

sw.addEventListener('install', (event) => {
	event.waitUntil(
		(async () => {
			const cache = await caches.open(CACHE);
			try {
				await precache(cache);
			} catch (error) {
				// A failed install leaves nothing behind; the next check starts again.
				await caches.delete(CACHE);
				throw error;
			}
			await keepNotes(cache).catch(() => {});
			await refreshIcons(cache).catch(() => {});
		})()
	);
});

sw.addEventListener('activate', (event) => {
	event.waitUntil(
		(async () => {
			const runtime = await caches.open(RUNTIME_CACHE);
			const marker = await runtime.match(ACTIVE_BUILD_KEY);
			const previous = marker ? await marker.text() : undefined;
			// Tabs still on the previous build keep its files until the next update.
			for (const key of staleCaches(await caches.keys(), CACHE, previous)) {
				await caches.delete(key);
			}
			if (previous !== CACHE) await runtime.put(ACTIVE_BUILD_KEY, new Response(CACHE));
			// Runtime copies of older builds' hashed files (fonts) are not kept.
			const current = new Set(BUILD);
			for (const request of await runtime.keys()) {
				const path = new URL(request.url).pathname;
				if (path.startsWith('/_app/immutable/') && !current.has(path)) {
					await runtime.delete(request);
				}
			}
			await sw.clients.claim();
		})()
	);
});

/** Fetches and stores a file in the runtime cache. Failures are left for the next use. */
async function store(cache: Cache, path: string): Promise<Response | undefined> {
	try {
		const response = await fetchFile(path);
		if (response.ok && !servedPageInstead(path, response.headers.get('Content-Type'))) {
			await cache.put(path, response.clone());
		}
		return response;
	} catch {
		return undefined;
	}
}

/**
 * Stores a homebrew character's image from another site, keyed by its full URL. Only a host
 * that allows CORS can be stored: an opaque (no-cors) response would be counted as several
 * MB of storage each by Chrome, which is what this cache exists to avoid.
 */
async function storeImage(cache: Cache, url: string): Promise<void> {
	try {
		const response = await fetch(url, {
			mode: 'cors',
			credentials: 'omit',
			referrerPolicy: 'no-referrer'
		});
		if (response.ok) await cache.put(url, response);
	} catch {
		// No CORS, or offline: the image still shows online, straight from its host.
	}
}

/** Stores the URLs the app asked for that are not stored yet, a few at a time. */
async function keepOffline(urls: string[]): Promise<void> {
	const cache = await caches.open(RUNTIME_CACHE);
	const missing: string[] = [];
	for (const raw of urls) {
		const url = new URL(raw, sw.location.origin);
		const key = url.origin === sw.location.origin ? url.pathname : url.href;
		if (url.origin === sw.location.origin && !cachedOnUse(key)) continue;
		if (!/^https?:$/.test(url.protocol)) continue;
		if (!(await storedFile(key, cache))) missing.push(key);
	}
	const next = async (): Promise<void> => {
		const key = missing.shift();
		if (!key) return;
		if (key.startsWith('/')) await store(cache, key);
		else await storeImage(cache, key);
		await next();
	};
	await Promise.all([next(), next(), next(), next()]);
}

sw.addEventListener('message', (event) => {
	if (event.data?.type === 'SKIP_WAITING') sw.skipWaiting();
	if (event.data?.type === BUILD_INFO && event.ports[0]) {
		const port = event.ports[0];
		event.waitUntil(describeBuild().then((build) => port.postMessage(build)));
	}
	if (event.data?.type === 'KEEP_OFFLINE') {
		event.waitUntil(keepOffline((event.data as KeepOfflineMessage).urls));
	}
});

/** Tells the app's open windows that a notification showed, for its own sound there. */
async function tellNotified(): Promise<void> {
	for (const client of await sw.clients.matchAll({ type: 'window' }))
		client.postMessage({ type: APP_NOTIFIED });
}

/**
 * Shows a notification for account `to`, naming it when several are signed in on this device
 * (Trevor, 2026-12-23), since each keeps its own while another is in use. In Streamer mode it says
 * neither, nor who or what it is about.
 */
async function showFor(
	to: string | undefined,
	title: string,
	options: NotificationOptions & { body: string }
): Promise<void> {
	if (await streamerModeMarked(caches)) {
		const body = messages['messages.push.streaming'];
		return sw.registration.showNotification(BRAND.name, { ...options, body });
	}
	let { body } = options;
	try {
		const response = await fetch('/api/auth/accounts', { signal: AbortSignal.timeout(3000) });
		const { accounts } = (await response.json()) as DeviceAccounts;
		const name = accounts.length > 1 && accounts.find(({ id }) => id === to)?.username;
		if (name) body += `\n${friends['friends.push.forAccount'].replace('{name}', () => name)}`;
	} catch {
		// Shown without the name rather than late.
	}
	await sw.registration.showNotification(title, { ...options, body });
}

/** Puts the account a tapped notification was for in use, and tells the app's tabs. */
async function switchTo(id: string | undefined): Promise<void> {
	if (!id) return;
	const response = await fetch('/api/auth/switch', {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({ id })
	}).catch(() => undefined);
	// Refused when it is in use already, or was signed out of since.
	if (response?.ok) new BroadcastChannel(ACCOUNT_CHANNEL).postMessage('changed');
}

/**
 * Pushes (worker/push.ts), each shown as a notification, since Chrome and Safari stop pushes to
 * a site that shows none. Back to town on a phone that is locked or has the app closed (plan
 * U12): the room pushes it only to phones not showing the app. A friend's game invite (plan F8):
 * pushed to the devices its account turned "Notify me of game invites" on for. A new game in a
 * group (plan M119): pushed to the members who turned on its "Notify me of new games". A
 * scheduled game its host opened (plan M117): to everyone going, on their invite devices; its
 * reminder, cancelling or free seat (plan M171), on their devices for scheduled games. A
 * public game that suits an account's game alert (plan M173): on its devices for those. A new
 * message in a chat: to those in it who turned that on and have no app open. A question about a
 * ruling (plan M159): to the people it was sent to who turned that on. The service worker can't
 * read the app's language, so the words are the English messages' own.
 */
sw.addEventListener('push', (event) => {
	let message: PushMessage | undefined;
	try {
		message = event.data?.json() as PushMessage;
	} catch {
		// Unreadable: shown as a Back to town call, without its room.
	}
	if (message?.type === 'friend-invite') {
		const { title, body } = inviteNotification(message, {
			title: friends['friends.invitePush.title'],
			body: friends['friends.invitePush.body'],
			bodyWithScript: friends['friends.invitePush.bodyWithScript'],
			someone: friends['friends.invitePush.someone']
		});
		event.waitUntil(
			showFor(message.to, title, {
				body,
				// One per sender and script: an invite sent again replaces the first.
				tag: `friend-invite:${message.from ?? ''}:${message.title}`,
				icon: BRAND.icons.small,
				data: { open: INVITE_PUSH_PATH, to: message.to }
			})
		);
		event.waitUntil(tellNotified());
		return;
	}
	if (message?.type === 'group-game') {
		const { title, body } = groupGameNotification(message, {
			body: groups['groups.push.body'],
			bodyWithScript: groups['groups.push.bodyWithScript'],
			someone: groups['groups.push.someone']
		});
		event.waitUntil(
			showFor(message.to, title, {
				body,
				// One per group, Storyteller and script: the same game shown again replaces it.
				tag: `group-game:${message.group}:${message.from ?? ''}:${message.title}`,
				icon: BRAND.icons.small,
				data: { open: GROUP_PUSH_PATH, to: message.to }
			})
		);
		event.waitUntil(tellNotified());
		return;
	}
	if (message?.type === 'ruling') {
		const { title, body } = inviteNotification(message, {
			title: rulings['rulings.push.title'],
			body: rulings['rulings.push.body'],
			bodyWithScript: rulings['rulings.push.bodyWithScript'],
			someone: rulings['rulings.push.someone']
		});
		event.waitUntil(
			showFor(message.to, title, {
				body,
				// One per Storyteller: their next question replaces the last, which it closed.
				tag: `ruling:${message.from ?? ''}`,
				icon: BRAND.icons.small,
				data: { open: RULING_PUSH_PATH, to: message.to }
			})
		);
		event.waitUntil(tellNotified());
		return;
	}
	if (message?.type === 'scheduled-open') {
		const { title, body } = scheduleOpenNotification(message, {
			title: schedule['schedule.push.title'],
			body: schedule['schedule.push.body']
		});
		event.waitUntil(
			showFor(message.to, title, {
				body,
				tag: `scheduled-open:${message.id}`,
				icon: BRAND.icons.small,
				data: { open: schedulePagePath(message.id), to: message.to }
			})
		);
		event.waitUntil(tellNotified());
		return;
	}
	if (message?.type === 'scheduled-notice') {
		// The start in this device's own time zone, which the server doesn't know.
		const when = new Intl.DateTimeFormat(undefined, {
			weekday: 'short',
			day: 'numeric',
			month: 'short',
			hour: 'numeric',
			minute: '2-digit'
		}).format(message.at);
		const { title, body } = scheduleOpenNotification(
			message,
			{
				title: schedule[`schedule.push.${message.notice}.title`],
				body: schedule[`schedule.push.${message.notice}.body`]
			},
			when
		);
		event.waitUntil(
			showFor(message.to, title, {
				body,
				tag: `scheduled-${message.notice}:${message.id}`,
				icon: BRAND.icons.small,
				data: { open: schedulePagePath(message.id), to: message.to }
			})
		);
		event.waitUntil(tellNotified());
		return;
	}
	if (message?.type === 'public-game') {
		event.waitUntil(
			showFor(
				message.to,
				publicGames['public-games.push.title'].replace('{name}', () => message.name),
				{
					body: message.game,
					tag: `public-game:${message.code}`,
					icon: BRAND.icons.small,
					data: { open: publicGamePagePath(message.code), to: message.to }
				}
			)
		);
		event.waitUntil(tellNotified());
		return;
	}
	if (message?.type === 'account-message') {
		const { title, body } = messageNotification(message, {
			title: messages['messages.push.title'],
			body: messages['messages.push.body'],
			channel: messages['messages.channel.inGroup'],
			someone: messages['messages.push.someone']
		});
		event.waitUntil(
			showFor(message.to, title, {
				body,
				// One per chat or channel: the next message there replaces it.
				tag: `account-message:${message.chat}`,
				icon: BRAND.icons.small,
				data: { open: chatPath(message.chat), to: message.to }
			})
		);
		event.waitUntil(tellNotified());
		return;
	}
	const options: NotificationOptions & { renotify: boolean } = {
		tag: 'call-town',
		// A second call rings again rather than only replacing the first.
		renotify: true,
		icon: BRAND.icons.small,
		data: { code: message?.code }
	};
	event.waitUntil(sw.registration.showNotification(room['room.callTownHeard'], options));
});

/**
 * Tapping a notification brings the app forward: Back to town at the player screen, an invite
 * at Friends (its invite has Join), a group's new game at Groups, a scheduled or public game
 * at its page (its Join), a new message at its chat. An open tab is moved there; otherwise the app opens there.
 */
sw.addEventListener('notificationclick', (event) => {
	event.notification.close();
	const { open: opens, to } = (event.notification.data ?? {}) as { open?: unknown; to?: string };
	const chat = isChatPath(opens);
	const invite =
		chat ||
		opens === INVITE_PUSH_PATH ||
		opens === GROUP_PUSH_PATH ||
		opens === RULING_PUSH_PATH ||
		isSchedulePagePath(opens) ||
		isPublicGamePagePath(opens);
	const target = invite ? opens : '/play';
	const path = target.split('#')[0];
	event.waitUntil(
		(async () => {
			const open = await sw.clients.matchAll({ type: 'window', includeUncontrolled: true });
			const tab = open.find((client) => new URL(client.url).pathname.startsWith(path)) ?? open[0];
			if (!tab) {
				await sw.clients.openWindow(target);
				await switchTo(to);
				return;
			}
			const focused = await tab.focus();
			// A chat's page moves to the chat in the hash by itself (MessagesPage.svelte).
			if (invite && (chat || !new URL(focused.url).pathname.startsWith(path))) {
				// Staying in a game there keeps the account that plays it.
				if (!(await focused.navigate(target).catch(() => null))) return;
			}
			await switchTo(to);
		})()
	);
});

/**
 * Shown for an app address when no copy of the app is stored and the network failed, instead
 * of the browser's own error page (Trevor, 2026-10-31: opening a game gave "Failed to fetch").
 * It loads the app again by itself once the device is back online. The service worker can't
 * read the app's language, so the words are the English error page's own.
 */
function couldNotOpen(): Response {
	const html = `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${errors['errors.pageFailedDetail']}</title>
<style>:root{color-scheme:dark}body{margin:0;min-height:100vh;display:grid;place-content:center;gap:1rem;text-align:center;font:1rem system-ui,sans-serif}button{font:inherit;min-height:2.75rem;padding:0 1.5rem}</style>
</head><body><p>${errors['errors.pageFailedDetail']}</p>
<button type="button" data-way-back onclick="location.reload()">${errors['errors.tryAgain']}</button>
<script>addEventListener('online',()=>location.reload())</script></body></html>`;
	return new Response(html, {
		status: 503,
		headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }
	});
}

/**
 * The page for an app address: every route is the same SPA shell, so this build's copy opens
 * any game with no signal. Without it (storage cleared or evicted under it), the network; and
 * when that fails too (offline, or a phone's radio still waking as the app resumes), any older
 * build's stored shell, else a page that says so. It never rejects, so a game route can't end
 * in the browser's network error.
 */
async function appPage(request: Request, cache: Cache): Promise<Response> {
	const shell = await cache.match(SHELL);
	if (shell) return shell;
	try {
		return await fetch(request);
	} catch {
		return (await caches.match(SHELL).catch(() => undefined)) ?? couldNotOpen();
	}
}

sw.addEventListener('fetch', (event) => {
	const request = event.request;
	if (request.method !== 'GET') return;
	const url = new URL(request.url);
	// Homebrew images from other sites: the copy stored with the script, else the network.
	if (url.origin !== sw.location.origin && request.destination === 'image') {
		event.respondWith(
			(async () => {
				const runtime = await caches.open(RUNTIME_CACHE);
				return (await runtime.match(url.href)) ?? fetch(request);
			})().catch(() => Response.error())
		);
		return;
	}
	// Live sync and other APIs always go to the network.
	if (url.origin !== sw.location.origin || url.pathname.startsWith('/api/')) return;
	// The app's version is the build this worker holds. SvelteKit reloads a page that ends in an
	// error (such as a bad address) when version.json names a newer build, but a newer build
	// only takes over on Refresh, so that reload brought the same page back endlessly.
	if (url.pathname === '/_app/version.json') {
		event.respondWith(Response.json({ version }, { headers: { 'Cache-Control': 'no-store' } }));
		return;
	}

	event.respondWith(
		(async () => {
			const cache = await caches.open(CACHE);
			// App routes are all served by the same SPA shell.
			if (request.mode === 'navigate') return appPage(request, cache);
			const cached = await storedFile(url.pathname, cache);
			if (cached) return cached;
			// A tab still running the previous build asks for its own hashed files.
			if (url.pathname.startsWith('/_app/immutable/')) {
				const older = await storedFile(url.pathname);
				if (older) return older;
			}
			if (!cachedOnUse(url.pathname)) {
				// Offline, an older build's copy (an app page opened from one asks for its files).
				return fetch(request).catch(async (error: unknown) => {
					const older = await storedFile(url.pathname);
					if (older) return older;
					throw error;
				});
			}
			const runtime = await caches.open(RUNTIME_CACHE);
			const stored = await storedFile(url.pathname, runtime);
			if (stored) return stored;
			return (await store(runtime, url.pathname)) ?? fetch(request);
			// A file that is neither stored nor reachable fails like any offline file, without
			// an uncaught rejection in the worker's console.
		})().catch(() => Response.error())
	);
});
