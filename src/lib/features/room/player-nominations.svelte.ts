/**
 * Players nominating from their own phones, on the Storyteller's side: while a game's board is
 * open with votes on players' phones on, whom each player may nominate goes to the room with the
 * table (phone-vote.ts `nominationOffer`), so a nomination opens its vote for everyone at once.
 */
import type { PublicGameState } from '#lib/core/sync/public-projection.ts';
import type { ClientMessage } from '#lib/core/sync/room.ts';
import { ownStats } from '#lib/core/model/player-stats.ts';
import { nominationOffer } from '#lib/core/sync/phone-vote.ts';
import { shownFlags } from '#lib/core/profile/flags.ts';
import { playerSettings } from '#lib/features/player/player-settings.svelte.ts';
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
	// The Storyteller's own flags go beside the table, not in it: everyone is sent the table.
	const flags = shownFlags(playerSettings.current.flags);
	const stats = ownStats(game);
	return {
		gameId,
		state,
		...(nominating ? { nominating } : {}),
		...(flags ? { flags } : {}),
		// Each player's own numbers go beside it too, for their own device (room-stats.ts).
		...(stats ? { stats } : {})
	};
}
