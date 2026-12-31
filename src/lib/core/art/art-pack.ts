/**
 * Character art packs (Trevor, 2026-12-17: "allow loading art packs separate from games, so
 * that players can use different art for characters"): pictures named by character id that a
 * device shows instead of the app's own icons. A pack belongs to no game or script: it covers
 * whichever characters it names, and every other character keeps its usual icon.
 *
 * The file is plain JSON, so anyone can write one by hand:
 *
 *     { "kind": "art-pack", "format": 1, "id": "inked", "name": "Inked",
 *       "pictures": { "imp": "https://…/imp.png",
 *                     "washerwoman": { "good": "data:image/webp;base64,…", "evil": "…" } } }
 *
 * A picture is a link (https) or the picture itself as a `data:` address. A character's entry is
 * one picture for every alignment, or `default`, `good` and `evil` pictures, any of them left out.
 */
import { isSafeDataPicture } from './picture-size.ts';
import { isObject } from '#lib/core/data/validate.ts';

export const ART_PACK_KIND = 'art-pack';
/** Bumped when the format changes incompatibly; a file in another format doesn't load. */
export const ART_PACK_FORMAT = 1;
/**
 * The largest pack file, in characters of JSON, the same as a script's (Trevor, 2026-12-31: 1.9 MB
 * "seems like a weird size"): 184 characters with a good and an evil picture each came to 1 MB.
 */
export const MAX_ART_PACK_CHARS = 2_000_000;
/** The most characters one pack may name. */
export const MAX_ART_CHARACTERS = 1000;
export const MAX_ART_NAME = 60;
export const MAX_ART_AUTHOR = 60;
export const MAX_ART_ABOUT = 2000;
/** A pack id: lower-case letters, digits and hyphens. */
const PACK_ID = /^[a-z0-9][a-z0-9-]{0,59}$/;
/** A character id as scripts write them (TPI's are lower-case letters; homebrew may add more). */
const CHARACTER_ID = /^[A-Za-z0-9_-]{1,80}$/;

/** One character's pictures: for every alignment, or for good and evil apart. */
export interface CharacterArt {
	default?: string;
	good?: string;
	evil?: string;
}

const SLOTS = ['default', 'good', 'evil'] as const;
export type ArtSlot = (typeof SLOTS)[number];

export interface ArtPack {
	kind: typeof ART_PACK_KIND;
	format: typeof ART_PACK_FORMAT;
	id: string;
	name: string;
	author?: string;
	about?: string;
	/** By character id. */
	pictures: Record<string, CharacterArt>;
}

/** Why a file isn't a pack this app can use. */
export type ArtPackProblem =
	| 'not-a-pack'
	| 'other-format'
	| 'too-large'
	| 'no-id'
	| 'no-name'
	| 'too-long'
	| 'no-pictures'
	| 'too-many'
	| 'bad-picture';

export type ArtPackRead =
	{ ok: true; pack: ArtPack } | { ok: false; problem: ArtPackProblem; where?: string };

/** Whether parsed JSON says it is an art pack (of any format), so Add can route it here. */
export function isArtPackFile(json: unknown): boolean {
	return isObject(json) && json.kind === ART_PACK_KIND;
}

/**
 * Whether a string is a picture a pack may hold: an https link, or a PNG, JPEG or WebP `data:`
 * picture of at most 1024 pixels a side (security review W3, 2026-12-18: an SVG can take very
 * long to draw, and a small file can claim enough pixels to need gigabytes).
 */
export function isPicture(value: unknown): value is string {
	if (typeof value !== 'string' || value.length === 0) return false;
	if (value.startsWith('data:')) return isSafeDataPicture(value);
	if (!value.startsWith('https://') || /\s/.test(value)) return false;
	try {
		return new URL(value).protocol === 'https:';
	} catch {
		return false;
	}
}

const fail = (problem: ArtPackProblem, where?: string): ArtPackRead => ({
	ok: false,
	problem,
	...(where ? { where } : {})
});

function optionalText(value: unknown, max: number): string | undefined | false {
	if (value === undefined) return undefined;
	if (typeof value !== 'string') return false;
	const text = value.trim();
	if (text.length > max) return false;
	return text || undefined;
}

function readArt(value: unknown): CharacterArt | undefined {
	if (isPicture(value)) return { default: value };
	if (!isObject(value)) return undefined;
	const art: CharacterArt = {};
	for (const [key, picture] of Object.entries(value)) {
		if (!SLOTS.includes(key as ArtSlot) || !isPicture(picture)) return undefined;
		art[key as ArtSlot] = picture;
	}
	return Object.keys(art).length ? art : undefined;
}

