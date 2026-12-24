/** The reducer for the numbers a game keeps for each player (`playerStats`). */
import { updateSeat, type Reducers } from '#lib/core/engine/reduce/shared.ts';

export const PLAYER_STATS_REDUCERS: Reducers<'StatSet'> = {
	StatSet(game, event) {
		return updateSeat(game, event.seatId, (seat) => ({
			...seat,
			stats: { ...seat.stats, [event.stat]: event.value }
		}));
	}
};
