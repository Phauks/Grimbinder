/**
 * A player's side of a room's Workshop needs (core/sync/room-needs.ts; Trevor, 2026-12-18:
 * "Just give two options, 'Add to Library', 'Add for this Session'"). Each item a player lacks
 * is asked about once per room session: Add to Library downloads it at the version the game
 * uses; Add for this Session keeps nothing, since the room sends a phone what its game needs.
 */
import { FIRST_GAME } from '#lib/core/data/games/first-game.ts';
import { versionLabel } from '#lib/core/workshop/workshop-version.ts';
import { artPackId, readArtPack, type ArtPack } from '#lib/core/art/art-pack.ts';
import { loadScript } from '#lib/core/data/index.ts';
import { roomScriptPath, type OwnFile, type OwnKind } from '#lib/core/sync/own-files.ts';
import { roomArtPath } from '#lib/core/sync/room-art.ts';
import { roomSoundPackPath } from '#lib/core/sync/room-sound-packs.ts';
import { readSoundPack, soundPackText } from '#lib/core/sound/sound-pack.ts';
import { loadOfficialData } from '#lib/features/characters/game-data.svelte.ts';
import { chooseScript } from '#lib/features/scripts/current-script.svelte.ts';
import { answer, answeredNeed } from './room-answers.svelte.ts';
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

/** The version of an item this device has: the Library's, else the one that comes with the app. */
export const versionHere = (id: string): number | undefined =>
	libraryVersion(id) ?? (id === FIRST_GAME.item ? FIRST_GAME.version : undefined);

/** What the player of room `code` (or of a game they are about to join) is still asked about. */
export function unanswered(code: string, needs: readonly RoomNeed[] | undefined): RoomNeed[] {
	return (needs ?? []).filter((n) => asksFor(n, versionHere(n.id)) && !answeredNeed(code, n.id));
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
		for (const file of own) await keepOwn(code, file);
		for (const need of needs) {
			const download = await downloadItem(need.id, need.version).catch(() => {
				throw new AddError(
					t('room.needs.versionGone', { name: need.name, version: versionLabel(need.version) })
				);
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
