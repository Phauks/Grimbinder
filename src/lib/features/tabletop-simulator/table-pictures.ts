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
	roomTableCamePath,
	roomTablePath,
	roomTablePicturePath
} from '#lib/core/sync/room-table.ts';
import {
	pictureCopies,
	withPictures,
	type PictureCopy,
	type SheetPart,
	type TableLayout
} from '#lib/core/tabletop-simulator/to-table.ts';
import type { RoomPicture } from '#lib/core/open-table/late-pictures.ts';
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

/** Every copy a table needs: what shows on it first, and its screens' pictures last. */
export function tableCopies(layout: TableLayout, screens: readonly string[]): PictureCopy[] {
	const own = pictureCopies(layout);
	// Nothing stands in for a screen's, so those keep their room where there is too much.
	const room = Math.max(0, MAX_TABLE_PICTURES - screens.length);
	return [
		...own.slice(0, room),
		...screens.map((link) => ({ key: SCREEN_KEY + link, link })),
		...own.slice(room)
	];
}
const SCREEN_KEY = 'screen ';

/** The name a picture's sides wait under: the same each time, so a reload of the page finds them. */
const waitingName = (key: string) => sha256Hex(`waits ${key}`);

const sendJson = (path: string, { key }: Room, json: unknown): Promise<boolean> =>
	uploadRoomFile(path, key, new TextEncoder().encode(JSON.stringify(json)));

/** Puts the table in the room, its pieces waiting for their pictures; whether it took it. */
export async function putTable(
	layout: TableLayout,
	copies: readonly PictureCopy[],
	room: Room
): Promise<boolean> {
	const waiting = await Promise.all(
		copies
			.slice(0, MAX_TABLE_PICTURES)
			.map(async ({ key }) => [key, { waits: await waitingName(key) }] as const)
	);
	const { name, size } = layout;
	const pieces = withPictures(layout, new Map(waiting));
	return sendJson(roomTablePath(room.code), room, { name, size, pieces });
}

/** Tells the room which pictures are there, a few at a time, as each is stored with its pieces. */
class Arrivals {
	static readonly EVERY_MS = 1_000;
	#all: Record<string, RoomPicture | null> = {};
	#next: Record<string, RoomPicture | null> = {};
	#telling: Promise<unknown> | undefined;
	#room: Room;
	constructor(room: Room) {
		this.#room = room;
	}
	async came(key: string, picture: RoomPicture | undefined): Promise<void> {
		const name = await waitingName(key);
		this.#all[name] = this.#next[name] = picture ?? null;
		this.#telling ??= this.#tell().finally(() => (this.#telling = undefined));
	}
	async #tell(): Promise<void> {
		while (Object.keys(this.#next).length) {
			const pictures = this.#next;
			this.#next = {};
			// One that is lost on its way comes with the rest at the end.
			await sendJson(roomTableCamePath(this.#room.code), this.#room, { pictures });
			await new Promise((resolve) => setTimeout(resolve, Arrivals.EVERY_MS));
		}
	}
	/** Every one of them again, with word that they are the last. */
	async end(): Promise<boolean> {
		this.#next = {};
		await this.#telling;
		const whole = { pictures: this.#all, last: true };
		return sendJson(roomTableCamePath(this.#room.code), this.#room, whole);
	}
}

export interface LoadedPictures {
	/** How many pictures couldn't be copied. */
	missing: number;
	/** Each picture of its screens as the room has it, by its link. */
	screens: Record<string, string>;
	/** Each picture of its pieces as the room has it, by `PictureCopy.key`. */
	copies: Record<string, RoomPicture>;
}

/**
 * Brings the table in the room its pictures. Nothing when the room wasn't told of them all, or
 * `signal` stopped it. `onDone` hears how many copies are finished.
 */
export async function loadPictures(
	copies: readonly PictureCopy[],
	room: Room,
	signal: AbortSignal,
	onDone: (done: number) => void
): Promise<LoadedPictures | undefined> {
	const wanted = copies.slice(0, MAX_TABLE_PICTURES);
	const pictures = new Map<string, RoomPicture>();
	const share = new Share(wanted.length);
	const arrivals = new Arrivals(room);
	let done = copies.length - wanted.length;
	const fetching = atMost(FETCHED_AT_ONCE);
	const unpacking = atMost(UNPACKED_AT_ONCE);
	const sending = atMost(SENT_AT_ONCE);
	const copyLink = async (link: string, these: readonly PictureCopy[]) => {
		const made = await fetching(async () => {
			const size = these.some(({ part }) => part) ? 'sheet' : 'whole';
			const original = signal.aborted ? undefined : await loadedPicture(link, size);
			if (original) return unpacking(() => copiesOf(original, these, share));
			these.forEach(() => share.took(0));
			return [];
		});
		await Promise.all(
			these.map(({ key }, at) =>
				sending(async () => {
					const copy = signal.aborted ? undefined : made[at];
					const picture = copy && (await put(copy, room).catch(() => undefined));
					if (signal.aborted) return;
					if (picture) pictures.set(key, picture);
					if (!key.startsWith(SCREEN_KEY)) void arrivals.came(key, picture);
					onDone(++done);
				})
			)
		);
	};
	await Promise.all(
		[...Map.groupBy(wanted, ({ link }) => link)].map((group) => copyLink(...group))
	);
	if (signal.aborted || !(await arrivals.end())) return undefined;
	// A sheet counts once, however many of its parts are missing.
	const missing = copies.filter(({ key }) => !pictures.has(key)).map(({ link }) => link);
	const [screens, own] = [new Map<string, string>(), new Map<string, RoomPicture>()];
	for (const [key, picture] of pictures)
		if (key.startsWith(SCREEN_KEY)) screens.set(key.slice(SCREEN_KEY.length), picture.file);
		else own.set(key, picture);
	return {
		missing: new Set(missing).size,
		screens: Object.fromEntries(screens),
		copies: Object.fromEntries(own)
	};
}
