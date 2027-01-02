/**
 * The pictures of a table opened from a file, in the room's own storage for as long as the table is
 * there. Each goes through the picture check, and nobody is sent one that hasn't passed it.
 */
import { sha256Hex } from '../src/lib/core/codes/hash.ts';
import {
	PICTURE_HELD_STATUS,
	type PictureAnswer,
	type PictureState
} from '../src/lib/core/protocol/pictures/picture-check.ts';
import { atMost } from '../src/lib/core/sync/at-most.ts';
import { isRoomImageType } from '../src/lib/core/sync/room-images.ts';
import { MAX_TABLE_PICTURES, MAX_TABLE_PICTURES_BYTES } from '../src/lib/core/sync/room-table.ts';
import { SeenFine } from './pictures/seen-fine.ts';

const PICTURE = 'table:picture:';
/** Their names and sizes, kept apart so they are counted and deleted without being read. */
const PICTURES = 'table:pictures';
/** Cloudflare's limit on the keys of one delete. */
const KEYS_AT_ONCE = 128;

export type PictureCheck = (bytes: ArrayBuffer, hash: string) => Promise<PictureState>;

export interface StoredPicture {
	type: string;
	bytes: ArrayBuffer;
}

export class TablePictures {
	readonly #ctx: DurableObjectState;
	/** Hears of each picture the check says no to, once it is gone from here. */
	readonly #onRefused: (hash: string) => Promise<void>;
	readonly #seen = new SeenFine();
	/** The checker looks at one after another and has little memory, so only a few wait there. */
	readonly #checks = atMost(3);
	readonly #refused = new Set<string>();

	constructor(ctx: DurableObjectState, onRefused: (hash: string) => Promise<void>) {
		this.#ctx = ctx;
		this.#onRefused = onRefused;
	}

	/** Those of this table the check said no to. */
	get refused(): ReadonlySet<string> {
		return this.#refused;
	}

	/** Another table has none of them. */
	async clear(): Promise<void> {
		this.#seen.clear();
		this.#refused.clear();
		await this.drop(() => true);
	}

	async drop(drop: (hash: string) => boolean): Promise<void> {
		const kept = (await this.#ctx.storage.get<Record<string, number>>(PICTURES)) ?? {};
		const gone = Object.keys(kept).filter(drop);
		if (!gone.length) return;
		for (const hash of gone) delete kept[hash];
		await this.#ctx.storage.put(PICTURES, kept);
		const keys = gone.map((hash) => PICTURE + hash);
		for (let i = 0; i < keys.length; i += KEYS_AT_ONCE)
			await this.#ctx.storage.delete(keys.slice(i, i + KEYS_AT_ONCE));
	}

	/** The answer to someone who loads one; none when it isn't there or may not be shown. */
	async shown(hash: string, checked: PictureCheck): Promise<Response | undefined> {
		const picture = await this.#picture(hash);
		// Checked as it is sent too, as an admin may have said no to it since it came.
		const state = picture && (await this.#state(hash, checked));
		// One that is only held may be allowed yet; one removed is not to stay here either.
		if (state === 'removed') await this.#refuse(hash);
		if (!picture || state !== 'fine') return undefined;
		return new Response(picture.bytes, {
			headers: {
				'Content-Type': picture.type,
				// Its address names its bytes, so it never changes; an hour, so a removed one goes.
				'Cache-Control': 'private, max-age=3600',
				'X-Content-Type-Options': 'nosniff'
			}
		});
	}

	/** One of them, whatever is thought of it, for an admin about to hide it. */
	toHide(hash: string): Promise<StoredPicture | undefined> {
		this.#seen.askAlways(hash);
		return this.#picture(hash);
	}

	#picture(hash: string): Promise<StoredPicture | undefined> {
		return this.#ctx.storage.get<StoredPicture>(PICTURE + hash);
	}

	/** Read from the store at its turn, so the pictures that wait don't fill the room's memory. */
	#state(hash: string, checked: PictureCheck): Promise<PictureState> {
		const ask = async () => {
			const picture = await this.#picture(hash);
			return picture ? checked(picture.bytes, hash) : 'held';
		};
		return this.#seen.state(hash, () => this.#checks(ask));
	}

	/**
	 * Takes it at once and has it checked after, so the table doesn't wait for a hundred checks.
	 * Nobody is sent it before then, as `shown` waits for its check too.
	 */
	async keep(
		hash: string,
		image: Uint8Array,
		type: string | null,
		checked: PictureCheck
	): Promise<Response> {
		if (!isRoomImageType(type)) return new Response('Not a picture', { status: 415 });
		if ((await sha256Hex(image)) !== hash) return new Response('Wrong hash', { status: 400 });
		if (this.#refused.has(hash))
			return Response.json({ state: 'held' } satisfies PictureAnswer, {
				status: PICTURE_HELD_STATUS
			});
		const kept = (await this.#ctx.storage.get<Record<string, number>>(PICTURES)) ?? {};
		const others = Object.entries(kept).filter(([other]) => other !== hash);
		const used = others.reduce((sum, [, size]) => sum + size, 0);
		if (others.length >= MAX_TABLE_PICTURES || used + image.length > MAX_TABLE_PICTURES_BYTES)
			return new Response('The table is full', { status: 507 });
		const picture: StoredPicture = { type, bytes: image.slice().buffer };
		await this.#ctx.storage.put({
			[PICTURE + hash]: picture,
			[PICTURES]: { ...kept, [hash]: image.length }
		});
		this.#ctx.waitUntil(this.#checkKept(hash, checked));
		return new Response(null, { status: 204 });
	}

	async #checkKept(hash: string, checked: PictureCheck): Promise<void> {
		const state = await this.#state(hash, checked);
		// It may have gone with its table while it waited.
		if (state !== 'fine' && (await this.#picture(hash))) await this.#refuse(hash);
	}

	async #refuse(hash: string): Promise<void> {
		this.#refused.add(hash);
		await this.drop((other) => other === hash);
		await this.#onRefused(hash);
	}
}
