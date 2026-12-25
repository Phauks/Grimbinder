import {
	frameById,
	frameId,
	FRAME_FORMS,
	motionId,
	restyleFrame,
	type Frame,
	type FrameId,
	type MotionFile
} from '#lib/core/frames/index.ts';

/** The player's own laurel moving this way; the app's first ring when they wear none. */
export function motionFrame(motion: MotionFile, worn: FrameId | undefined): Frame | undefined {
	const [ring] = FRAME_FORMS;
	const frame = frameById(worn);
	const base = frame?.form ? frame : frameById(frameId(ring.id, ring.colour));
	return base && restyleFrame(base, { motion: motionId(motion.motion) });
}
