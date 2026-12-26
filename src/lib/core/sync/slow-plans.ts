/**
 * What a player of a slow game plans ahead (plan M198; Trevor, 2026-12-25: "ppl can program
 * actions, ie) dropping votes at a certain amount of time before vote"). A plan is one thing to
 * do (vote, take a vote back, nominate, answer the Storyteller tonight), when, and if they like
 * one condition. The room runs it, so it happens with the player's app closed.
 *
 * It does nothing its player couldn't do by hand at that moment, and goes by nothing they can't
 * see: with secret votes, no plan may ask how a vote stands. Each runs once. Those due at the
 * same moment run in seat order. Nobody else is told of a plan, the Storyteller included; a
 * night answer reaches them when they ask.
 */
import type { SeatId } from '#lib/core/model/index.ts';
import type { ClientMessage } from './room-protocol.ts';
import type { RoomState } from './room.ts';
import { lateAt, type SlowStage } from './slow-stage.ts';
import { slowNominees, slowVoteMessage } from './slow-votes.ts';

const MINUTE_MS = 60_000;
const MAX_ID = 100;
/** The most one player may have waiting. */
const MAX_PLANS = 20;
/** The most players a night answer names. */
const MAX_CHOSEN = 10;

/** How long before the day ends, or for a nomination before nominations close, in minutes. */
export const PLAN_MINUTES = [0, 15, 60, 180, 720] as const;
export type PlanMinutes = (typeof PLAN_MINUTES)[number];

export type PlanIf =
	/** The nominated player has more votes than anyone else. */
	| { kind: 'most' }
	/** That player's hand is up for it. */
	| { kind: 'voted'; seatId: SeatId }
	/** Nobody has nominated them today. */
	| { kind: 'not-nominated' };

export type PlanDoes =
	/** `when` `short`: as soon as the vote is one short of what it needs. */
	| { does: 'vote'; voteId: string; when: PlanMinutes | 'short'; onlyIf?: PlanIf }
	| { does: 'take-back'; voteId: string; when: PlanMinutes; onlyIf?: PlanIf }
	| { does: 'nominate'; nominee: SeatId; when: PlanMinutes; onlyIf?: PlanIf }
	/** Whom to choose when the Storyteller asks tonight. */
	| { does: 'answer'; seats: SeatId[] };

export type SlowPlan = PlanDoes & {
	id: string;
	gameId: string;
	memberId: string;
	seatId: SeatId;
	/** The day or night it was made in. */
	made: Pick<SlowStage, 'kind' | 'number'>;
	/** Its moment came: it happened, or it couldn't or its condition didn't hold. */
	done?: 'yes' | 'no';
};

/** A plan as its own player sees it. */
export type SlowPlanView = PlanDoes & Pick<SlowPlan, 'id' | 'done'>;

export type PlanMessage =
	{ type: 'plan'; id: string; plan: PlanDoes } | { type: 'drop-plan'; id: string };

/** Those that still stand: this game, its player in their seat, and its day or night not past. */
const standing = (room: RoomState): SlowPlan[] => {
	const { stage } = room;
	if (!room.public?.slow || !stage) return [];
	return (room.slowPlans ?? []).filter(
		({ gameId, memberId, seatId, made, does }) =>
			gameId === room.gameId &&
			room.members.some((m) => m.memberId === memberId && m.seatId === seatId) &&
			((made.kind === stage.kind && made.number === stage.number) ||
				// Made by day, an answer is for the night that follows.
				(does === 'answer' && made.kind === 'day' && stage.kind === 'night'))
	);
};

function withPlans(room: RoomState, plans: SlowPlan[]): RoomState {
	const { slowPlans: _was, ...rest } = room;
	void _was;
	return plans.length ? { ...rest, slowPlans: plans } : rest;
}

const finished = (room: RoomState, id: string, done: 'yes' | 'no'): RoomState =>
	withPlans(
		room,
		(room.slowPlans ?? []).map((p) => (p.id === id ? { ...p, done } : p))
	);

const voteOn = (room: RoomState, voteId: string) =>
	room.slowVotes?.votes.find((v) => v.voteId === voteId);

/** When `plan` is due on `stage`'s clock; undefined for one that waits for something to happen. */
function dueAt(plan: PlanDoes, stage: SlowStage): number | undefined {
	if (plan.does === 'answer' || plan.when === 'short') return undefined;
	const end = plan.does === 'nominate' ? lateAt(stage) : stage.endsAt;
	return end - plan.when * MINUTE_MS;
}

