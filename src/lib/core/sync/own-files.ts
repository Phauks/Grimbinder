/**
 * The Storyteller's own files a room offers that aren't on the Workshop (Trevor, 2026-12-18:
 * "make sure the user gives special consent, and allow users to inspect the files before they
 * take it"): an art pack (room-art.ts), a sound pack (room-sound-packs.ts) or the game's
 * script. Each is named by the SHA-256 of
 * its file text, so a phone can check it is unchanged since the Storyteller offered it, and its
 * outside pictures load only once the player trusts it.
 */
import { isSafeDataPicture } from '#lib/core/art/picture-size.ts';
import { isBundledGame } from '#lib/core/data/ruleset/index.ts';
import { homebrewJson } from '#lib/core/data/script.ts';
import { isBundledPicture } from '#lib/core/data/script-collections.ts';
import type { Script } from '#lib/core/data/types.ts';
import type { Json } from '#lib/core/data/validate.ts';
import { outsideLink } from '#lib/core/text/outside-link.ts';
import { MAX_OWN_SITES, type OwnFileFacts, type RoomArt } from './room-art.ts';
import type { RoomNeed } from './room-needs.ts';
import type { RoomSoundPack } from './room-sound-packs.ts';

/** The kinds of own file a room offers. */
export type OwnKind = 'art-pack' | 'sound-pack' | 'script';

/** One own file, as the lobby, its game's page and a phone list it. */
export interface OwnFile {
	kind: OwnKind;
	/** The SHA-256 of the file's text, in hex. */
	hash: string;
	name: string;
	own: OwnFileFacts;
}

/** What the room keeps of its script's file: its checksum, and its facts when it is the Storyteller's own. */
export interface RoomScriptFile {
	hash: string;
	own?: OwnFileFacts;
}

/** The script as a file in TPI's format: `_meta`, official ids and its own characters. */
export function scriptFile(script: Script): unknown[] {
	const jinxes = new Map<string, Json[]>();
	for (const { characters, reason, rules } of script.jinxes ?? []) {
		const [a, b] = characters;
		jinxes.set(a, [...(jinxes.get(a) ?? []), { id: b, reason, ...(rules ? { rules } : {}) }]);
	}
	const entries = script.entries.map((entry) => {
		if (entry.kind === 'official') {
			const own = jinxes.get(entry.id);
			return own ? { id: entry.id, jinxes: own } : entry.id;
		}
		const out: Json = homebrewJson(entry.character);
		const own = jinxes.get(entry.character.id);
		if (own) out.jinxes = own;
		return out;
	});
	return script.meta ? [{ id: '_meta', ...script.meta }, ...entries] : entries;
}

/** The script file's text, the one its checksum is of. */
export function scriptFileText(script: Script): string {
	return JSON.stringify(scriptFile(script));
}

/** Every picture a script shows: its custom characters' icons, and its logo and background. */
function scriptPictures(script: Script): string[] {
	const pictures: string[] = [];
	const add = (value: unknown) => {
		if (typeof value === 'string') pictures.push(value);
		else if (Array.isArray(value)) for (const v of value) add(v);
	};
	add(script.meta?.logo);
	add(script.meta?.background);
	for (const entry of script.entries) if (entry.kind === 'custom') add(entry.character.image);
	return pictures;
}

/**
 * What a player sees of the script before trusting it, or undefined when it holds nothing of
 * the Storyteller's own: only official characters and no pictures.
 */
