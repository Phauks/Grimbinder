/**
 * Who this device's person blocked among the people in a room, by speaker id (Trevor,
 * 2026-12-25: what they write in the game's chat is covered). An account's blocks come from the
 * server, which knows whose account is whose here and says only which speakers are blocked
 * (worker/friends/room-blocks.ts). Anyone it can't block, such as a guest, or anyone at all for
 * someone who isn't signed in, is blocked in this room on this device.
 */
import { untrack } from 'svelte';
import { normaliseRoomCode } from '#lib/core/sync/room-code.ts';
import { account } from '#lib/features/account/account.svelte.ts';
import { call } from '#lib/features/account/account-api.ts';
import { reportError } from '#lib/features/errors/report.svelte.ts';
import { friends } from '#lib/features/friends/friends.svelte.ts';
import {
	FRIEND_ROOM_BLOCKS_API,
	type RoomBlocksRequest,
	type RoomBlocksResponse
} from '#lib/core/protocol/friends/friends-protocol.ts';
import { MAX_RECENT_ROOMS } from '#lib/features/room/recent-rooms.ts';
import { readParsed, writeStored } from '#lib/ui/stored.ts';

const KEY = 'grim-games:room-blocks:v1';

interface Kept {
	code: string;
	people: string[];
}

function parseKept(raw: unknown): Kept[] {
	if (!Array.isArray(raw)) return [];
	return raw.flatMap((item: Partial<Record<keyof Kept, unknown>> | null) => {
		const code = typeof item?.code === 'string' ? normaliseRoomCode(item.code) : null;
		const people = Array.isArray(item?.people)
			? item.people.filter((id): id is string => typeof id === 'string')
			: [];
		return code && people.length ? [{ code, people }] : [];
	});
}

/** The room last blocked in first, as many as the rooms this device remembers. */
function keep(code: string, people: readonly string[]): void {
	const others = readParsed(KEY, parseKept).filter((kept) => kept.code !== code);
	const next = people.length ? [{ code, people: [...people] }, ...others] : others;
	writeStored(KEY, next.length ? next.slice(0, MAX_RECENT_ROOMS) : undefined);
}

export class RoomBlocks {
	readonly #code: string;
	/** Blocked on this device alone. */
	#here = $state.raw<readonly string[]>([]);
	/** Blocked by the account. */
	#account = $state.raw<readonly string[]>([]);
	// eslint-disable-next-line svelte/prefer-svelte-reactivity -- made anew each time, never changed
	readonly #all = $derived<ReadonlySet<string>>(new Set([...this.#here, ...this.#account]));
	/** Who was in the room, and who the account blocks, when the server was last asked. */
	#asked = '';
	#speakers = '';
	/** Bumped by every question, so only the last one's answer counts. */
	#turn = 0;

	constructor(code: string) {
		this.#code = code;
		this.#here = readParsed(KEY, parseKept).find((kept) => kept.code === code)?.people ?? [];
	}

	get people(): ReadonlySet<string> {
		return this.#all;
	}

	/** The room's people are `speakers` now: asks who among them the account blocks, if it blocks anyone. */
	ask(speakers?: readonly string[]): void {
		if (speakers) this.#speakers = [...speakers].sort().join();
		const list = (friends.data?.blocked ?? []).map(({ id }) => id).join();
		if (account.status !== 'signed-in' || !list) {
			this.#asked = '';
			this.#turn++;
			this.#account = [];
			return;
		}
		const about = `${list};${this.#speakers}`;
		if (about === this.#asked) return;
		this.#asked = about;
		this.#send({ code: this.#code }).catch((e: unknown) => {
			this.#asked = '';
			reportError(e, { area: 'friends', notify: false });
		});
	}

	async #send(request: RoomBlocksRequest): Promise<void> {
		const turn = ++this.#turn;
		const { blocked } = await call<RoomBlocksResponse>(FRIEND_ROOM_BLOCKS_API, 'POST', request);
		if (turn === this.#turn) this.#account = blocked;
	}

	/** Blocks (`on`) or unblocks `speaker`: here at once, and for the account when signed in. */
	async set(speaker: string, on: boolean): Promise<void> {
		const without = this.#here.filter((id) => id !== speaker);
		this.#keep(on ? [...without, speaker] : without);
		if (account.status !== 'signed-in') return;
		await this.#send({ code: this.#code, speaker, block: on });
		// The account's own now, so unblocking on the Friends page uncovers them here too.
		if (on && this.#account.includes(speaker)) this.#keep(without);
		void friends.load();
	}

	#keep(people: readonly string[]): void {
		this.#here = people;
		keep(this.#code, people);
	}
}

// eslint-disable-next-line svelte/prefer-svelte-reactivity -- only finds a room's blocks, never shown
const made = new Map<string, RoomBlocks>();

/** Room `code`'s blocks, the same ones for every screen that asks. */
export function roomBlocks(code: string): RoomBlocks {
	let blocks = made.get(code);
	if (!blocks) made.set(code, (blocks = new RoomBlocks(code)));
	return blocks;
}

// Someone blocked or unblocked elsewhere, or another account signed in: asked again.
$effect.root(() => {
	$effect(() => {
		void friends.data?.blocked;
		void account.status;
		untrack(() => {
			for (const blocks of made.values()) blocks.ask();
		});
	});
});
