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
