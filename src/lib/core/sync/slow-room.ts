/**
 * A slow game in its room (plan M198): its days and nights (slow-stage.ts), the votes that stay
 * open (slow-votes.ts) and what players planned ahead (slow-plans.ts), each of which can set off
 * the next. The room server goes through here, so none of them runs without the others.
 */
import type { SeatId } from '#lib/core/model/index.ts';
import type { ClientMessage } from './room-protocol.ts';
import type { RoomState } from './room.ts';
import { STORYTELLER } from './room-voice.ts';
import {
	keepPlans,
	nextPlanMoment,
	planMessage,
	plansOf,
	runDuePlans,
	runShortPlans,
	type SlowPlan
} from './slow-plans.ts';
import { nextChatMoment, noteSlowOver, passChatMoment, type SlowOver } from './slow-chat.ts';
import {
	followStage,
	moveStageEnd,
	nextStageMoment,
	passStageMoment,
	type SlowStage
} from './slow-stage.ts';
import {
	keepSlowVotes,
	slowVoteMessage,
	slowVotesView,
	type SlowVotes,
	type SlowVotesView
} from './slow-votes.ts';

/** What the room keeps of a slow game. */
export interface SlowRoomState {
	stage?: SlowStage;
	slowVotes?: SlowVotes;
	/** Each player's own: on no other device, the Storyteller's included. */
	slowPlans?: SlowPlan[];
	/** The slow game is over: its chat goes a week later (slow-chat.ts). */
	over?: SlowOver;
}

/** The table changed, or the game ended. */
export const followSlowGame = (room: RoomState, now: number): RoomState =>
	runShortPlans(keepPlans(keepSlowVotes(followStage(noteSlowOver(room, now), now))));

/** When the room next has something of its own to do, if ever. */
export function nextSlowMoment(room: RoomState): number | undefined {
	const moments = [nextStageMoment(room), nextPlanMoment(room), nextChatMoment(room)].filter(
		(at) => at !== undefined
	);
	return moments.length ? Math.min(...moments) : undefined;
}

/**
 * What the time alone changed: plans fell due, a day's last quarter began, its time is up, or some
 * of the Storyteller chat is too old to keep.
 */
export const passSlowMoment = (room: RoomState, now: number): RoomState =>
	// The plans first: "as the day ends" is the last moment it is still open.
	passChatMoment(passStageMoment(runDuePlans(room, now), now), now);

/** The Storyteller has the day or night end at `endsAt`; plans that are due then run before it does. */
export const moveSlowEnd = (room: RoomState, endsAt: unknown, now: number): RoomState =>
	passSlowMoment(moveStageEnd(room, endsAt, now), now);

/**
 * The next room for a message about its votes or plans, or undefined when it is about something
 * else or the game isn't a slow one.
 */
export function slowMessage(
	room: RoomState,
	by: string,
	message: ClientMessage
): RoomState | undefined {
	const plans = message.type === 'plan' || message.type === 'drop-plan';
	const next = !plans
		? slowVoteMessage(room, by, message)
		: by === STORYTELLER || !room.public?.slow
			? room
			: planMessage(room, by, message);
	return next && next !== room ? runShortPlans(keepPlans(next)) : next;
}

/** The votes as the device in `seatId`, or one watching, sees them, with its own player's plans. */
export function slowPlayView(room: RoomState, seatId?: SeatId): SlowVotesView | undefined {
	const view = slowVotesView(room, seatId);
	const plans = view && seatId ? plansOf(room, seatId) : [];
	return plans.length ? { ...view!, plans } : view;
}
