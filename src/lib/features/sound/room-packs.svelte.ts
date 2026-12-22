/**
 * The sound packs of the room this phone or Public Town is in (core/sync/room-sound-packs.ts),
 * loaded from it for as long as it is there, so the Storyteller's sounds play as they made them.
 * Nothing is kept on the device: Add to Library does that (room-needs.svelte.ts).
 */
import { sha256Hex } from '#lib/core/codes/hash.ts';
import {
	parsePackSoundId,
	readSoundPack,
	soundPackText,
	type SoundPack
} from '#lib/core/sound/sound-pack.ts';
import { roomSoundPackPath, type RoomSoundPack } from '#lib/core/sync/room-sound-packs.ts';
import { loadRoomFile } from '#lib/features/room/room-file.ts';
import { soundPacks } from './sound-packs.svelte.ts';

class RoomPacks {
	/** The room's packs this device doesn't have already, which its player may be asked about. */
	missing = $state.raw<readonly RoomSoundPack[]>([]);
	/** The packs loaded or loading, by hash; undefined once one can't be loaded. */
	readonly #loads = new Map<string, Promise<SoundPack | undefined>>();
	/** The packs loading now, by their own id. */
	readonly #arriving = new Map<string, Promise<unknown>>();
	/** Counts what the room named, so an older list still loading changes nothing. */
	#turn = 0;

	/** Follows the packs room `code` keeps, loading those `wanted`. */
	async take(
		code: string,
		packs: readonly RoomSoundPack[],
		wanted: readonly RoomSoundPack[]
	): Promise<void> {
		const turn = ++this.#turn;
		const ready = this.#load(code, packs, wanted, turn);
		for (const { id } of wanted) this.#arriving.set(id, ready);
		await ready;
		if (turn === this.#turn) this.#arriving.clear();
	}

	async #load(
		code: string,
		packs: readonly RoomSoundPack[],
		wanted: readonly RoomSoundPack[],
		turn: number
	): Promise<void> {
		await soundPacks.load();
		const held = await Promise.all(packs.map(isHeld));
		if (turn !== this.#turn) return;
		this.missing = packs.filter((_, i) => !held[i]);
		const hashes = new Set(packs.map((pack) => pack.hash));
		for (const hash of this.#loads.keys()) if (!hashes.has(hash)) this.#loads.delete(hash);
		const loaded: (SoundPack | undefined)[] = [];
		await Promise.all(
			wanted
				.filter((pack) => this.missing.includes(pack))
				.map(async (pack, i) => {
					loaded[i] = await this.#fetch(code, pack);
					// Each plays as soon as it is here.
					if (turn === this.#turn) soundPacks.room = loaded.filter((p) => p !== undefined);
				})
		);
		if (turn === this.#turn) soundPacks.room = loaded.filter((p) => p !== undefined);
	}

	#fetch(code: string, { hash, id }: RoomSoundPack): Promise<SoundPack | undefined> {
		let load = this.#loads.get(hash);
		if (!load) {
			load = loadRoomFile(roomSoundPackPath(code, hash), hash).then((text) => {
				const pack = text === undefined ? undefined : readText(text);
				// Tried again the next time the room names its packs.
				if (!pack || pack.id !== id) this.#loads.delete(hash);
				return pack?.id === id ? pack : undefined;
			});
			this.#loads.set(hash, load);
		}
		return load;
	}

	/** Ends when the pack of a sound on its way is here, or after `most` ms; undefined for none. */
	arrival(soundId: string, most: number): Promise<unknown> | undefined {
		const arriving = this.#arriving.get(parsePackSoundId(soundId)?.pack ?? '');
		return (
			arriving && Promise.race([arriving, new Promise((resolve) => setTimeout(resolve, most))])
		);
	}

	/** This device left the room: its packs go. */
	clear(): void {
		this.#turn++;
		this.#loads.clear();
		this.#arriving.clear();
		this.missing = [];
		soundPacks.room = [];
	}
}

function readText(text: string): SoundPack | undefined {
	try {
		const read = readSoundPack(JSON.parse(text), text.length);
		return read.ok ? read.pack : undefined;
	} catch {
		return undefined;
	}
}

/** Whether this device has the same pack already, sound for sound. */
async function isHeld({ id, hash }: RoomSoundPack): Promise<boolean> {
	const own = soundPacks.packs.find((pack) => pack.id === id);
	if (!own) return false;
	return (await sha256Hex(new TextEncoder().encode(soundPackText(own)))) === hash;
}

export const roomPacks = new RoomPacks();
