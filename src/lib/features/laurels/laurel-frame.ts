import { frameId, laurelForm, type FrameId, type LaurelFile } from '#lib/core/frames/index.ts';

/** A laurel as a frame: the colour and motion picked for it, else its own gold, still. */
export function laurelFrame(laurel: LaurelFile, picked: FrameId | undefined): FrameId {
	const form = laurelForm(laurel);
	return picked ?? frameId(form.id, form.colour);
}