export function ownScriptFacts(script: Script, bytes: number): OwnFileFacts | undefined {
	// A bundled script's logo comes with the app, like its characters.
	const pictures = scriptPictures(script).filter((p) => !isBundledPicture(p));
	// A bundled game's own characters (Classic Werewolf's Seer) come with every phone. A
	// character only claims to be one, but its pictures still count below. A game from a file is
	// the Storyteller's own, so its characters are too.
	const ruleset = script.meta?.ruleset;
	const game = ruleset && isBundledGame(ruleset) ? ruleset : undefined;
	const ownCharacters = script.entries.some(
		(e) => e.kind === 'custom' && !(game && e.character.game === game)
	);
	if (!ownCharacters && pictures.length === 0) return undefined;
	const sites = new Set<string>();
	let held = 0;
	for (const picture of pictures) {
		if (picture.startsWith('data:')) {
			if (isSafeDataPicture(picture)) held++;
		} else {
			const host = outsideLink(picture)?.host.toLowerCase();
			if (host) sites.add(host);
		}
	}
	return { bytes, pictures: held, sites: [...sites].sort().slice(0, MAX_OWN_SITES) };
}

/** A character icon that comes with the app, so with every phone: no one else's picture. */
const APP_ICON = /^\/data\/icons\/[a-z0-9-]+\/[a-z0-9_-]+\.svg$/;

/** Whether a phone may show a picture of a script it got from a room. */
function shown(picture: string, trusted: boolean): boolean {
	return (
		APP_ICON.test(picture) ||
		(trusted && (!picture.startsWith('data:') || isSafeDataPicture(picture)))
	);
}

/**
 * The script as a phone shows it: with none of its pictures until its player trusts it, and
 * never a `data:` picture that isn't a PNG, JPEG or WebP of a safe size.
 */
export function scriptForPhone(script: Script, trusted: boolean): Script {
	const keep = (value: string | string[] | undefined) => {
		if (value === undefined) return undefined;
		const list = (Array.isArray(value) ? value : [value]).filter((p) => shown(p, trusted));
		if (!list.length) return undefined;
		return Array.isArray(value) ? list : list[0];
	};
	const meta = script.meta && { ...script.meta };
	if (meta) {
		const logo = keep(meta.logo);
		const background = keep(meta.background);
		delete meta.logo;
		delete meta.background;
		if (logo !== undefined) meta.logo = logo as string;
		if (background !== undefined) meta.background = background as string;
	}
	return {
		...script,
		...(meta ? { meta } : {}),
		entries: script.entries.map((entry) => {
			if (entry.kind !== 'custom' || entry.character.image === undefined) return entry;
			const { image, ...character } = entry.character;
			const kept = keep(image);
			return {
				kind: 'custom',
				character: kept === undefined ? character : { ...character, image: kept }
			};
		})
	};
}

/** Where a room's script file is loaded: in the path, never a query string. */
export function roomScriptPath(code: string, hash: string): string {
	return `/api/room/${code}/script/${hash}`;
}

/** The room code and script a path names, or undefined for any other path. */
export function parseRoomScriptPath(pathname: string): { code: string; hash: string } | undefined {
	const match = pathname.match(/^\/api\/room\/([^/]+)\/script\/([0-9a-f]{64})$/);
	return match ? { code: match[1], hash: match[2] } : undefined;
}

/** Whether the room's script is a Workshop item, or comes with a game that is one. */
export const scriptFromWorkshop = (needs: readonly RoomNeed[] | undefined): boolean =>
	needs?.some((n) => n.kind === 'script' || n.kind === 'game') ?? false;

/**
 * The own files a room offers: its art and sound packs when not on the Workshop, and its script when it
 * holds the Storyteller's own and the game doesn't play it from the Workshop.
 */
export function ownFilesOf(
	art: RoomArt | undefined,
	script: { name?: string; file?: RoomScriptFile } | undefined,
	needs: readonly RoomNeed[] | undefined,
	soundPacks: readonly RoomSoundPack[] = []
): OwnFile[] {
	const files: OwnFile[] = [];
	if (art?.own) files.push({ kind: 'art-pack', hash: art.hash, name: art.name, own: art.own });
	for (const { hash, name, own } of soundPacks)
		if (own)
			files.push({ kind: 'sound-pack', hash, name, own: { ...own, pictures: 0, sites: [] } });
	if (script?.file?.own && !scriptFromWorkshop(needs)) {
		files.push({
			kind: 'script',
			hash: script.file.hash,
			name: script.name ?? '',
			own: script.file.own
		});
	}
	return files;
}
