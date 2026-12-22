/**
 * Players nominating from their own phones, on the Storyteller's side: while a game's board is
 * open with votes on players' phones on, whom each player may nominate goes to the room with the
 * table (phone-vote.ts `nominationOffer`), so a nomination opens its vote for everyone at once.
 */
import type { PublicGameState } from '#lib/core/sync/public-projection.ts';
import type { ClientMessage } from '#lib/core/sync/room.ts';
import { nominationOffer } from '#lib/core/sync/phone-vote.ts';
import type { OpenGame } from '#lib/features/game/session.svelte.ts';

/** What the Storyteller's device publishes of its game. */
export type Published = Omit<Extract<ClientMessage, { type: 'publish' }>, 'type'>;

class PlayerNominations {
	/** The game whose open board takes players' nominations. */
	gameId = $state.raw<string>();
}

export const playerNominations = new PlayerNominations();

/** The table as it is published, with whom players may nominate now. */
export function publishedTable({ game, characters }: OpenGame, state: PublicGameState): Published {
	const { gameId } = game;
	const day = state.now?.kind === 'day' || state.now?.kind === 'town';
	const nominating =
		playerNominations.gameId === gameId
			? nominationOffer(game, state.seats, day, characters)
			: undefined;
	return { gameId, state, ...(nominating ? { nominating } : {}) };
}
