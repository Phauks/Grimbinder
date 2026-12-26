/**
 * Backgrounds in the Library (Trevor, 2026-12-18): ones downloaded from the Workshop or added as
 * a file, each someone's own layers (M201), offered wherever a board background is chosen: the
 * app has none of its own (Trevor, 2026-12-25). They follow the signed-in account
 * (library/media-parts.ts).
 */
import type { BackgroundFile, BackgroundScene } from '#lib/core/backgrounds/background-file.ts';
import { backgroundFiles } from './background-store.ts';
import type { BackgroundChoice } from './backgrounds.ts';

class LibraryBackgrounds {
	/** Every one on this device, by name; empty until first read. */
	list = $state.raw<BackgroundFile[]>([]);
	#loading: Promise<void> | undefined;

	/** Reads the backgrounds on this device, once; later calls wait for the same read. */
	load(): Promise<void> {
		this.#loading ??= backgroundFiles
			.readAll()
			.then((files) => {
				this.list = files;
			})
			.catch(() => {
				// IndexedDB blocked (some private windows): none are offered.
				this.#loading = undefined;
			});
		return this.#loading;
	}

	get(id: string): BackgroundFile | undefined {
		return this.list.find((b) => b.id === id);
	}

	/** Adds a background, or replaces the one with its id. */
	async add(file: BackgroundFile): Promise<void> {
		await this.load();
		await backgroundFiles.write(file);
		this.list = [...this.list.filter((b) => b.id !== file.id), file].sort((a, b) =>
			a.name.localeCompare(b.name)
		);
	}

	/** Takes one away; a board showing it keeps its own copy. */
	async remove(id: string): Promise<void> {
		await backgroundFiles.remove(id);
		this.list = this.list.filter((b) => b.id !== id);
	}
}

export const libraryBackgrounds = new LibraryBackgrounds();

/** Whether `scene` is the one `choice` shows, layer for layer. */
export const sameScene = (scene: BackgroundScene, choice: BackgroundChoice): boolean =>
	choice.kind === 'layers' && JSON.stringify(scene.layers) === JSON.stringify(choice.layers);
