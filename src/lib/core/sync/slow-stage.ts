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
	/** The game it belongs to. */
	gameId: string;
	/** Town, once people are called back to it, is still the same day. */
	kind: 'night' | 'day';
	number: number;
	/** Epoch ms, the room's clock. */
	startedAt: number;
	endsAt: number;
	/** The last quarter of a day: no more nominations (slow-votes.ts). */
	late?: true;
	/** The day's last hours: players who haven't voted are told (slow-news.ts). */
	soon?: true;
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
	const { gameId } = room;
	const over = !!room.ended && room.ended.gameId === gameId;
	const stage = room.stage?.gameId === gameId ? room.stage : undefined;
	if (!slow || !gameId || over || phase?.kind === 'setup' || (!phase && !stage))
		return room.stage ? withStage(room, undefined) : room;
	// Away from its board, the Storyteller's device doesn't say where the game is up to.
	if (!phase)
		return withStage(
			{ ...room, public: { ...room.public!, now: { kind: stage!.kind, number: stage!.number } } },
			stage
		);
	const kind = phase.kind === 'night' ? 'night' : 'day';
	if (stage?.kind === kind && stage.number === phase.number) return withStage(room, stage);
	const days = kind === 'night' ? slow.nights : slow.days;
	return withStage(room, {
		gameId,
		kind,
		number: phase.number,
		startedAt: now,
		endsAt: now + days * DAY_MS
	});
}

/** When a day's last quarter starts. */
export const lateAt = ({ startedAt, endsAt }: Pick<SlowStage, 'startedAt' | 'endsAt'>) =>
	endsAt - (endsAt - startedAt) / 4;

/** When a day's last hours start. */
const soonAt = ({ endsAt }: SlowStage) => endsAt - 3 * 60 * 60 * 1000;

/** The stage as it is at `now`. */
function stageAt(was: SlowStage, now: number): SlowStage {
	const { gameId, kind, number, startedAt, endsAt } = was;
	const stage = { gameId, kind, number, startedAt, endsAt };
	return {
		...stage,
		...(kind === 'day' && now >= lateAt(stage) ? { late: true } : {}),
		...(kind === 'day' && now >= soonAt(stage) ? { soon: true } : {}),
		...(now >= endsAt ? { over: true } : {})
	};
}

/** The Storyteller has it end at `endsAt`: later, sooner, or now. `passStageMoment` says what that means. */
export function moveStageEnd(room: RoomState, endsAt: unknown, now: number): RoomState {
	const { stage } = room;
	if (!stage || typeof endsAt !== 'number' || !Number.isFinite(endsAt)) return room;
	const end = Math.min(Math.max(endsAt, now), stage.startedAt + MAX_STAGE_MS);
	const { gameId, kind, number, startedAt } = stage;
	return withStage(room, { gameId, kind, number, startedAt, endsAt: end });
}

/** When the room next has something of its own to do, if ever. */
export function nextStageMoment({ stage }: Pick<RoomState, 'stage'>): number | undefined {
	if (!stage || stage.over) return undefined;
	if (stage.kind === 'night') return stage.endsAt;
	return Math.min(
		stage.endsAt,
		stage.late ? Infinity : lateAt(stage),
		stage.soon ? Infinity : soonAt(stage)
	);
}

/** What the time alone changed: a day's last quarter or last hours began, or its time is up. */
export function passStageMoment(room: RoomState, now: number): RoomState {
	const { stage } = room;
	const at = nextStageMoment(room);
	return stage && at !== undefined && now >= at ? withStage(room, stageAt(stage, now)) : room;
}
