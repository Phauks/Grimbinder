/** A picture from the maker's device, no larger than a table needs, kept for the table. */
import { MAX_KEPT_BYTES } from '#lib/core/open-table/kept-pictures.ts';
import { MAX_NAME_WORDS, type PieceFace } from '#lib/core/open-table/pieces.ts';
import { shrinkImage } from '#lib/features/board/backgrounds.ts';
import { keptPictures } from '#lib/features/open-table/kept-pictures.svelte.ts';
import { pictureSize } from '#lib/ui/picked-picture.ts';
import { makerTable } from './draft.svelte.ts';

/** Of one card, as sharp as it is printed; and of a sheet, for each of its 70. */
const SIDE = { card: 1400, sheet: 4096 } as const;

async function shrunk(file: Blob, side: number): Promise<Blob> {
	const picture = await shrinkImage(file, side, 0.85, 'image/webp');
	// A browser that can't write WebP gives a PNG: fine for a cut-out, too large for a photo.
	const fits = picture.type === 'image/webp' || file.type === 'image/png';
	return fits && picture.size <= MAX_KEPT_BYTES ? picture : shrinkImage(file, side, 0.85);
}

/** Keeps one and gives what the table calls it. Throws when it isn't a picture, or storage is full. */
export async function keepPicture(file: Blob, as: keyof typeof SIDE = 'card'): Promise<string> {
	const picture = await shrunk(file, SIDE[as]);
	if (picture.size > MAX_KEPT_BYTES) throw new Error('Picture is too large');
	const { width, height } = await pictureSize(picture);
	const name = await keptPictures.add(picture);
	makerTable.know(name, width / height);
	return name;
}

/** What a picture's file is called, as a card's name: `assay-office.png` is "Assay office". */
export const wordsFrom = ({ name }: File): string =>
	name
		.replace(/\.[^.]*$/, '')
		.replaceAll(/[-_\s]+/g, ' ')
		.trim()
		.replace(/^./u, (letter) => letter.toUpperCase())
		.slice(0, MAX_NAME_WORDS);

/** A card's front for each of these, in the order they were picked; `failed` couldn't be read. */
export async function frontsFrom(
	files: readonly File[]
): Promise<{ fronts: PieceFace[]; failed: number }> {
	const fronts: PieceFace[] = [];
	// One at a time: unpacked, each can take a hundred megabytes.
	for (const file of files) {
		const picture = await keepPicture(file).catch(() => undefined);
		if (picture) fronts.push({ words: wordsFrom(file), picture: { file: picture } });
	}
	return { fronts, failed: files.length - fronts.length };
}
