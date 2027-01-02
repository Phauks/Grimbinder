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
	MAX_TABLE_PICTURES_BYTES,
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
import { atMost } from '#lib/core/sync/at-most.ts';
import { emptied, shrinkImage } from '#lib/features/board/backgrounds.ts';
import { uploadRoomFile } from '#lib/features/room/room-file.ts';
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
/**
 * Fetching a picture, making its copies and sending them go on side by side, so none of them waits
 * for the connection while another could work. Unpacked, a sheet can take a quarter of a gigabyte,
 * so only a few are at a time.
 */
const FETCHED_AT_ONCE = 6;
const UNPACKED_AT_ONCE = 2;
const DRAWN_AT_ONCE = 4;
const SENT_AT_ONCE = 8;

/** One copy, ready to send. */
interface Made {
	picture: Blob;
	ratio: number;
}

type Room = { code: string; key: string };

const blobOf = (canvas: HTMLCanvasElement, type: string, quality: number) =>
	new Promise<Blob | undefined>((resolve) =>
		canvas.toBlob((blob) => resolve(blob ?? undefined), type, quality)
	);

const drawing = atMost(DRAWN_AT_ONCE);

/** The parts of one sheet, in order; none for one that couldn't be written. */
async function cutUp(
	original: Blob,
	parts: readonly SheetPart[],
	share: Share
): Promise<(Made | undefined)[]> {
	const sheet = await createImageBitmap(original);
	try {
		return await Promise.all(
			parts.map((part) =>
				drawing(async () => {
					let made: Made | undefined;
					for (const side of PART_SIDES) {
						const canvas = cutOut(sheet, part, side);
						const ratio = canvas.width / canvas.height;
						const picture = await written(canvas);
						emptied(canvas);
						made = picture && { picture, ratio };
						if (made && made.picture.size <= share.most) break;
					}
					share.took(made?.picture.size ?? 0);
					return made;
				})
			)
		);
	} finally {
		sheet.close();
	}
}

async function written(canvas: HTMLCanvasElement): Promise<Blob | undefined> {
	const webp = await blobOf(canvas, 'image/webp', 0.8);
	// A browser that can't write WebP gives a PNG, many times the size.
	return webp?.type === 'image/webp' ? webp : blobOf(canvas, 'image/jpeg', 0.8);
}

async function shrunk(original: Blob): Promise<Made> {
	const first = await shrinkImage(original, SIDE, 0.8, 'image/webp');
	const picture =
		first.size > MAX_TABLE_PICTURE_BYTES
			? await shrinkImage(original, 1280, 0.75, 'image/jpeg')
			: first;
	const { width, height } = await sizeOf(picture);
	return { picture, ratio: width / height };
}

async function put(
	{ picture, ratio }: Made,
	{ code, key }: Room
): Promise<RoomPicture | undefined> {
	const bytes = new Uint8Array(await picture.arrayBuffer());
	const file = await sha256Hex(bytes);
	const taken = await uploadRoomFile(roomTablePicturePath(code, file), key, bytes, picture.type);
	return taken ? { file, ratio } : undefined;
}

async function sizeOf(picture: Blob): Promise<{ width: number; height: number }> {
	const image = await createImageBitmap(picture);
	const { width, height } = image;
	image.close();
	return { width, height };
}

/** What is wanted of the picture at one link, in the same order; none for one that can't be made. */
async function copiesOf(
	original: Blob,
	copies: readonly PictureCopy[],
	share: Share
): Promise<(Made | undefined)[]> {
	const parts = copies.flatMap(({ part }) => part ?? []);
	// Not a picture after all, or too large for this device to unpack.
	const cut = parts.length ? await cutUp(original, parts, share).catch(() => []) : [];
	const made: (Made | undefined)[] = [];
	for (const { part } of copies) {
		const copy = part ? cut[parts.indexOf(part)] : await shrunk(original).catch(() => undefined);
		if (!part || !cut.length) share.took(copy?.picture.size ?? 0);
		made.push(copy);
	}
	return made;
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
 * the room didn't take the table, or `signal` stopped it. `onDone` hears how many copies are
 * finished.
 */
export async function openInRoom(
	layout: TableLayout,
	screens: readonly string[],
	room: Room,
	signal: AbortSignal,
	onDone: (done: number) => void
): Promise<OpenedTable | undefined> {
	const copies = tableCopies(layout, screens);
	const wanted = copies.slice(0, MAX_TABLE_PICTURES);
	const pictures = new Map<string, RoomPicture>();
	const share = new Share(wanted.length);
	let done = copies.length - wanted.length;
	const fetching = atMost(FETCHED_AT_ONCE);
	const unpacking = atMost(UNPACKED_AT_ONCE);
	const sending = atMost(SENT_AT_ONCE);
	const copyLink = async (link: string, these: readonly PictureCopy[]) => {
		const made = await fetching(async () => {
			const original = signal.aborted
				? undefined
				: await loadedPicture(link, these.some(({ part }) => part) ? 'sheet' : 'whole');
			if (original) return unpacking(() => copiesOf(original, these, share));
			these.forEach(() => share.took(0));
			return [];
		});
		await Promise.all(
			these.map(({ key }, at) =>
				sending(async () => {
					const copy = signal.aborted ? undefined : made[at];
					const picture = copy && (await put(copy, room).catch(() => undefined));
					if (picture) pictures.set(key, picture);
					onDone(++done);
				})
			)
		);
	};
	await Promise.all(
		[...Map.groupBy(wanted, ({ link }) => link)].map((group) => copyLink(...group))
	);
	if (signal.aborted) return undefined;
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
