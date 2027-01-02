/**
 * A Tabletop Simulator table's pictures, copied from their links into the room for as long as its
 * open table is there (core/sync/room-table.ts). Each goes through the picture check on its way in
 * (worker/pictures/), which can't make out the cards of a large sheet, so such a sheet is cut into
 * parts of a few cards and only the parts are sent (`pictureCopies`).
 */
import { sha256Hex } from '#lib/core/codes/hash.ts';
import {
	MAX_TABLE_PICTURE_BYTES,
	MAX_TABLE_PICTURES,
	roomTablePath,
	roomTablePicturePath
} from '#lib/core/sync/room-table.ts';
import {
	pictureCopies,
	withPictures,
	type PictureCopy,
	type RoomPicture,
	type SheetPart,
	type TableLayout
} from '#lib/core/tabletop-simulator/to-table.ts';
import { shrinkImage } from '#lib/features/board/backgrounds.ts';
import { uploadRoomFile } from '#lib/features/room/room-file.ts';
import { cutOut, loadedPicture } from './sheet.ts';

/** A board still reads at this, and the picture check takes no more. */
const SIDE = 1920;
/** Of a part of a sheet: over 300 for each card. */
const PART_SIDE = 1024;
/** Unpacked, a sheet can take a quarter of a gigabyte, so only a few at a time. */
const AT_ONCE = 3;

type Room = { code: string; key: string };

const blobOf = (canvas: HTMLCanvasElement, type: string, quality: number) =>
	new Promise<Blob | undefined>((resolve) =>
		canvas.toBlob((blob) => resolve(blob ?? undefined), type, quality)
	);

/** The parts of one sheet, in order; none for one that couldn't be written. */
async function cutUp(original: Blob, parts: readonly SheetPart[]): Promise<(Blob | undefined)[]> {
	const sheet = await createImageBitmap(original);
	const cut: (Blob | undefined)[] = [];
	for (const part of parts) {
		const canvas = cutOut(sheet, part, PART_SIDE);
		const webp = await blobOf(canvas, 'image/webp', 0.8);
		// A browser that can't write WebP gives a PNG, many times the size.
		cut.push(webp?.type === 'image/webp' ? webp : await blobOf(canvas, 'image/jpeg', 0.8));
	}
	sheet.close();
	return cut;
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
	onCopy: (copy: PictureCopy, picture: RoomPicture | undefined) => void
): Promise<void> {
	const original = await loadedPicture(link);
	const parts = copies.flatMap(({ part }) => part ?? []);
	// Not a picture after all, or too large for this device to unpack.
	const cut = original && parts.length ? await cutUp(original, parts).catch(() => []) : [];
	for (const copy of copies) {
		const made = copy.part
			? cut[parts.indexOf(copy.part)]
			: original && (await shrunk(original).catch(() => undefined));
		onCopy(copy, made && (await put(made, room).catch(() => undefined)));
	}
}

/** Every copy a table needs, its own screens' pictures first: nothing stands in for those. */
export const tableCopies = (layout: TableLayout, screens: readonly string[]): PictureCopy[] => [
	...screens.map((link) => ({ key: SCREEN_KEY + link, link })),
	...pictureCopies(layout)
];
const SCREEN_KEY = 'screen ';

export interface OpenedTable {
	/** How many pictures couldn't be copied. */
	missing: number;
	/** Each picture of its screens as the room has it, by its link. */
	screens: Record<string, string>;
	/** Each picture of its pieces as the room has it, by `PictureCopy.key`. */
	copies: Record<string, RoomPicture>;
}

/**
 * Puts the table in the room, its pictures first, with those at the `screens` links. Nothing when
 * the room didn't take the table. `onDone` hears how many copies are finished.
 */
export async function openInRoom(
	layout: TableLayout,
	screens: readonly string[],
	room: Room,
	onDone: (done: number) => void
): Promise<OpenedTable | undefined> {
	const copies = tableCopies(layout, screens);
	const wanted = copies.slice(0, MAX_TABLE_PICTURES);
	const waiting = [...Map.groupBy(wanted, ({ link }) => link)];
	const pictures = new Map<string, RoomPicture>();
	let done = copies.length - wanted.length;
	const work = async () => {
		for (let next = waiting.shift(); next; next = waiting.shift())
			await copyLink(...next, room, ({ key }, picture) => {
				if (picture) pictures.set(key, picture);
				onDone(++done);
			});
	};
	await Promise.all(Array.from({ length: AT_ONCE }, work));
	const { name, size } = layout;
	const files = screens.flatMap((link): [string, string][] => {
		const picture = pictures.get(SCREEN_KEY + link);
		return picture ? [[link, picture.file]] : [];
	});
	const file = JSON.stringify({
		name,
		size,
		pieces: withPictures(layout, pictures),
		pictures: files.map(([, hash]) => hash)
	});
	const taken = await uploadRoomFile(
		roomTablePath(room.code),
		room.key,
		new TextEncoder().encode(file)
	);
	// A sheet counts once, however many of its parts are missing.
	const missing = copies.filter(({ key }) => !pictures.has(key)).map(({ link }) => link);
	if (!taken) return undefined;
	const own = [...pictures].filter(([key]) => !key.startsWith(SCREEN_KEY));
	return {
		missing: new Set(missing).size,
		screens: Object.fromEntries(files),
		copies: Object.fromEntries(own)
	};
}
