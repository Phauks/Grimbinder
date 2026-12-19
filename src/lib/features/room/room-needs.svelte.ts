/**
 * A player's side of a room's Workshop needs (core/sync/room-needs.ts; Trevor, 2026-12-18:
 * "Just give two options, 'Add to Library', 'Add for this Session'"). Each item a player lacks
 * is asked about once per room session: Add to Library downloads it at the version the game
 * uses; Add for this Session keeps nothing, since the room sends a phone what its game needs.
 */
import { asksFor, type RoomNeed } from '#lib/core/sync/room-needs.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { downloadItem, fetchItemPage } from '#lib/features/workshop/workshop-api.ts';
import {
	addDownload,
	AddError,
	libraryVersion
} from '#lib/features/workshop/workshop-library.svelte.ts';

/** Answered items, as `<room code>:<item id>`, for as long as this tab is open. */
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

function answer(code: string, needs: readonly RoomNeed[]): void {
	answered = [...new Set([...answered, ...needs.map((n) => `${code}:${n.id}`)])];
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

/** Add for this Session: nothing is kept, and the items aren't asked about again. */
export function addForSession(code: string, needs: readonly RoomNeed[]): void {
	answer(code, needs);
}

/**
 * Add to Library: each item at the version the game uses, in order (what is needed first).
 * Until the Workshop serves older versions, only the newest can be added; any other stays
 * for this session, and the error says which.
 */
export async function addToLibrary(code: string, needs: readonly RoomNeed[]): Promise<void> {
	try {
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
		answer(code, needs);
	}
}
