/** How a nomination clock's pictures are drawn on the board (nomination-vote/VoteOnBoard). */
import { dataPictureSize } from '#lib/core/art/picture-size.ts';
import {
	SCENE_STAGES,
	type ClockExtras,
	type ClockFile,
	type ClockHandPicture,
	type ClockPlate,
	type ClockScene
} from '#lib/core/nomination-clock/clock-file.ts';

/** What a board needs of a clock; one being made may still miss a picture. */
export type ClockLook = Pick<ClockFile, 'face' | 'hand' | 'colors' | 'ticks' | 'rim'> &
	ClockExtras & { scene?: Partial<ClockScene> };

/**
 * A scene's picture for the votes so far: enough, or how many thirds of the way there. A stage
 * without one shows the stage before it.
 */
export function scenePicture(
	scene: Partial<ClockScene>,
	{ votes: tally, needed }: { votes: number; needed: number | undefined }
): string | undefined {
	// Hands that count against (the Thief's) can take a tally below none.
	const votes = Math.max(tally, 0);
	const last = SCENE_STAGES.length - 1;
	// A vote that is only counted never has enough: it stops a stage short.
	const reached =
		needed === undefined
			? Math.min(votes, last - 1)
			: votes >= needed
				? last
				: Math.floor((votes / needed) * last);
	for (let stage = reached; stage >= 0; stage--) {
		const picture = scene[SCENE_STAGES[stage]];
		if (picture) return picture;
	}
	return undefined;
}

/** How wide what is behind the clock is drawn, beside the clock itself. */
export const BEHIND_SCALE = 2.5;

/** The plate's height, in the name's own text size. */
const PLATE_EM = 1.9;

/** The name plate as a border image: its ends keep their shape round a name of any length. */
export function plateStyle({ picture, base, tip, text }: ClockPlate): string {
	const height = dataPictureSize(picture)?.height ?? 1;
	const drawn = (pixels: number) => `${(pixels * PLATE_EM) / height}em`;
	return [
		`--plate-height: ${PLATE_EM}em`,
		`--plate-text: ${text}`,
		`padding-inline: ${drawn(base)} ${drawn(tip)}`,
		`border-image-source: url(${picture})`,
		`border-image-slice: 0 ${tip} 0 ${base} fill`,
		`border-image-width: 0 ${drawn(tip)} 0 ${drawn(base)}`
	].join('; ');
}

/**
 * The hand as a border image: its start and tip keep their shape, and what is between them
 * stretches as the hand reaches each seat.
 */
export function handStyle({ picture, base, tip, width }: ClockHandPicture): string {
	const height = dataPictureSize(picture)?.height ?? 1;
	const drawn = (pixels: number) => `calc(${(pixels * width) / height} * var(--u))`;
	return [
		`block-size: calc(${width} * var(--u))`,
		`border-image-source: url(${picture})`,
		`border-image-slice: 0 ${tip} 0 ${base} fill`,
		`border-image-width: 0 ${drawn(tip)} 0 ${drawn(base)}`
	].join('; ');
}
