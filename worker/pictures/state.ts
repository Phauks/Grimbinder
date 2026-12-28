import type { PictureState } from '../../src/lib/core/protocol/pictures/picture-check.ts';
import type { DataBinding } from '../shared-data.ts';

/** Whether others may see a picture; a data Worker from before the check has none held. */
export async function pictureState(
	{ DATA }: { DATA?: DataBinding },
	bytes: ArrayBuffer,
	hash?: string
): Promise<PictureState> {
	try {
		return (await DATA?.checkPicture(bytes, hash)) ?? 'fine';
	} catch (error) {
		console.error('Picture check: not reached', String(error));
		return 'fine';
	}
}

/**
 * For a page anyone can open, which shows a picture only once it has passed (GDPR thread,
 * 2026-12-28): null while the check can't be asked. A local preview has none to ask.
 */
export async function passedState(
	{ DATA }: { DATA?: DataBinding },
	bytes: ArrayBuffer,
	hash: string
): Promise<PictureState | null> {
	if (!DATA) return 'fine';
	try {
		return await DATA.checkPictureFirst(bytes, hash);
	} catch (error) {
		console.error('Picture check: not reached', String(error));
		return null;
	}
}
