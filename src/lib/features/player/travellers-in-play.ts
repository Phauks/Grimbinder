import type { CharacterId } from '#lib/core/data/index.ts';
import type { Game, Seat } from '#lib/core/model/index.ts';
import type { PublicSeat } from '#lib/core/sync/public-projection.ts';
import { gameModeOf } from '#lib/features/modes/game-mode.ts';
import { townSeesLate } from '#lib/core/model/late-players.ts';

/** A Traveller the town knows is in play, and who plays it. */
export interface TravellerInPlay {
	characterId: CharacterId;
	seatNumber: number;
	playerName?: string;
}

/**
 * Whether the town knows this game's Travellers: not when its mode deals them secretly from
 * the bag (Stowed Away; Trevor, 2026-10-19: "this may need to change").
 */
function travellersArePublic(game: Pick<Game, 'gameId' | 'rules'>): boolean {
	return (gameModeOf(game)?.setup.travellers?.inBag ?? 0) === 0;
}

/**
 * Whose characters the town sees on the public table: late players', where the game shows them
 * (Clocktower's Travellers), unless the mode hides them.
 * The same test for players' phones (the room) and the Storyteller's copy of their script.
 */
export function publicTravellerTest(
	game: Pick<Game, 'gameId' | 'rules' | 'script'>,
	characters: ReadonlyMap<CharacterId, { type: string }>
): (seat: Pick<Seat, 'characterId' | 'late'>) => boolean {
	const shown = travellersArePublic(game);
	return (seat) => shown && townSeesLate(game, seat, characters.get(seat.characterId ?? '')?.type);
}

/** The Travellers on the public table, as the players' script shows them. */
export function travellersInPlay(seats: readonly PublicSeat[]): TravellerInPlay[] {
	return seats.flatMap((s) =>
		s.traveller
			? [
					{
						characterId: s.traveller,
						seatNumber: s.seatNumber,
						...(s.playerName ? { playerName: s.playerName } : {})
					}
				]
			: []
	);
}
