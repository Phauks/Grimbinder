/**
 * A kept table's pictures, copied from their links into the room for as long as its open table is
 * there (core/sync/room-table.ts). Each goes through the picture check on its way in
 * (worker/pictures/), which can't make out the cards of a large sheet, so such a sheet is cut into
 * parts of a few cards and only the parts are sent (`pictureCopies`).
 */
import { sha256Hex } from '#lib/core/codes/hash.ts';
import {
	MAX_TABLE_PICTURE_BYTES,
	MAX_TABLE_PICTURES,
	MAX_TABLE_PICTURES_BYTES,
	roomTablePath,
	roomTablePicturePath
} from '#lib/core/sync/room-table.ts';
import {
	pictureCopies,
	withPictures,
	type PictureCopy,
	type RoomPicture,
	type SheetPart
} from '#lib/core/open-table/table-pictures.ts';
import type { SavedTable } from '#lib/core/open-table/table-file.ts';
import { keptHash } from '#lib/core/open-table/kept-pictures.ts';
import { shrinkImage } from '#lib/features/board/backgrounds.ts';
import { uploadRoomFile } from '#lib/features/room/room-file.ts';
import type { TableLinks } from './kept-links.ts';
import { keptPictures } from './kept-pictures.svelte.ts';
import { cutOut, loadedPicture } from './sheet.ts';

/** A board still reads at this, and the picture check takes no more. */
const SIDE = 1920;
/**
 * Of a part of a sheet, the largest its share of the table's room allows: 640 for each card, which
 * is read up close (CardReader.svelte), down to over 300.
 */
const PART_SIDES = [SIDE, 1536, 1024];

