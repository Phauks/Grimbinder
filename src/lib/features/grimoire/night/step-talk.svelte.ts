/**
 * The Storyteller's private talk with who a night step wakes, in an online game's call
 * (Trevor, 2026-12-22, "A: Checklist first": "Each step gets Message and Private talk"). The room
 * keeps who is in it (`voice-call`, core/sync/room-voice.ts `setCall`); StepTalk starts and
 * ends it, and leaving the step ends it too.
 */
import type { SeatId } from '#lib/core/model/index.ts';
import { gameCallOf } from '#lib/features/voice/game-call.svelte.ts';
import type { NightWalk } from './night-walk.svelte.ts';

/** Who sits in `seatIds` in the call, by speaker id: a seat nobody's phone holds has none. */
export function speakersIn(
	seats: Readonly<Record<string, string>>,
	seatIds: readonly SeatId[]
): string[] {
	return Object.keys(seats).filter((id) => seatIds.includes(seats[id]));
}

/**
 * Who a step's Private talk brings in: the one player it wakes, or all of them where they learn
 * each other (`together`, Minion info). Several players waking alike must not learn of each
 * other (two copies of a character), so that step has no talk: none.
 */
export function talkSeats(holders: readonly SeatId[], together: boolean): readonly SeatId[] {
	return holders.length === 1 || together ? holders : [];
}

/**
 * Keeps an online game's call with the night. The room is told when it is night, as the game's
 * file says who may talk then (its communication part: in Clocktower, only those the Storyteller
 * talks with), and the Storyteller's talk ends once its step is left: the next step, the
 * checklist or the end of the night, wherever the pane is. A phone's pane closed to place a
 * token leaves the talk on. Call from the board's setup.
 */
export function callFollowsNight(walk: NightWalk, isNight: () => boolean): void {
	const gameCall = gameCallOf();
	if (!gameCall) return;
	$effect(() => {
		const call = gameCall.call;
		const phase = isNight() ? 'night' : 'day';
		if (call?.view && call.view.phase !== phase) call.setPhase(phase);
	});
	/** The step the talk is on, from when the room says it is on. */
	let on: string | undefined;
	$effect(() => {
		const call = gameCall.call;
		const step = walk.walk && !walk.listed ? walk.guidedStep?.id : undefined;
		if (!call?.view?.call?.length) {
			on = undefined;
			return;
		}
		on ??= step;
		if (step === undefined || step !== on) call.control({ type: 'voice-call', members: [] });
	});
}
