/**
 * Pictures and sounds follow the signed-in account (Trevor, 2026-12-22: "Everything incl. images
 * now"): art packs, sound packs, backgrounds, the player's own picture and the one in QR codes.
 * Each is a small document naming its file, which goes to the account before the document does
 * and is fetched after it. Loaded once someone is signed in (account/start.ts).
 */
import { version } from '$app/env';
import { sha256Hex } from '#lib/core/codes/hash.ts';
import { AccountApiError, accountApi } from '#lib/features/account/account-api.ts';
import { account } from '#lib/features/account/account.svelte.ts';
import { docIdFor } from '#lib/features/account/sync/doc-id.ts';
import { accountSync } from '#lib/features/account/sync/sync.svelte.ts';
import { followList } from '#lib/features/account/sync/synced-list.svelte.ts';
import { reportError } from '#lib/features/errors/report.svelte.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { mediaIndex, mediaQuietly, onMediaChanged, type MediaItem } from '#lib/ui/media-index.ts';
import { toast } from '#lib/ui/primitives/toaster.ts';
import { readStored, writeStored } from '#lib/ui/stored.ts';
import { describeMedia, parseMedia } from './media-item.ts';
import { MEDIA_PARTS, type MediaPart } from './media-parts.ts';

/** Files this build couldn't read, so they aren't fetched again until another build runs. */
const UNREAD_KEY = 'grim-games:media-unread:v1';
const ACCOUNT_FULL = 507;

const fail = (e: unknown) => void reportError(e, { area: 'account', notify: false });

/** The store a ref is in and its id there; no store in a build that doesn't have it. */
function placeOf(ref: string): { name: string; id: string; part: MediaPart | undefined } {
	const at = ref.indexOf(':');
	const name = ref.slice(0, at);
	const part = Object.hasOwn(MEDIA_PARTS, name) ? MEDIA_PARTS[name] : undefined;
	return { name, id: ref.slice(at + 1), part };
}

async function readHere(ref: string): Promise<MediaItem | undefined> {
	const { id, part } = placeOf(ref);
	const file = await part?.read(id);
	return file && describeMedia(ref, file);
}

/** Brings the index up to date with the stores: what was added or lost while nobody listened. */
async function lookAround(): Promise<void> {
	for (const [name, part] of Object.entries(MEDIA_PARTS)) {
		let ids: string[];
		try {
			ids = await part.ids();
		} catch {
			// IndexedDB blocked: what is there can't be told, so nothing is taken as gone.
			continue;
		}
		const here = ids.map((id) => `${name}:${id}`);
		for (const ref of mediaIndex.refs()) {
			const mine = placeOf(ref).name === name;
			if (mine && !here.includes(ref) && !mediaIndex.waiting(ref)) mediaIndex.drop(ref);
		}
		for (const ref of here) {
			const item = mediaIndex.get(ref) ? undefined : await readHere(ref);
			if (item) mediaIndex.set(item);
		}
	}
}

// ---- To the account ----

let told = false;

async function upload(item: MediaItem): Promise<boolean> {
	const { file, ref } = item;
	// One still waiting to be fetched came from the account.
	if (file === undefined || mediaIndex.waiting(ref)) return true;
	const { id, part } = placeOf(ref);
	const blob = await part?.read(id);
	if (!blob) return false;
	const bytes = new Uint8Array(await blob.arrayBuffer());
	// Changed since: that change is on its way here too.
	if ((await sha256Hex(bytes)) !== file) return false;
	try {
		await accountApi.putFile(file, bytes);
	} catch (e) {
		if (e instanceof AccountApiError && e.status === ACCOUNT_FULL && !told) {
			told = true;
			toast(t('account.sync.full'), t('account.sync.fullDetail'));
		}
		return false;
	}
	return true;
}

/** One upload at a time: a first sign-in can have a whole Library to send. */
let uploads: Promise<unknown> = Promise.resolve();
function inTurn(item: MediaItem): Promise<boolean> {
	const next = uploads.then(() => upload(item));
	uploads = next.catch(() => {});
	return next.catch((e: unknown) => {
		fail(e);
		return false;
	});
}

// ---- From the account ----

const sameItem = (a: MediaItem | undefined, b: MediaItem) =>
	JSON.stringify(a) === JSON.stringify(b);