/** What is left of the room for a table's pictures, shared among those still to come. */
class Share {
	#left = MAX_TABLE_PICTURES_BYTES;
	#pictures: number;
	constructor(pictures: number) {
		this.#pictures = pictures;
	}
	get most(): number {
		return Math.min(this.#left / Math.max(this.#pictures, 1), MAX_TABLE_PICTURE_BYTES);
	}
	/** One more is done with, whether or not it could be copied. */
	took(bytes: number): void {
		this.#left -= bytes;
		this.#pictures--;
	}
}
/** Unpacked, a sheet can take a quarter of a gigabyte, so only a few at a time. */
const AT_ONCE = 3;

type Room = { code: string; key: string };

const blobOf = (canvas: HTMLCanvasElement, type: string, quality: number) =>
	new Promise<Blob | undefined>((resolve) =>
		canvas.toBlob((blob) => resolve(blob ?? undefined), type, quality)
	);

/** The parts of one sheet, in order; none for one that couldn't be written. */
async function cutUp(
	original: Blob,
	parts: readonly SheetPart[],
	share: Share
): Promise<(Blob | undefined)[]> {
	const sheet = await createImageBitmap(original);
	const cut: (Blob | undefined)[] = [];
	for (const part of parts) {
		let picture: Blob | undefined;
		for (const side of PART_SIDES) {
			picture = await written(cutOut(sheet, part, side));
			if (picture && picture.size <= share.most) break;
		}
		share.took(picture?.size ?? 0);
		cut.push(picture);
	}
	sheet.close();
	return cut;
}

async function written(canvas: HTMLCanvasElement): Promise<Blob | undefined> {
	const webp = await blobOf(canvas, 'image/webp', 0.8);
	// A browser that can't write WebP gives a PNG, many times the size.
	return webp?.type === 'image/webp' ? webp : blobOf(canvas, 'image/jpeg', 0.8);
}

async function shrunk(original: Blob): Promise<Blob> {
	const picture = await shrinkImage(original, SIDE, 0.8, 'image/webp');
	return picture.size > MAX_TABLE_PICTURE_BYTES
		? shrinkImage(original, 1280, 0.75, 'image/jpeg')
		: picture;
}

async function put(picture: Blob, { code, key }: Room): Promise<RoomPicture | undefined> {
	const { width, height } = await sizeOf(picture);
	const bytes = new Uint8Array(await picture.arrayBuffer());
	const file = await sha256Hex(bytes);
	const taken = await uploadRoomFile(roomTablePicturePath(code, file), key, bytes, picture.type);
	return taken ? { file, ratio: width / height } : undefined;
}

async function sizeOf(picture: Blob): Promise<{ width: number; height: number }> {
	const image = await createImageBitmap(picture);
	const { width, height } = image;
	image.close();
	return { width, height };
}

/** Copies what is wanted of the picture at one link; `onCopy` hears of each, copied or not. */
async function copyLink(
	link: string,
	copies: readonly PictureCopy[],
	room: Room,
	share: Share,
	onCopy: (copy: PictureCopy, picture: RoomPicture | undefined) => void
): Promise<void> {
	const original = keptHash(link) ? await keptPictures.read(link) : await loadedPicture(link);
	const parts = copies.flatMap(({ part }) => part ?? []);
	// Not a picture after all, or too large for this device to unpack.
	const cut = original && parts.length ? await cutUp(original, parts, share).catch(() => []) : [];
	for (const copy of copies) {
		const made = copy.part
			? cut[parts.indexOf(copy.part)]
			: original && (await shrunk(original).catch(() => undefined));
		if (!copy.part || !cut.length) share.took(made?.size ?? 0);
		onCopy(copy, made && (await put(made, room).catch(() => undefined)));
	}
}

/** Every copy a table needs, its own screens' pictures first: nothing stands in for those. */
export const tableCopies = (
	pieces: SavedTable['pieces'],
	screens: readonly string[]
): PictureCopy[] => [
	...screens.map((link) => ({ key: SCREEN_KEY + link, link })),
	...pictureCopies(pieces)
];
const SCREEN_KEY = 'screen ';

export interface InRoom {
	/** How many pictures couldn't be copied; a sheet counts once, however many parts it's in. */
	missing: number;
	/** Where each picture in the room was copied from, by its name there. */
	links: TableLinks;
	/** Each picture of its screens as the room has it, by its link. */
	screens: Record<string, string>;
	/** Each picture of its pieces as the room has it, by `PictureCopy.key`. */
	copies: Record<string, RoomPicture>;
}

/**
 * Puts the table in the room, its pictures first, with those at the `screens` links; nothing when
 * the room didn't take it. `onDone` hears how many copies are finished.
 */
export async function openInRoom(
	{ name, size, pieces, seating, books }: SavedTable,
	screens: readonly string[],
	room: Room,
	onDone: (done: number) => void
): Promise<InRoom | undefined> {
	const copies = tableCopies(pieces, screens);
	const wanted = copies.slice(0, MAX_TABLE_PICTURES);
	const waiting = [...Map.groupBy(wanted, ({ link }) => link)];
	const pictures = new Map<string, RoomPicture>();
	const share = new Share(wanted.length);
	let done = copies.length - wanted.length;
	const work = async () => {
		for (let next = waiting.shift(); next; next = waiting.shift())
			await copyLink(...next, room, share, ({ key }, picture) => {
				if (picture) pictures.set(key, picture);
				onDone(++done);
			});
	};
	await Promise.all(Array.from({ length: AT_ONCE }, work));
	const files = screens.flatMap((link): [string, string][] => {
		const picture = pictures.get(SCREEN_KEY + link);
		return picture ? [[link, picture.file]] : [];
	});
	const file = JSON.stringify({
		name,
		size,
		seating,
		pieces: withPictures(pieces, pictures),
		books,
		pictures: files.map(([, hash]) => hash)
	});
	const taken = await uploadRoomFile(
		roomTablePath(room.code),
		room.key,
		new TextEncoder().encode(file)
	);
	if (!taken) return undefined;
	const missing = copies.filter(({ key }) => !pictures.has(key)).map(({ link }) => link);
	const links: TableLinks = {};
	for (const { key, link, part } of wanted) {
		const there = pictures.get(key);
		if (there) links[there.file] = { link, ...(part ? { part } : {}) };
	}
	const own = [...pictures].filter(([key]) => !key.startsWith(SCREEN_KEY));
	return {
		missing: new Set(missing).size,
		links,
		screens: Object.fromEntries(files),
		copies: Object.fromEntries(own)
	};
}
