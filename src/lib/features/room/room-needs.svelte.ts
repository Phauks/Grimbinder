/**
 * A player's side of a room's Workshop needs (core/sync/room-needs.ts; Trevor, 2026-12-18:
 * "Just give two options, 'Add to Library', 'Add for this Session'"). Each item a player lacks
 * is asked about once per room session: Add to Library downloads it at the version the game
 * uses; Add for this Session keeps nothing, since the room sends a phone what its game needs.
 */
import { artPackId, type ArtPack } from '#lib/core/art/art-pack.ts';
import type { RoomArt } from '#lib/core/sync/room-art.ts';
import { asksFor, type RoomNeed } from '#lib/core/sync/room-needs.ts';
import { characterArt, loadRoomPack } from '#lib/features/art/art-packs.svelte.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { downloadItem, fetchItemPage } from '#lib/features/workshop/workshop-api.ts';
import {
	addDownload,
	AddError,
	libraryVersion
} from '#lib/features/workshop/workshop-library.svelte.ts';

/**
 * Answered items, as `<room code>:<item id>`, and trusted own files, as `<room code>:own:<hash>`,
 * for as long as this tab is open.
 */
const KEY = 'grim-games:room-needs:answered';

function readAnswered(): string[] {
	try {
		const stored = JSON.parse(sessionStorage.getItem(KEY) ?? '[]') as unknown;
		return Array.isArray(stored) ? stored.filter((s): s is string => typeof s === 'string') : [];
	} catch {
		return [];
	}
}

let answered = $state.raw<readonly string[]>(
	typeof sessionStorage === 'undefined' ? [] : readAnswered()
);

function answer(code: string, needs: readonly RoomNeed[], own: readonly RoomArt[] = []): void {
	const keys = [...needs.map((n) => `${code}:${n.id}`), ...own.map((f) => ownKey(code, f))];
	answered = [...new Set([...answered, ...keys])];
	try {
		sessionStorage.setItem(KEY, JSON.stringify(answered));
	} catch {
		// Storage blocked: the answers hold until the page reloads.
	}
}

/** What the player of room `code` (or of a game they are about to join) is still asked about. */
export function unanswered(code: string, needs: readonly RoomNeed[] | undefined): RoomNeed[] {
	return (needs ?? []).filter(
		(n) => asksFor(n, libraryVersion(n.id)) && !answered.includes(`${code}:${n.id}`)
	);
}

const ownKey = (code: string, file: RoomArt) => `${code}:own:${file.hash}`;

/**
 * The Storyteller's own files (not on the Workshop) that room `code` offers and this player
 * hasn't trusted yet (Trevor, 2026-12-18: "make sure the user gives special consent").
 */
export function untrusted(code: string, art: RoomArt | undefined): RoomArt[] {
	return art?.own && !answered.includes(ownKey(code, art)) ? [art] : [];
}

/** Whether this phone may load what room `code` offers: on the Workshop, or trusted. */
export function mayLoad(code: string, art: RoomArt | undefined): art is RoomArt {
	return art !== undefined && (!art.own || answered.includes(ownKey(code, art)));
}

/**
 * Add for this Session: nothing is kept, and the items aren't asked about again. Own files
 * are trusted for the session, so the room's pack may load (`mayLoad`).
 */
export function addForSession(
	code: string,
	needs: readonly RoomNeed[],
	own: readonly RoomArt[] = []
): void {
	answer(code, needs, own);
}

/**
 * Add to Library: each item at the version the game uses, in order (what is needed first).
 * Until the Workshop serves older versions, only the newest can be added; any other stays
 * for this session, and the error says which.
 */
export async function addToLibrary(
	code: string,
	needs: readonly RoomNeed[],
	own: readonly RoomArt[] = []
): Promise<void> {
	try {
		for (const file of own) await keepOwn(code, file);
		for (const need of needs) {
			const page = await fetchItemPage(need.id);
			if (page?.item.version !== need.version) {
				throw new AddError(
					t('room.needs.versionLater', { name: need.name, version: need.version })
				);
			}
			await addDownload(need.kind, await downloadItem(need.id));
		}
	} finally {
		// Answered either way: what couldn't be added plays for this session.
		addForSession(code, needs, own);
	}
}

/**
 * Keeps the Storyteller's own pack in this device's Library, checked against the checksum the
 * room named. A pack of another's with the same id is never replaced: this one gets its own id.
 */
async function keepOwn(code: string, file: RoomArt): Promise<void> {
	const pack = await loadRoomPack(code, file.hash);
	if (!pack) throw new AddError(t('room.own.loadFailed', { name: file.name }));
	await characterArt.load();
	const clash = characterArt.pack(pack.id);
	const kept: ArtPack =
		clash && JSON.stringify(clash) !== JSON.stringify(pack)
			? { ...pack, id: artPackId(pack.name, file.hash.slice(0, 8)) }
			: pack;
	await characterArt.add(kept);
}
