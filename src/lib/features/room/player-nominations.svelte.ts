/**
 * Players nominating from their own phones, on the Storyteller's side: while a game's board is
 * open with votes on players' phones on, whom each player may nominate goes to the room with the
 * table (phone-vote.ts `nominationOffer`), so a nomination opens its vote for everyone at once.
 */
import type { PublicGameState } from '#lib/core/sync/public-projection.ts';
import type { ClientMessage } from '#lib/core/sync/room.ts';
import { ownStats } from '#lib/core/model/player-stats.ts';
import { nominationOffer, type NominationStage } from '#lib/core/sync/phone-vote.ts';
import type { Game } from '#lib/core/model/index.ts';
import { todaysNominations } from '#lib/core/rules/day/nominations.ts';
import type { PlayersPhase } from '#lib/core/rules/game-phase.ts';
import { keepNominations, keptNominations, type TownDay } from '#lib/features/day/timer-store.ts';
import { gameSettings } from '#lib/features/game-settings/game-settings.svelte.ts';
import { shownFlags } from '#lib/core/profile/flags.ts';
import { playerSettings } from '#lib/features/player/player-settings.svelte.ts';
import type { OpenGame } from '#lib/features/game/session.svelte.ts';

/** What the Storyteller's device publishes of its game. */
export type Published = Omit<Extract<ClientMessage, { type: 'publish' }>, 'type'>;

class PlayerNominations {
	/** The game whose open board takes players' nominations. */
	gameId = $state.raw<string>();
	/** The day whose nominations the Storyteller opened, a reload included. */
	#opened = $state.raw(keptNominations());

	/** That day, of this device's game. */
	get opened(): TownDay | undefined {
		return this.#opened;
	}

	open(gameId: string, number: number): void {
		this.#opened = keepNominations({ gameId, number });
	}

	/**
	 * Whether today's nominations are open (Trevor, 2026-12-24: "Do not allow nominations until
	 * storyteller has opened nominations (may be tied to a timer, day timer, etc.)"): once the
	 * Storyteller opens them or records one, or calls the town in a game set to open them with it,
	 * which the day timer does as it ends.
	 */
	stage(game: Game, phase: PlayersPhase | undefined): NominationStage {
		if (phase?.kind !== 'day' && phase?.kind !== 'town') return 'not-day';
		const { gameId } = game;
		const opened =
			// Nobody waits hours for the Storyteller to open them.
			!!gameSettings.of(gameId).slow ||
			(this.#opened?.gameId === gameId && this.#opened.number === phase.number) ||
			(phase.kind === 'town' && gameSettings.of(gameId).nominationsWithTown) ||
			todaysNominations(game).length > 0;
		return opened ? 'open' : 'closed';
	}
}

export const playerNominations = new PlayerNominations();

/** The table as it is published, with whom players may nominate now. */
export function publishedTable({ game, characters }: OpenGame, state: PublicGameState): Published {
	const { gameId } = game;
	const stage = playerNominations.stage(game, state.now);
	// A slow game's room takes them with the board closed (plan M198).
	const nominating =
		state.slow || playerNominations.gameId === gameId
			? nominationOffer(game, state.seats, stage, characters, !!state.slow)
			: undefined;
	// The Storyteller's own flags go beside the table, not in it: everyone is sent the table.
	const flags = shownFlags(playerSettings.current.flags);
	const stats = ownStats(game);
	const { nameColour, showMark } = playerSettings.current;
	return {
		gameId,
		state,
		...(nominating ? { nominating } : {}),
		...(flags ? { flags } : {}),
		...(nameColour ? { nameColour } : {}),
		...(showMark ? { showMark } : {}),
		// Each player's own numbers go beside it too, for their own device (room-stats.ts).
		...(stats ? { stats } : {})
	};
}