/** Which of `PLAN_MINUTES` are still to come. */
export const minutesLeft = (
	does: 'vote' | 'nominate',
	stage: Pick<SlowStage, 'startedAt' | 'endsAt'>,
	now: number
): PlanMinutes[] => {
	const end = does === 'nominate' ? lateAt(stage) : stage.endsAt;
	return PLAN_MINUTES.filter((minutes) => end - minutes * MINUTE_MS > now);
};

function holds(room: RoomState, plan: Exclude<SlowPlan, { does: 'answer' }>): boolean {
	const { onlyIf } = plan;
	if (!onlyIf) return true;
	const votes = room.slowVotes?.votes ?? [];
	if (plan.does === 'nominate')
		return onlyIf.kind === 'not-nominated' && !votes.some((v) => v.nominee === plan.nominee);
	const vote = voteOn(room, plan.voteId);
	if (!vote || room.nominating?.secret) return false;
	if (onlyIf.kind === 'voted') return vote.hands.includes(onlyIf.seatId);
	return (
		onlyIf.kind === 'most' &&
		votes.every((v) => v === vote || v.hands.length < vote.hands.length) &&
		vote.hands.length > 0
	);
}

/** Does what the plan says, as if its player had just done it by hand. */
function run(room: RoomState, plan: SlowPlan): RoomState {
	if (plan.does === 'answer') return room;
	const message: ClientMessage =
		plan.does === 'nominate'
			? { type: 'nominate', voteId: plan.id, nominee: plan.nominee }
			: { type: 'raise-hand', voteId: plan.voteId, up: plan.does === 'vote' };
	const next = holds(room, plan) ? (slowVoteMessage(room, plan.memberId, message) ?? room) : room;
	return finished(next, plan.id, next === room ? 'no' : 'yes');
}

/** The plans still to run, in seat order; one player's in the order they made them. */
function waiting(room: RoomState): SlowPlan[] {
	const place = new Map(room.public?.seats.map((s, i) => [s.seatId, i]));
	return standing(room)
		.filter((p) => !p.done)
		.sort((a, b) => (place.get(a.seatId) ?? 0) - (place.get(b.seatId) ?? 0));
}

/** Runs what waited for a vote to be one short, each hand counting towards the next. */
export function runShortPlans(room: RoomState): RoomState {
	const { nominating: offer, stage } = room;
	if (!offer || offer.secret || offer.needed === undefined || stage?.over) return room;
	let now = room;
	for (;;) {
		const next = waiting(now).find(
			(p) =>
				p.does === 'vote' &&
				p.when === 'short' &&
				voteOn(now, p.voteId)?.hands.length === offer.needed! - 1 &&
				!voteOn(now, p.voteId)!.hands.includes(p.seatId) &&
				holds(now, p)
		);
		if (!next) return now;
		now = run(now, next);
	}
}

/** Runs every plan due by `now`, the earliest first. */
export function runDuePlans(room: RoomState, now: number): RoomState {
	const { stage } = room;
	if (stage?.kind !== 'day') return room;
	let next = room;
	const due = waiting(room)
		.flatMap((plan) => {
			const at = dueAt(plan, stage);
			return at !== undefined && at <= now ? [{ plan, at }] : [];
		})
		.sort((a, b) => a.at - b.at);
	for (const { plan } of due) next = runShortPlans(run(next, plan));
	return next;
}

/** When the next plan is due, if any is. */
export function nextPlanMoment(room: RoomState): number | undefined {
	const { stage } = room;
	if (stage?.kind !== 'day' || !room.slowPlans) return undefined;
	const at = waiting(room).flatMap((p) => dueAt(p, stage) ?? []);
	return at.length ? Math.min(...at) : undefined;
}

/** Drops the plans of a day or night gone by, of a vote taken back, and of a player who left. */
export function keepPlans(room: RoomState): RoomState {
	if (!room.slowPlans) return room;
	const kept = standing(room).filter((p) => !('voteId' in p) || voteOn(room, p.voteId));
	return kept.length === room.slowPlans.length ? room : withPlans(room, kept);
}

