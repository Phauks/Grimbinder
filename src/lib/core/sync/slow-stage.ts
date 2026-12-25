/**
 * How long a slow game's day or night goes on (plan M198). The room keeps the time, so a day ends
 * with every device closed: its clock starts as the Storyteller's device says a new day or night
 * has begun, and once it is up the room says so (`over`). What comes next is the Storyteller's, as
 * in any game, and so is more time.
 */
import type { PublicDayTimer } from '#lib/core/rules/day/day-timer.ts';
import type { RoomState } from './room.ts';

const DAY_MS = 24 * 60 * 60 * 1000;
/** The longest a day or night may go on, however often the Storyteller gives it more time. */
const MAX_STAGE_MS = 7 * DAY_MS;

export interface SlowStage {
	/** Town, once people are called back to it, is still the same day. */
	kind: 'night' | 'day';
	number: number;
	/** Epoch ms, the room's clock. */
	startedAt: number;
	endsAt: number;
	/** Its time is up, and the room has said so. */
	over?: true;
}

/** What every device shows of it, in place of the Storyteller's day timer. */
export function stageTimer({ startedAt, endsAt }: SlowStage): PublicDayTimer {
	return {
		durationMs: endsAt - startedAt,
		elapsedMs: 0,
		startedAt,
		mode: 'down',
		look: 'sun',
		showTime: true,
		slow: true
	};
}

function withStage(room: RoomState, stage: SlowStage | undefined): RoomState {
	const { stage: _was, ...rest } = room;
	void _was;
	if (!stage) return rest;
	return { ...rest, stage, public: { ...room.public!, timer: stageTimer(stage) } };
}

/** The table changed: a new day or night of a slow game starts its clock, and the same one goes on. */
export function followStage(room: RoomState, now: number): RoomState {
	const { slow, now: phase } = room.public ?? {};
	const over = !!room.ended && room.ended.gameId === room.gameId;
	if (!slow || !phase || phase.kind === 'setup' || over)
		return room.stage ? withStage(room, undefined) : room;
	const kind = phase.kind === 'night' ? 'night' : 'day';
	const { stage } = room;
	if (stage?.kind === kind && stage.number === phase.number) return withStage(room, stage);
	const days = kind === 'night' ? slow.nights : slow.days;
	return withStage(room, {
		kind,
		number: phase.number,
		startedAt: now,
		endsAt: now + days * DAY_MS
	});
}

/** The Storyteller has it end at `endsAt`: later, sooner, or now. */
export function moveStageEnd(room: RoomState, endsAt: unknown, now: number): RoomState {
	const { stage } = room;
	if (!stage || typeof endsAt !== 'number' || !Number.isFinite(endsAt)) return room;
	const { over: _over, ...rest } = stage;
	void _over;
	const end = Math.min(Math.max(endsAt, now), stage.startedAt + MAX_STAGE_MS);
	return withStage(room, { ...rest, endsAt: end, ...(end <= now ? { over: true } : {}) });
}

/** When the room next has something of its own to do, if ever. */
export function nextStageMoment({ stage }: Pick<RoomState, 'stage'>): number | undefined {
	return stage && !stage.over ? stage.endsAt : undefined;
}

/** Ends the day or night whose time is up. */
export function endStageOnTime(room: RoomState, now: number): RoomState {
	const { stage } = room;
	if (!stage || stage.over || now < stage.endsAt) return room;
	return withStage(room, { ...stage, over: true });
}
