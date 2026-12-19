/**
 * Which character art this device shows (Trevor, 2026-12-17: art packs "so that players can use
 * different art for characters"): the app's own icons, one of the packs added on this device, or
 * the pack the Storyteller's device offers the room this phone is in. Each device chooses for
 * itself; the Storyteller's pack is only offered, never put on a phone (Trevor picked "Offer it
 * as a choice", 2026-12-17).
 */
import { artFor, readArtPack, type ArtPack } from '#lib/core/art/art-pack.ts';
import { sha256Hex } from '#lib/core/codes/hash.ts';
import { roomArtPath, type RoomArt } from '#lib/core/sync/room-art.ts';
import { readStored, writeStored } from '#lib/ui/stored.ts';
import { fetchWithTimeout, SLOW_FETCH_TIMEOUT_MS } from '#lib/ui/fetch.ts';
import { deletePack, readPacks, writePack } from './art-store.ts';

/** `none`, `pack:<id>` or `storyteller`. */
export type ArtChoice = 'none' | 'storyteller' | `pack:${string}`;

const CHOICE_KEY = 'grim-games:character-art:v1';

function parseChoice(raw: unknown): ArtChoice {
	if (raw === 'storyteller') return raw;
	if (typeof raw === 'string' && raw.startsWith('pack:') && raw.length > 5) return raw as ArtChoice;
	return 'none';
}

/** The pack a room offers, as a phone in it was told: where to load it and what it's called. */
export interface OfferedArt extends RoomArt {
	code: string;
}

class CharacterArt {
	/** Every pack added on this device, by name; empty until first read. */
	packs = $state.raw<ArtPack[]>([]);
	#loading: Promise<void> | undefined;
	#choice = $state<ArtChoice>(parseChoice(readStored(CHOICE_KEY)));
	/** The pack the room this phone is in offers, while it offers one. */
	offered = $state.raw<OfferedArt>();
	/** The offered pack once loaded, by its hash. */
	#roomPack = $state.raw<{ hash: string; pack: ArtPack }>();
	#fetching: string | undefined;

	get choice(): ArtChoice {
		return this.#choice;
	}

	/** Reads the packs on this device, once; later calls wait for the same read. */
	load(): Promise<void> {
		this.#loading ??= readPacks()
			.then((packs) => {
				this.packs = packs;
			})
			.catch(() => {
				// IndexedDB blocked (some private windows): no packs, the app's own icons show.
				this.#loading = undefined;
			});
		return this.#loading;
	}

	choose(choice: ArtChoice): void {
		this.#choice = choice;
		writeStored(CHOICE_KEY, choice === 'none' ? undefined : choice);
	}

	/** Adds or replaces a pack; with `use`, this device shows it from now on. */
	async add(pack: ArtPack, use = false): Promise<void> {
		await this.load();
		await writePack(pack);
		this.packs = [...this.packs.filter((p) => p.id !== pack.id), pack].sort((a, b) =>
			a.name.localeCompare(b.name)
		);
		if (use) this.choose(`pack:${pack.id}`);
	}

	async remove(id: string): Promise<void> {
		await deletePack(id);
		this.packs = this.packs.filter((p) => p.id !== id);
		if (this.#choice === `pack:${id}`) this.choose('none');
	}

	pack(id: string): ArtPack | undefined {
		return this.packs.find((p) => p.id === id);
	}

	/** The pack shown now, if any; starts reading what it needs the first time it is asked. */
	get active(): ArtPack | undefined {
		const choice = this.#choice;
		if (choice === 'none') return undefined;
		if (choice === 'storyteller') return this.#offeredPack();
		void this.load();
		return this.pack(choice.slice(5));
	}

	/** The room's pack, loaded once per hash from the room; undefined until then. */
	#offeredPack(): ArtPack | undefined {
		const offered = this.offered;
		if (!offered) return undefined;
		if (this.#roomPack?.hash === offered.hash) return this.#roomPack.pack;
		if (this.#fetching !== offered.hash) {
			this.#fetching = offered.hash;
			void loadRoomPack(offered.code, offered.hash).then((pack) => {
				if (pack) this.#roomPack = { hash: offered.hash, pack };
				else if (this.#fetching === offered.hash) this.#fetching = undefined;
			});
		}
		return undefined;
	}

	/** The offered pack, loaded, to save it in this device's Library. */
	get offeredPack(): ArtPack | undefined {
		return this.offered && this.#roomPack?.hash === this.offered.hash
			? this.#roomPack.pack
			: undefined;
	}

	/** The room this phone is in now offers `art` (or nothing). */
	offer(code: string, art: RoomArt | undefined): void {
		const next = art ? { code, ...art } : undefined;
		if (JSON.stringify(next) !== JSON.stringify(this.offered)) this.offered = next;
	}

	/** This phone left the room `code`: its pack is no longer offered. */
	withdraw(code: string): void {
		if (this.offered?.code === code) this.offered = undefined;
	}

	/**
	 * The picture the chosen art has for a character in this alignment, or undefined for the
	 * app's own icon (no art chosen, or the pack leaves the character out).
	 */
	picture(characterId: string, alignment: string | undefined): string | undefined {
		const pack = this.active;
		return pack && artFor(pack, characterId, alignment);
	}
}

/**
 * The text of the pack room `code` offers, only when its checksum is `hash`: unchanged since the
 * Storyteller offered it. Undefined when it can't be loaded or doesn't match.
 */
export async function loadRoomPackText(code: string, hash: string): Promise<string | undefined> {
	try {
		const response = await fetchWithTimeout(roomArtPath(code, hash), {
			timeoutMs: SLOW_FETCH_TIMEOUT_MS
		});
		if (!response.ok) return undefined;
		const bytes = new Uint8Array(await response.arrayBuffer());
		if ((await sha256Hex(bytes)) !== hash) return undefined;
		return new TextDecoder().decode(bytes);
	} catch {
		return undefined;
	}
}

/** The pack room `code` offers, checked against its checksum and read as a pack. */
export async function loadRoomPack(code: string, hash: string): Promise<ArtPack | undefined> {
	const text = await loadRoomPackText(code, hash);
	if (text === undefined) return undefined;
	try {
		const read = readArtPack(JSON.parse(text), text.length);
		return read.ok ? read.pack : undefined;
	} catch {
		return undefined;
	}
}

export const characterArt = new CharacterArt();
