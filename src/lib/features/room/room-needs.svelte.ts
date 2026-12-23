/**
 * A player's side of a room's Workshop needs (core/sync/room-needs.ts; Trevor, 2026-12-18:
 * "Just give two options, 'Add to Library', 'Add for this Session'"). Each item a player lacks
 * is asked about once per room session: Add to Library downloads it at the version the game
 * uses; Add for this Session keeps nothing, since the room sends a phone what its game needs.
 */
import { artPackId, readArtPack, type ArtPack } from '#lib/core/art/art-pack.ts';
import { loadScript } from '#lib/core/data/index.ts';
import { roomScriptPath, type OwnFile, type OwnKind } from '#lib/core/sync/own-files.ts';
import { roomArtPath, type RoomArt } from '#lib/core/sync/room-art.ts';
import { roomSoundPackPath } from '#lib/core/sync/room-sound-packs.ts';
import { readSoundPack, soundPackText } from '#lib/core/sound/sound-pack.ts';
import { loadOfficialData } from '#lib/features/characters/game-data.svelte.ts';
import { chooseScript } from '#lib/features/scripts/current-script.svelte.ts';
import { loadRoomFile } from './room-file.ts';
import { asksFor, type RoomNeed } from '#lib/core/sync/room-needs.ts';
import { characterArt } from '#lib/features/art/art-packs.svelte.ts';
import { soundPacks } from '#lib/features/sound/sound-packs.svelte.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { downloadItem } from '#lib/features/workshop/workshop-api.ts';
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

function answer(code: string, needs: readonly RoomNeed[], own: readonly OwnFile[] = []): void {
	const keys = [...needs.map((n) => `${code}:${n.id}`), ...own.map((f) => ownKey(code, f.hash))];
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

const ownKey = (code: string, hash: string) => `${code}:own:${hash}`;

/**
 * The Storyteller's own files (not on the Workshop) that room `code` offers and this player
 * hasn't trusted yet (Trevor, 2026-12-18: "make sure the user gives special consent").
 */
export function untrusted(code: string, files: readonly OwnFile[] | undefined): OwnFile[] {
	return (files ?? []).filter((f) => !answered.includes(ownKey(code, f.hash)));
}

/** Whether this player trusted room `code`'s own file `hash`, for this session or to keep. */
export function trusted(code: string, hash: string): boolean {
	return answered.includes(ownKey(code, hash));
}

/** Whether this phone may load the pack room `code` offers: on the Workshop, or trusted. */
export function mayLoad(code: string, art: RoomArt | undefined): art is RoomArt {
	return art !== undefined && (!art.own || trusted(code, art.hash));
}

/**
 * Add for this Session: nothing is kept, and the items aren't asked about again. Own files
 * are trusted for the session, so the room's pack may load (`mayLoad`).
 */
export function addForSession(
	code: string,
	needs: readonly RoomNeed[],
	own: readonly OwnFile[] = []
): void {
	answer(code, needs, own);
}

/**
 * Add to Library: each item at the version the game uses, in order (what is needed first). A
 * version the Workshop no longer keeps plays for this session only, and the error says which.
 */
export async function addToLibrary(
	code: string,
	needs: readonly RoomNeed[],
	own: readonly OwnFile[] = []
): Promise<void> {
	try {
		// What the Storyteller bought plays in this game, and only they keep it.
		for (const file of own) if (!file.own.paid) await keepOwn(code, file);
		for (const need of needs) {
			const download = await downloadItem(need.id, need.version).catch(() => {
				throw new AddError(t('room.needs.versionGone', { name: need.name, version: need.version }));
			});
			await addDownload(need.kind, download);
		}
	} finally {
		// Answered either way: what couldn't be added plays for this session.
		addForSession(code, needs, own);
	}
}

/**
 * The text of own file `file` of room `code`, only when its checksum matches: unchanged since
 * the Storyteller offered it. Undefined when it can't be loaded or doesn't match.
 */
export function loadOwnFileText(code: string, file: OwnFile): Promise<string | undefined> {
	return loadRoomFile(OWN_PATHS[file.kind](code, file.hash), file.hash);
}

const OWN_PATHS: Record<OwnKind, (code: string, hash: string) => string> = {
	'art-pack': roomArtPath,
	'sound-pack': roomSoundPackPath,
	script: roomScriptPath
};

/**
 * Keeps one of the Storyteller's own files in this device's Library, checked against the
 * checksum the room named. A pack of another's with the same id is never replaced: this one
 * gets its own id.
 */
async function keepOwn(code: string, file: OwnFile): Promise<void> {
	const text = await loadOwnFileText(code, file);
	const failed = () => new AddError(t('room.own.loadFailed', { name: file.name }));
	if (text === undefined) throw failed();
	if (file.kind === 'script') {
		const loaded = loadScript(JSON.parse(text) as unknown[], await loadOfficialData()).script;
		if (!loaded) throw failed();
		await chooseScript(loaded, { kind: 'share' });
		return;
	}
	if (file.kind === 'sound-pack') {
		const read = readSoundPack(JSON.parse(text), text.length);
		if (!read.ok) throw failed();
		await soundPacks.load();
		const clash = soundPacks.packs.find((p) => p.id === read.pack.id);
		await soundPacks.add(
			clash && soundPackText(clash) !== soundPackText(read.pack)
				? { ...read.pack, id: `${read.pack.id.slice(0, 51)}-${file.hash.slice(0, 8)}` }
				: read.pack
		);
		return;
	}
	const read = readArtPack(JSON.parse(text), text.length);
	if (!read.ok) throw failed();
	const pack = read.pack;
	await characterArt.load();
	const clash = characterArt.pack(pack.id);
	const kept: ArtPack =
		clash && JSON.stringify(clash) !== JSON.stringify(pack)
			? { ...pack, id: artPackId(pack.name, file.hash.slice(0, 8)) }
			: pack;
	await characterArt.add(kept);
}
