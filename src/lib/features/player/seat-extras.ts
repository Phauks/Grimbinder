import type { ShownFlags } from '#lib/core/profile/flags.ts';
import type { PublicSeat } from '#lib/core/sync/public-projection.ts';
import { gameCallOf } from '#lib/features/voice/game-call.svelte.ts';
import { seatPicture, seatProfile, type GrimSource } from './player-grim-town.ts';

/**
 * What a seat's player brings to it on a player's grim: their own picture, the flags they show,
 * and the signal bars of a slow connection in the call. Called while the screen starts, for its
 * call.
 */
export function seatExtras(source: () => GrimSource) {
	const gameCall = gameCallOf();
	return ({ seatId }: PublicSeat): { picture?: string; flags?: ShownFlags; slow: boolean } => ({
		picture: seatPicture(source(), seatId),
		flags: seatProfile(source(), seatId).flags,
		slow: !!gameCall?.slowSeats.includes(seatId)
	});
}
