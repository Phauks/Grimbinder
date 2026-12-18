import { sidePane } from './side-pane.svelte.ts';

/**
 * See as Town (Trevor, 2026-12-18, option A): the Storyteller sees the town as the room's
 * Public Town displays draw it, in the board's place, until they turn it off again from the
 * board's toolbar or a display's row in Players. Never kept: a new board opens on the board.
 */
class TownPreview {
	on = $state(false);

	/** Shows the town in the board's place, or the board again; on a phone, the board's tab. */
	toggle(): void {
		this.on = !this.on;
		if (this.on) sidePane.hide();
	}
}

export const townPreview = new TownPreview();