function unread(): string[] {
	const raw = readStored<{ build?: unknown; files?: unknown }>(UNREAD_KEY);
	return raw?.build === version && Array.isArray(raw.files) ? raw.files : [];
}

async function fetched(item: MediaItem): Promise<Blob | undefined> {
	const { type, text, file } = item;
	if (text !== undefined) return new Blob([text], { type });
	const bytes = file && (await accountApi.getFile(file));
	if (!bytes || (await sha256Hex(new Uint8Array(bytes))) !== file) return undefined;
	return new Blob([bytes], { type });
}

/** Fetches and shows one of the account's, unless it changed here or there meanwhile. */
async function bring(item: MediaItem): Promise<void> {
	const { ref } = item;
	const { id, part } = placeOf(ref);
	const blob = await fetched(item);
	const wanted = () => mediaIndex.waiting(ref) && sameItem(mediaIndex.get(ref), item);
	if (!part || !blob || !wanted()) return;
	const shown = await mediaQuietly(ref, () => part.write(id, blob));
	if (shown && wanted()) mediaIndex.set(item);
	else if (!shown && item.file) {
		writeStored(UNREAD_KEY, { build: version, files: [...unread(), item.file] });
	}
}

let fetching: Promise<void> | undefined;
/** Fetches everything still waiting, one at a time; what fails is tried again next visit. */
function fetchWaiting(): Promise<void> {
	const tried: string[] = [];
	const next = () =>
		mediaIndex
			.items()
			.find(
				(item) =>
					mediaIndex.waiting(item.ref) &&
					!tried.includes(JSON.stringify(item)) &&
					!(item.file && unread().includes(item.file))
			);
	return (fetching ??= (async () => {
		for (let item = next(); item && account.user; item = next()) {
			tried.push(JSON.stringify(item));
			try {
				await bring(item);
			} catch (e) {
				// Out of reach: the rest wait for the connection.
				if (e instanceof AccountApiError && e.status === 0) return;
				fail(e);
			}
		}
	})().finally(() => (fetching = undefined)));
}

// ---- The list ----

async function followMedia() {
	/** Changes made while the stores are looked through wait for that. */
	let looking: Promise<void> = Promise.resolve();
	let started = false;
	onMediaChanged((ref) => {
		looking = looking.then(() => changed(ref)).catch(fail);
	});
	looking = lookAround();
	await looking;
	let items = mediaIndex.items();

	const list = followList<MediaItem>({
		kind: 'media',
		linkedKey: 'grim-games:media-linked',
		setAsideKey: 'grim-games:media-before-sync',
		docId: ({ ref }) => docIdFor(`${placeOf(ref).name}-`, placeOf(ref).id),
		toBody: (item) => item,
		fromBody: parseMedia,
		// A plain board or the script's picture chosen for one game isn't something people know they made.
		asked: ({ file }) => file !== undefined,
		prepare: inTurn,
		current: () => items,
		show(next) {
			const refs = next.map((item) => item.ref);
			const gone = items.filter((item) => !refs.includes(item.ref));
			for (const item of next) {
				if (!sameItem(mediaIndex.get(item.ref), item)) mediaIndex.set(item, true);
			}
			for (const { ref } of gone) {
				mediaIndex.drop(ref);
				const { id, part } = placeOf(ref);
				mediaQuietly(ref, async () => part?.remove(id)).catch(fail);
			}
			items = next;
			void fetchWaiting();
		}
	});
	started = true;

	async function changed(ref: string): Promise<void> {
		const item = await readHere(ref);
		if (item) mediaIndex.set(item);
		else mediaIndex.drop(ref);
		if (!started) return;
		const before = items;
		const at = before.findIndex((one) => one.ref === ref);
		const rest = before.filter((one) => one.ref !== ref);
		items = !item ? rest : at < 0 ? [...before, item] : before.with(at, item);
		list.changed(before, items);
	}

	window.addEventListener('online', () => void fetchWaiting());
	// What an earlier visit couldn't fetch.
	void fetchWaiting();
	return {
		...list,
		/** The sheet's no: this device's stay where they are and nothing is synced here. */
		skip: () => void accountSync.setEnabled('media', false)
	};
}

let following: ReturnType<typeof followMedia> | undefined;
export const mediaSync = () => (following ??= followMedia());
