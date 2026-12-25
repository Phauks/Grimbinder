import type { PublicLook } from '#lib/core/sync/public-projection.ts';
import { backgroundRefused } from '#lib/features/board/background-refused.ts';
import { hostRoom } from './host-storage.ts';
import { PictureRefused, uploadRoomImage, uploadRoomLayers } from './room-images.ts';

/** Backgrounds the room holds, for the look to name by their checksums. */
const isUploaded = ({ background }: PublicLook) =>
	background === 'image' || background === 'layers';

/**
 * The open board's look and shape, as every grim drawn from it shares them (the players'
 * grim, Public Town, Grim view): its background, vignette and logo, its own picture or layers
 * once uploaded to the room, its nomination clock, and its width ÷ height.
 */
export class BoardLook {
	#look = $state<{ gameId: string; look: PublicLook }>();
	/** The board's picture or layers' file while its look has one, and its name in the room. */
	#picture = $state.raw<Blob>();
	#uploaded = $state.raw<{ picture: Blob; code: string; hash: string }>();
	/** The board's nomination clock, once the room `code` has it (host-offers.svelte.ts). */
	clock = $state.raw<{ code: string; hash: string }>();
	#aspect = $state.raw<{ gameId: string; aspect: number }>();

	show(gameId: string, look: PublicLook, picture: Blob | undefined, code: string | undefined) {
		const shown = { gameId, look: $state.snapshot(look) as PublicLook };
		if (JSON.stringify(shown) !== JSON.stringify(this.#look)) this.#look = shown;
		this.#picture = isUploaded(look) ? picture : undefined;
		this.upload(code);
	}

	/** Uploads the board's picture or layers to the open room `code`, once, so the table's grims show it. */
	upload(code: string | undefined): void {
		const picture = this.#picture;
		const stored = hostRoom.read();
		if (!picture || !code || stored?.code !== code) return;
		if (this.#uploaded?.picture === picture && this.#uploaded.code === code) return;
		const gameId = this.#look?.gameId;
		const layered = picture.type === 'application/json';
		(layered ? uploadRoomLayers : uploadRoomImage)(code, stored.key, picture)
			.then((hash) => {
				if (this.#picture === picture) this.#uploaded = { picture, code, hash };
			})
			// Not shared until the next try (a new look, or the room again): no background.
			.catch((error: unknown) => {
				if (error instanceof PictureRefused && gameId)
					return backgroundRefused(gameId, error.picture ?? picture, error.state);
			});
	}

	/** The board's look, while it is this game's, with the names of its picture and clock in room `code`. */
	lookOf(gameId: string, code: string | undefined): { look?: PublicLook } {
		if (this.#look?.gameId !== gameId) return {};
		const { look } = this.#look;
		const uploaded = this.#uploaded;
		const named =
			isUploaded(look) && uploaded?.picture === this.#picture && uploaded?.code === code;
		const clock = this.clock?.code === code ? this.clock?.hash : undefined;
		return {
			look: {
				...look,
				...(named ? { [look.background === 'layers' ? 'layers' : 'image']: uploaded!.hash } : {}),
				...(clock ? { clock } : {})
			}
		};
	}

	showAspect(gameId: string, aspect: number | undefined): void {
		if (aspect === undefined) return;
		if (this.#aspect?.gameId !== gameId || this.#aspect.aspect !== aspect)
			this.#aspect = { gameId, aspect };
	}

	aspectOf(gameId: string): { aspect?: number } {
		return this.#aspect?.gameId === gameId ? { aspect: this.#aspect.aspect } : {};
	}
}
