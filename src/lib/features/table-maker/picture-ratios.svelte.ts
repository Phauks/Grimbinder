/** The shapes of a table's pictures, which the pieces they are on take. */
import { SvelteMap } from 'svelte/reactivity';
import type { FilePiece } from '#lib/core/open-table/loaded.ts';
import { keptHash } from '#lib/core/open-table/kept-pictures.ts';
import { keptPictures } from '#lib/features/open-table/kept-pictures.svelte.ts';
import { pictureSize } from '#lib/ui/picked-picture.ts';

export class PictureRatios {
	readonly #known = new SvelteMap<string, number>();
	// eslint-disable-next-line svelte/prefer-svelte-reactivity -- nothing shown reads it
	readonly #asked = new Set<string>();

	/** A picture's width over its height, once it has loaded. */
	of = (file: string): number | undefined => this.#known.get(file);

	/** One just picked, whose size is known. */
	know(file: string, ratio: number): void {
		this.#asked.add(file);
		this.#known.set(file, ratio);
	}

	measure(pieces: readonly FilePiece[]): void {
		for (const { pile } of pieces) {
			const file = pile[0].front.picture?.file;
			if (!file || this.#asked.has(file)) continue;
			this.#asked.add(file);
			void this.#load(file);
		}
	}

	async #load(file: string): Promise<void> {
		if (keptHash(file)) {
			const picture = await keptPictures.read(file);
			const size = picture && (await pictureSize(picture).catch(() => undefined));
			if (size) this.#known.set(file, size.width / size.height);
			return;
		}
		const image = new Image();
		image.onload = () => {
			if (image.naturalHeight) this.#known.set(file, image.naturalWidth / image.naturalHeight);
		};
		image.src = file;
	}
}
