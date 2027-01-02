/** A design as a die of it is painted, for the table's dice and for its preview. */
import type { DiceDesign, DicePictures } from '#lib/core/dice-sets/dice-set-file.ts';
import type { DieSides } from '#lib/core/open-table/live-parts.ts';
import type { DieStyle } from '#lib/features/open-table/dice-3d/die-paint.ts';

/** The pictures of a design that have loaded, by their `data:` address. */
export type LoadedPictures = ReadonlyMap<string, CanvasImageSource>;

export const picturesOf = (sides: DicePictures | undefined): string[] => [
	...new Set(
		Object.values(sides ?? {}).flatMap((list) => list.flatMap((side) => side?.picture ?? []))
	)
];

/** Short names for long addresses, to tell one painted die from another. */
const names = new Map<string, number>();
function nameOf(picture: string): number {
	const name = names.get(picture) ?? names.size;
	names.set(picture, name);
	return name;
}

/** A die with this many sides, whose own colour is `own`; a picture still on its way is its number. */
export function dieStyle(
	{ look, colour, numbers, sides }: DiceDesign,
	count: DieSides,
	own: string,
	loaded: LoadedPictures
): DieStyle {
	const list = sides?.[count];
	const faces = list?.map((side) => {
		const picture = side && loaded.get(side.picture);
		return picture ? { picture, ...(side.whole && { whole: true }) } : undefined;
	});
	const drawn = list?.map((side) =>
		side && loaded.has(side.picture) ? [nameOf(side.picture), side.whole] : 0
	);
	return {
		look,
		colour: colour ?? own,
		...(numbers && { ink: numbers }),
		...(faces && { faces }),
		key: JSON.stringify([look, colour ?? own, numbers, drawn])
	};
}
