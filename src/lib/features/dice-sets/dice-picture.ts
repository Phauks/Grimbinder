/**
 * A small picture of a design's dice, for the Library, the Workshop and the maker. One stage draws
 * them all, one after the other, as a browser only allows a few at once (a page of the Workshop can
 * have dozens of sets).
 */
import type { DiceDesign } from '#lib/core/dice-sets/dice-set-file.ts';
import { PIECE_COLOURS } from '#lib/core/open-table/piece-colours.ts';
import type { DieSides } from '#lib/core/open-table/live-parts.ts';
import type { StageDie } from '#lib/features/open-table/dice-3d/dice-stage.ts';
import { dieStyle, picturesOf } from './die-style.ts';

/** What is in it, three by two: how many sides, and which is up. */
const SHOWN: readonly (readonly [DieSides, number])[] = [
	[6, 0],
	[6, 2],
	[6, 4],
	[20, 19],
	[12, 11],
	[8, 7]
];
const CELL = 100;
const SIZE = { width: 3 * CELL, height: 2 * CELL };
/** How long the stage waits for another before it is let go. */
const IDLE_MS = 5000;

type Tools = typeof import('#lib/features/open-table/dice-3d/dice-tools.ts');
let stage: InstanceType<Tools['DiceStage']> | undefined;
let idle: ReturnType<typeof setTimeout> | undefined;

function letGo() {
	stage?.dispose();
	stage = undefined;
}

async function draw(design: DiceDesign): Promise<string> {
	const { DiceStage, dicePhotos, loadedPicture, throwAside } =
		await import('#lib/features/open-table/dice-3d/dice-tools.ts');
	const photos = await dicePhotos();
	const loaded = new Map<string, CanvasImageSource>();
	await Promise.all(
		picturesOf(design.sides).map(async (picture) => {
			// One that can't be read shows its number.
			const image = await loadedPicture(picture).catch(() => undefined);
			if (image) loaded.set(picture, image);
		})
	);
	clearTimeout(idle);
	stage ??= new DiceStage(document.createElement('canvas'), photos, () => {}, throwAside);
	stage.look({ ...SIZE, left: 0, top: 0, scale: 1, table: SIZE });
	stage.show(
		SHOWN.map(([sides, up], i): StageDie => ({
			id: String(i),
			sides,
			up,
			rolls: 0,
			x: ((i % 3) + 0.5) * CELL,
			y: (Math.floor(i / 3) + 0.5) * CELL,
			width: CELL * 0.66,
			turn: 0,
			style: dieStyle(design, sides, PIECE_COLOURS[i].colour, loaded)
		})),
		false
	);
	const picture = stage.picture();
	idle = setTimeout(letGo, IDLE_MS);
	return picture;
}

let last: Promise<unknown> = Promise.resolve();

/** Rejects where a device can't draw in three dimensions. */
export function dicePicture(design: DiceDesign): Promise<string> {
	const next = last.then(() => draw(design));
	last = next.catch(letGo);
	return next;
}
