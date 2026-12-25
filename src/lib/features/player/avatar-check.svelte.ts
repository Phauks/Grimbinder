import type { PictureState } from '#lib/core/protocol/pictures/picture-check.ts';
import {
	heldPicture,
	settlePicture,
	type Settled
} from '#lib/features/pictures/held-picture.svelte.ts';
import { avatarPicture } from './avatar-picture.svelte.ts';

/** Whether others may see the player's own picture (core/protocol/pictures/picture-check.ts). */
class AvatarCheck {
	/** The picture an admin is looking at. */
	#asked = $state<string>();

	/** An admin is looking at the picture shown now. */
	get waiting(): boolean {
		return this.#asked !== undefined && this.#asked === avatarPicture.url;
	}

	/** Checks the picture kept now: as one is chosen, and as its row opens. */
	async check(): Promise<void> {
		await this.#follow((picture) => settlePicture(picture));
	}

	/** A room turned the picture down, and said why. */
	async refused(state: PictureState): Promise<void> {
		await this.#follow((picture) => heldPicture.settle(picture, state));
	}

	async #follow(settle: (picture: Blob) => Promise<Settled>): Promise<void> {
		const { url } = avatarPicture;
		const picture = await avatarPicture.blob();
		if (!url || !picture) return;
		const settled = await settle(picture);
		// Another was chosen meanwhile, and has a check of its own.
		if (avatarPicture.url !== url) return;
		this.#asked = settled === 'asked' ? url : undefined;
		if (settled === 'gone') avatarPicture.clear();
	}
}

export const avatarCheck = new AvatarCheck();
