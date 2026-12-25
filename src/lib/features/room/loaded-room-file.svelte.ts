import { loadRoomFile } from './room-file.ts';

/**
 * A file of the room every device shows (its nomination clock, its layered background), loaded
 * once by its checksum. A new one takes the last one's place once it is here.
 */
export class LoadedRoomFile<T> {
	#loaded = $state.raw<{ hash: string; file: T }>();
	#fetching: string | undefined;

	/** `path` is where a room keeps it, `read` the app's own reader, `onload` told of each one. */
	constructor(
		private readonly path: (code: string, hash: string) => string,
		private readonly read: (json: unknown, size: number) => T | undefined,
		private readonly onload?: (file: T) => void
	) {}

	/** The file room `code` names by `hash`: undefined until it is here, or when it can't be read. */
	of(code: string | undefined, hash: string | undefined): T | undefined {
		if (!code || !hash) return undefined;
		if (this.#loaded?.hash === hash) return this.#loaded.file;
		if (this.#fetching !== hash) {
			this.#fetching = hash;
			void this.#load(code, hash).then((file) => {
				if (file !== undefined) {
					this.#loaded = { hash, file };
					this.onload?.(file);
				} else if (this.#fetching === hash) this.#fetching = undefined;
			});
		}
		return undefined;
	}

	async #load(code: string, hash: string): Promise<T | undefined> {
		const text = await loadRoomFile(this.path(code, hash), hash);
		if (text === undefined) return undefined;
		try {
			return this.read(JSON.parse(text), text.length);
		} catch {
			return undefined;
		}
	}
}