/** The Storyteller asked for `count` players: a waiting answer that fits, and the room without it. */
export function plannedAnswer(
	room: RoomState,
	memberId: string,
	count: number
): { room: RoomState; seats: SeatId[] } | undefined {
	if (room.stage?.kind !== 'night') return undefined;
	const plan = standing(room).find(
		(p) => p.memberId === memberId && p.does === 'answer' && !p.done && p.seats.length === count
	);
	if (plan?.does !== 'answer') return undefined;
	const seated = new Set(room.public!.seats.map((s) => s.seatId));
	if (!plan.seats.every((s) => seated.has(s))) return undefined;
	return { room: finished(room, plan.id, 'yes'), seats: plan.seats };
}

const isMinutes = (raw: unknown): raw is PlanMinutes =>
	(PLAN_MINUTES as readonly unknown[]).includes(raw);

/** What a player's device asks for, if the player could do it by hand; undefined if not. */
function parsePlan(room: RoomState, seatId: SeatId, raw: unknown): PlanDoes | undefined {
	if (typeof raw !== 'object' || raw === null) return undefined;
	const { does, voteId, when, onlyIf, nominee, seats } = raw as Record<string, unknown>;
	const known = new Set<unknown>(room.public!.seats.map((s) => s.seatId));
	const isSeat = (id: unknown): id is SeatId => known.has(id);
	if (does === 'answer') {
		if (!Array.isArray(seats) || !seats.length || seats.length > MAX_CHOSEN) return undefined;
		return seats.every(isSeat) && new Set(seats).size === seats.length
			? { does, seats }
			: undefined;
	}
	const day = room.stage;
	if (day?.kind !== 'day' || day.over) return undefined;
	const { kind, seatId: of } = (onlyIf ?? {}) as Record<string, unknown>;
	if (does === 'nominate') {
		if (!isSeat(nominee) || !isMinutes(when)) return undefined;
		if (!slowNominees(room, seatId)?.includes(nominee)) return undefined;
		return { does, nominee, when, ...(kind === 'not-nominated' ? { onlyIf: { kind } } : {}) };
	}
	if ((does !== 'vote' && does !== 'take-back') || typeof voteId !== 'string') return undefined;
	if (!voteOn(room, voteId)) return undefined;
	const open = !room.nominating?.secret;
	const condition: PlanIf | undefined =
		kind === 'most' ? { kind } : kind === 'voted' && isSeat(of) ? { kind, seatId: of } : undefined;
	// A condition that can't be kept must never turn into none.
	if (onlyIf !== undefined && (!condition || !open)) return undefined;
	const rest = condition ? { onlyIf: condition } : {};
	if (isMinutes(when)) return { does, voteId, when, ...rest };
	return does === 'vote' && when === 'short' && open && room.nominating?.needed !== undefined
		? { does, voteId, when, ...rest }
		: undefined;
}

function add(room: RoomState, by: string, id: unknown, raw: unknown): RoomState {
	const seatId = room.members.find((m) => m.memberId === by)?.seatId;
	const { stage, gameId } = room;
	if (!seatId || !stage || !gameId || typeof id !== 'string' || !id || id.length > MAX_ID)
		return room;
	const plans = standing(room);
	if (plans.some((p) => p.id === id) || plans.filter((p) => p.memberId === by).length >= MAX_PLANS)
		return room;
	const does = parsePlan(room, seatId, raw);
	if (!does) return room;
	const { kind, number } = stage;
	const plan: SlowPlan = { ...does, id, gameId, memberId: by, seatId, made: { kind, number } };
	// One answer a night: a new one takes the last one's place.
	const others = plans.filter(
		(p) => does.does !== 'answer' || p.does !== 'answer' || p.memberId !== by
	);
	return withPlans(room, [...others, plan]);
}

/** A player adds a plan or drops one of their own. */
export function planMessage(room: RoomState, by: string, message: PlanMessage): RoomState {
	if (message.type === 'plan') return add(room, by, message.id, message.plan);
	const plans = room.slowPlans ?? [];
	const kept = plans.filter((p) => p.id !== message.id || p.memberId !== by);
	return kept.length === plans.length ? room : withPlans(room, kept);
}

/** The plans of the player in `seatId`, for that player's own device. */
export const plansOf = (room: RoomState, seatId: SeatId): SlowPlanView[] =>
	standing(room)
		.filter((p) => p.seatId === seatId)
		.map(({ gameId: _g, memberId: _m, seatId: _s, made: _d, ...shown }) => {
			void [_g, _m, _s, _d];
			return shown;
		});
