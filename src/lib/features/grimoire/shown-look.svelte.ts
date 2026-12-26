import type { Layer } from '#lib/core/backgrounds/layers.ts';
import type { PublicLook } from '#lib/core/sync/public-projection.ts';
import { boardLooks } from '#lib/features/board/board-looks.svelte.ts';
import { drawnLook } from '#lib/features/board/shared-look.ts';
import { roomHost } from '#lib/features/room/host.svelte.ts';
import type { Grimoire } from './grimoire.svelte.ts';

/**
 * The look a board shows: its own, which it shares with the room, or, watching, the look
 * its Storyteller shared (Trevor, 2026-10-26).
 */
export class ShownLook {
	#own = $state<PublicLook>();
	#picture = $state.raw<Blob>();
	#layers = $state.raw<readonly Layer[]>();
	readonly #board: () => { grimoire: Grimoire; watching: boolean };

	constructor(board: () => { grimoire: Grimoire; watching: boolean }) {
		this.#board = board;
	}

	get look(): PublicLook | undefined {
		const { grimoire, watching } = this.#board();
		return watching ? grimoire.look : this.#own;
	}

	/**
	 * The look with its own background's picture or layers, as the players' screen takes them; a
	 * watched board's come through its room.
	 */
	get shown(): { look?: PublicLook; picture?: Blob; layers?: readonly Layer[] } {
		return this.#board().watching
			? { look: this.look }
			: { look: this.look, picture: this.#picture, layers: this.#layers };
	}

	/** How strongly the script's logo shows, or undefined when it doesn't. */
	get logoOpacity(): number | undefined {
		const { grimoire, watching } = this.#board();
		if (watching) return drawnLook(grimoire.look).logo;
		return boardLooks.current.logo ? boardLooks.current.logoOpacity : undefined;
	}

	/** The board's look now, with what the room holds of its background: a picture, or its `layers`' file. */
	share = (shown: PublicLook, file?: Blob, layers?: readonly Layer[]): void => {
		this.#own = shown;
		this.#picture = layers ? undefined : file;
		this.#layers = layers;
		roomHost().table.showLook(this.#board().grimoire.open.game.gameId, shown, file);
	};
}
