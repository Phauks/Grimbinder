/**
 * Asking a player to rate the game that ended (Trevor, 2026-12-23, option A): the stars over
 * the board (RateCard) and the Game over sheet they open, shared because the sheet belongs to
 * the room's row (JoinPanel) and the stars to the game screen round it (PlayerView).
 */
import { readStored, writeStored } from '#lib/ui/stored.ts';

/** The game whose stars this device closed or answered, so a reload doesn't ask again. */
const KEY = 'grim-games:rate-asked';

let open = $state(false);
let first = $state<number>();
let asked = $state(readStored<string>(KEY));

export const rateGame = {
	/** The Game over sheet is open. */
	get open(): boolean {
		return open;
	},
	set open(next: boolean) {
		open = next;
		if (!next) first = undefined;
	},
	/** The star tapped over the board, which the sheet opens with. */
	get first(): number | undefined {
		return first;
	},
	/** Opens the sheet with `stars` filled in. */
	start(stars: number): void {
		first = stars;
		open = true;
	},
	/** Whether the stars were closed, or the rating sent, for this game. */
	wasAsked(gameId: string): boolean {
		return asked === gameId;
	},
	/** Don't ask about this game again; the status box still opens the sheet. */
	doneAsking(gameId: string): void {
		asked = gameId;
		writeStored(KEY, gameId);
	}
};
