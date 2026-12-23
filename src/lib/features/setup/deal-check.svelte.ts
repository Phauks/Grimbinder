import type { Game, GameId, SeatId } from '#lib/core/model/index.ts';
import { dealtTiles } from '#lib/core/rules/setup/bag-plan.ts';

/**
 * The Storyteller's look at the deal before anyone sees their character (Trevor, 2026-12-22:
 * on the board, not the draw). Deal to everyone starts it and opens the board, where two
 * players tapped can be swapped or everything dealt again, until Show characters or Done.
 * Nothing is shown to anyone while it runs. Only the seats just dealt take part: a player who
 * drew their own tile has seen it, so it stays with them. Kept on this device only, for one game at a time;
 * after a reload the board is as after any draw, and Show characters is on Players.
 */
class DealCheck {
	#gameId = $state<GameId>();
	#seats = $state.raw<readonly SeatId[]>([]);
	/** The seats tapped so far, at most two. */
	picked = $state.raw<readonly SeatId[]>([]);

	/** Show characters was tapped and some players have no phone: it says who first. */
	asking = $state(false);

	start(gameId: GameId, seats: readonly SeatId[]): void {
		this.#gameId = gameId;
		this.#seats = seats;
		this.picked = [];
		this.asking = false;
	}

	stop(): void {
		this.#gameId = undefined;
		this.picked = [];
		this.asking = false;
	}

	/** Whether this game's deal is being checked: until it starts, or an undo takes the deal back. */
	on(game: Game): boolean {
		return (
			this.#gameId === game.gameId && game.pastDays.length === 0 && this.seats(game).length > 0
		);
	}

	/** The seats just dealt that still hold their tile. */
	seats(game: Game): SeatId[] {
		return dealtTiles(game).flatMap((d) => (this.#seats.includes(d.seatId) ? [d.seatId] : []));
	}

	/**
	 * A seat tapped: picked, or put back when it was. A third takes the second's place. A seat
	 * not dealt just now (a Traveller's, or one who drew) has nothing to swap.
	 */
	pick(game: Game, seatId: SeatId): void {
		if (this.picked.includes(seatId)) this.picked = this.picked.filter((id) => id !== seatId);
		else if (this.seats(game).includes(seatId)) this.picked = [...this.picked.slice(0, 1), seatId];
	}
}

export const dealCheck = new DealCheck();
