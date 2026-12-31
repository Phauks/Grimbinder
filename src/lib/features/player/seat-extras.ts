import type { ShownFlags } from '#lib/core/profile/flags.ts';
import type { PlanMark } from '#lib/core/profile/plan-mark.ts';
import type { PublicSeat } from '#lib/core/sync/public-projection.ts';
import { gameCallOf } from '#lib/features/voice/game-call.svelte.ts';
import { seatPicture, seatProfile, type GrimSource } from './player-grim-town.ts';

interface SeatExtras {
	picture?: string;
	flags?: ShownFlags;
	mark?: PlanMark;
	slow: boolean;
	pronouns?: string;
}

/**
 * What a seat's player brings to it on a player's grim: their own picture, the flags, mark and
 * pronouns they show, and the signal bars of a slow connection in the call. Called while the screen starts, for its
 * call.
 */
export function seatExtras(source: () => GrimSource) {
	const gameCall = gameCallOf();
	return ({ seatId }: PublicSeat): SeatExtras => {
		const { flags, mark, pronouns } = seatProfile(source(), seatId);
		return {
			picture: seatPicture(source(), seatId),
			flags,
			mark,
			pronouns,
			slow: !!gameCall?.slowSeats.includes(seatId)
		};
	};
}
