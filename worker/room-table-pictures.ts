/**
 * The pictures of a table opened from a file, kept in its room (room-table.ts). Each is named by
 * the SHA-256 of its bytes.
 */
import { sha256Hex } from '../src/lib/core/codes/hash.ts';
import {
	PICTURE_HELD_STATUS,
	type PictureAnswer,
	type PictureState
} from '../src/lib/core/protocol/pictures/picture-check.ts';
import { isRoomImageType } from '../src/lib/core/sync/room-images.ts';
import { MAX_TABLE_PICTURES, MAX_TABLE_PICTURES_BYTES } from '../src/lib/core/sync/room-table.ts';
import { deleteMany } from './many-keys.ts';
import { SeenFine } from './pictures/seen-fine.ts';

const PICTURE = 'table:picture:';
/** Their names and sizes, kept apart so they are counted and deleted without being read. */
const PICTURES = 'table:pictures';

interface StoredPicture {
	type: string;
	bytes: ArrayBuffer;
}

/** What the app's picture check says of one. */
export type CheckPicture = (bytes: ArrayBuffer, hash: string) => Promise<PictureState>;

export class RoomTablePictures {
	readonly #storage: DurableObjectStorage;
	readonly #seen = new SeenFine();

	constructor(storage: DurableObjectStorage) {
		this.#storage = storage;
	}

	/** One as anyone in the room loads it. */
	async show(hash: string, checked: CheckPicture): Promise<Response> {
		const picture = await this.#read(hash);
		// Checked as it is sent too, as an admin may have said no to it since it came.
		const state = picture && (await this.#seen.state(hash, () => checked(picture.bytes, hash)));
		// One that is only held may be allowed yet; one removed is not to stay here either.
		if (state === 'removed') await this.drop((one) => one === hash);
		if (!picture || state !== 'fine') return new Response('No such picture', { status: 404 });
		return new Response(picture.bytes, {
			headers: {
				'Content-Type': picture.type,
				// Its address names its bytes, so it never changes; an hour, so a removed one goes.
				'Cache-Control': 'private, max-age=3600',
				'X-Content-Type-Options': 'nosniff'
			}
		});
	}

	/** One whatever is thought of it, for an admin about to hide it. */
	toHide(hash: string): Promise<StoredPicture | undefined> {
		this.#seen.askAlways(hash);
		return this.#read(hash);
	}

	async keep(
		hash: string,
		image: Uint8Array,
		type: string | null,
		checked: CheckPicture
	): Promise<Response> {
		if (!isRoomImageType(type)) return new Response('Not a picture', { status: 415 });
		if ((await sha256Hex(image)) !== hash) return new Response('Wrong hash', { status: 400 });
		const bytes = image.slice().buffer;
		const state = await checked(bytes, hash);
		if (state !== 'fine')
			return Response.json({ state } satisfies PictureAnswer, { status: PICTURE_HELD_STATUS });
		const kept = await this.#kept();
		const others = Object.entries(kept).filter(([other]) => other !== hash);
		const used = others.reduce((sum, [, size]) => sum + size, 0);
		if (others.length >= MAX_TABLE_PICTURES || used + image.length > MAX_TABLE_PICTURES_BYTES)
			return new Response('The table is full', { status: 507 });
		await this.#storage.put({
			[PICTURE + hash]: { type, bytes } satisfies StoredPicture,
			[PICTURES]: { ...kept, [hash]: image.length }
		});
		return new Response(null, { status: 204 });
	}

	async drop(which: (hash: string) => boolean): Promise<void> {
		const kept = await this.#kept();
		const gone = Object.keys(kept).filter(which);
		if (!gone.length) return;
		for (const hash of gone) delete kept[hash];
		await this.#storage.put(PICTURES, kept);
		await deleteMany(
			this.#storage,
			gone.map((hash) => PICTURE + hash)
		);
	}

	clear(): Promise<void> {
		this.#seen.clear();
		return this.drop(() => true);
	}

	#read(hash: string): Promise<StoredPicture | undefined> {
		return this.#storage.get<StoredPicture>(PICTURE + hash);
	}

	async #kept(): Promise<Record<string, number>> {
		return (await this.#storage.get<Record<string, number>>(PICTURES)) ?? {};
	}
}
