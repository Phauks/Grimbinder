/** How a nomination clock's pictures are drawn on the board (nomination-vote/VoteOnBoard). */
import { dataPictureSize } from '#lib/core/art/picture-size.ts';
import type { ClockFile, ClockHandPicture } from '#lib/core/nomination-clock/clock-file.ts';

/** What a board needs of a clock; one being made may still miss a picture. */
export type ClockLook = Pick<ClockFile, 'colors' | 'ticks'> &
	Partial<Pick<ClockFile, 'face' | 'hand'>>;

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