/** A pack from parsed JSON, or what is wrong with it. `size` is the file's length, if known. */
export function readArtPack(json: unknown, size?: number): ArtPackRead {
	if (!isArtPackFile(json)) return fail('not-a-pack');
	const file = json as Record<string, unknown>;
	if (file.format !== ART_PACK_FORMAT) return fail('other-format');
	if ((size ?? JSON.stringify(file).length) > MAX_ART_PACK_CHARS) return fail('too-large');
	if (typeof file.id !== 'string' || !PACK_ID.test(file.id)) return fail('no-id', 'id');
	const name = optionalText(file.name, MAX_ART_NAME);
	if (name === false) return fail('too-long', 'name');
	if (!name) return fail('no-name', 'name');
	const author = optionalText(file.author, MAX_ART_AUTHOR);
	if (author === false) return fail('too-long', 'author');
	const about = optionalText(file.about, MAX_ART_ABOUT);
	if (about === false) return fail('too-long', 'about');
	if (!isObject(file.pictures)) return fail('no-pictures', 'pictures');
	const entries = Object.entries(file.pictures);
	if (entries.length === 0) return fail('no-pictures', 'pictures');
	if (entries.length > MAX_ART_CHARACTERS) return fail('too-many', 'pictures');
	const pictures: Record<string, CharacterArt> = {};
	for (const [id, value] of entries) {
		const art = CHARACTER_ID.test(id) ? readArt(value) : undefined;
		if (!art) return fail('bad-picture', id);
		pictures[id] = art;
	}
	return {
		ok: true,
		pack: {
			kind: ART_PACK_KIND,
			format: ART_PACK_FORMAT,
			id: file.id,
			name,
			...(author ? { author } : {}),
			...(about ? { about } : {}),
			pictures
		}
	};
}

/**
 * Whether every picture is held in the pack rather than linked: a Workshop pack must be (Trevor,
 * 2026-12-18, security review W2 A), so its checksum covers every picture and nothing loads
 * from another site.
 */
export function holdsItsPictures(pack: ArtPack): boolean {
	return Object.values(pack.pictures).every((art) =>
		Object.values(art).every((picture) => picture.startsWith('data:'))
	);
}

/**
 * The pack as a file: a character with only one picture for every alignment is written as just
 * that picture.
 */
export function artPackFile(pack: ArtPack): Record<string, unknown> {
	const pictures = Object.fromEntries(
		Object.entries(pack.pictures).map(([id, art]) => {
			const keys = Object.keys(art);
			return [id, keys.length === 1 && art.default ? art.default : art];
		})
	);
	return { ...pack, pictures };
}

/** The pack as file text, as Download saves it and a room or the Workshop stores it. */
export function artPackText(pack: ArtPack): string {
	return JSON.stringify(artPackFile(pack));
}

/**
 * The picture a pack has for a character with this alignment: its own for that alignment, else
 * its one for every alignment, else the other alignment's, so a character keeps the pack's look
 * when it changes team. Undefined when the pack leaves the character out.
 */
export function artFor(
	pack: ArtPack,
	characterId: string,
	alignment: string | undefined
): string | undefined {
	const art = Object.hasOwn(pack.pictures, characterId) ? pack.pictures[characterId] : undefined;
	if (!art) return undefined;
	// A pack draws good and evil; a third team (a game's own alignment) gets the default picture.
	const own = alignment === 'good' || alignment === 'evil' ? art[alignment] : undefined;
	return own ?? art.default ?? art.good ?? art.evil;
}

const fold = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, '');

/**
 * Which character and alignment a picture file is for, from its name (`imp.png` for every
 * alignment, `imp_e.png` or `imp-evil.png` for the evil Imp, `Fortune Teller_g.webp` for the good
 * Fortune Teller). Case, spaces, hyphens and underscores in the name don't matter. Undefined when
 * the name matches none of `ids`.
 */
export function pictureFor(
	fileName: string,
	ids: readonly string[]
): { id: string; slot: ArtSlot } | undefined {
	const base = fileName.replace(/\.[A-Za-z0-9]+$/, '');
	const byFold = new Map(ids.map((id) => [fold(id), id]));
	const whole = byFold.get(fold(base));
	if (whole) return { id: whole, slot: 'default' };
	const team = base.match(/^(.*?)[\s_-]+(g|good|e|evil)$/i);
	if (!team) return undefined;
	const id = byFold.get(fold(team[1]));
	if (!id) return undefined;
	return { id, slot: team[2].toLowerCase().startsWith('g') ? 'good' : 'evil' };
}

/** A pack id made from its name, with `suffix` (a few random letters) so two never clash. */
export function artPackId(name: string, suffix: string): string {
	const slug = name
		.toLowerCase()
		.normalize('NFKD')
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '')
		.slice(0, 40);
	return [slug, suffix.toLowerCase().replace(/[^a-z0-9]/g, '')].filter(Boolean).join('-') || 'art';
}

/** A new pack from pictures matched to characters (`pictureFor`). */
export function packFromPictures(
	id: string,
	name: string,
	pictures: readonly { id: string; slot: ArtSlot; picture: string }[]
): ArtPack {
	const byId: Record<string, CharacterArt> = {};
	for (const p of pictures) byId[p.id] = { ...byId[p.id], [p.slot]: p.picture };
	return { kind: ART_PACK_KIND, format: ART_PACK_FORMAT, id, name, pictures: byId };
}
