import type { PictureState } from '#lib/core/protocol/pictures/picture-check.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { toast } from '#lib/ui/primitives/toaster.ts';
import { checkPicture } from './picture-check-api.ts';

/**
 * What becomes of a picture: others may see it, only its owner may until an admin looks, or it
 * goes, because its owner took it out or an admin already said no.
 */
export type Settled = 'fine' | 'asked' | 'gone';

/**
 * The window for a picture that didn't pass the check (Trevor, 2026-12-25: "Allow pictures that
 * don't pass for the user to either choose to remove or to escalate to admin"). One at a time.
 */
class HeldPicture {
	open = $state(false);
	picture = $state.raw<Blob>();
	#settle: ((settled: Settled) => void) | undefined;
	#last: Promise<unknown> = Promise.resolve();
	/** What was answered about each picture here, so none is asked about twice. */
	readonly #settled = new WeakMap<Blob, Promise<Settled>>();

	/** Asks its owner what to do with `picture`, unless the server's `state` settles it. */
	settle(picture: Blob, state: PictureState): Promise<Settled> {
		if (state === 'fine' || state === 'asked') return Promise.resolve(state);
		if (state === 'removed') {
			toast(t('pictures.removed'), t('pictures.removedLine'));
			return Promise.resolve('gone');
		}
		const before = this.#settled.get(picture);
		if (before) return before;
		const settled = this.#last.then(
			() =>
				new Promise<Settled>((resolve) => {
					this.picture = picture;
					this.#settle = resolve;
					this.open = true;
				})
		);
		this.#last = settled;
		this.#settled.set(picture, settled);
		return settled;
	}

	answer(settled: Settled): void {
		this.open = false;
		this.#settle?.(settled);
		this.#settle = undefined;
	}
}

export const heldPicture = new HeldPicture();

/**
 * Checks a picture someone chose to show others. With no connection it is fine for now: the
 * server checks it again before anyone else sees it.
 */
export async function settlePicture(picture: Blob): Promise<Settled> {
	const state = await checkPicture(picture).catch(() => 'fine' as const);
	return heldPicture.settle(picture, state);
}
