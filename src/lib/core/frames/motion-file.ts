/**
 * The Workshop laurel motion file (Trevor, 2026-12-24): the settings of one motion (motion.ts),
 * as plain JSON anyone can write by hand:
 *
 *     { "kind": "laurel-motion", "format": 1, "id": "slow-turn", "name": "Slow turn",
 *       "motion": { "move": "turn", "seconds": 60, "reverse": true, "glow": 0.4 } }
 */
import { isKindOfFile, readFileHead, type FileHead, type HeadProblem } from './file-head.ts';
import { readMotion, type Motion } from './motion.ts';

export const MOTION_KIND = 'laurel-motion';
/** Bumped when the format changes incompatibly; a file in another format doesn't load. */
export const MOTION_FORMAT = 1;

/** A laurel motion as the Library keeps it. */
export interface MotionFile extends FileHead {
	motion: Motion;
}

export type MotionProblem = 'not-motion' | HeadProblem | 'bad-motion';
export type MotionRead =
	{ ok: true; motion: MotionFile } | { ok: false; problem: MotionProblem; where?: string };

export const isMotionFile = (json: unknown): boolean => isKindOfFile(json, MOTION_KIND);

/** Reads a laurel motion file; anything but its own fields is left out. */
export function readMotionFile(json: unknown): MotionRead {
	if (!isKindOfFile(json, MOTION_KIND)) return { ok: false, problem: 'not-motion' };
	const read = readFileHead(json, MOTION_FORMAT);
	if (!read.ok) return read;
	const motion = readMotion(json.motion);
	if (!motion) return { ok: false, problem: 'bad-motion' };
	return { ok: true, motion: { ...read.head, motion } };
}

/** The file Download saves and Publish sends: the motion as Add takes it back. */
export const motionFile = (motion: MotionFile): Record<string, unknown> => ({
	kind: MOTION_KIND,
	format: MOTION_FORMAT,
	...motion
});

export const motionText = (motion: MotionFile): string =>
	`${JSON.stringify(motionFile(motion), null, '\t')}\n`;
