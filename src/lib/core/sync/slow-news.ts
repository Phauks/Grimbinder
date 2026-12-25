/**
 * What a slow game tells people whose app is closed (plan M198): players read hours apart, so a
 * new day, a nomination, a question from the Storyteller and the last hours to vote reach each
 * device that turned its notifications on. The Storyteller hears when the time is up, when every
 * answer of the night is in, and when players want someone else to run the game.
 *
 * It is found by comparing the room before and after a change, so whatever made the change (a
 * player, a plan, the clock) is told alike. Each notice is about its own reader or about what the
 * whole table sees, and says nothing of what the grimoire holds.
 */
import type { NightInfo } from './room-night-info.ts';
import { mayStandIn } from './room-stand-in.ts';
import { STORYTELLER } from './room-voice.ts';
import type { RoomState } from './room.ts';
import { votesLeft } from './slow-votes.ts';

export const SLOW_NEWS = [
	/** A new day has begun. */
	'day',
	/** Someone nominated this player. */
	'nominated',
	/** The Storyteller gave this player something: a question, or what they learn. */
	'given',
	/** The day ends soon, and this player has voted on none of its nominations. */
	'last-hours',
	/** Someone wrote to this one privately: who, never what (Trevor, 2026-12-25). */
	'wrote',
	/** The players chose this one to run the game. */
	'run-it',
	'day-over',
	'night-over',
	'answers-in',
	/** Someone offers to run the game while the Storyteller is away. */
	'stand-in'
] as const;
export type SlowNews = (typeof SLOW_NEWS)[number];

/** `to`: a member's id, or `STORYTELLER`. */
export interface SlowNotice {
	to: string;
	news: SlowNews;
	/** Who wrote, by speaker id. */
	from?: string;
}

/** Someone is told of what is written to them at most this often, whoever writes. */
export const WROTE_EVERY_MS = 60 * 60 * 1000;

const questions = (room: RoomState): NightInfo[] =>
	(room.nightInfo ?? []).filter((i) => i.gameId === room.gameId && i.kind === 'ask');
const allIn = (room: RoomState): boolean => {
	const asked = questions(room);
	return asked.length > 0 && asked.every((i) => i.answer);
};

/** The Storyteller chat's new messages. Players' own are the room server's (room-slow-news.ts). */
function written(before: RoomState, after: RoomState): SlowNotice[] {
	const had = new Set(before.messages?.map((m) => m.id));
	return (after.messages ?? [])
		.filter((m) => !had.has(m.id))
		.map(({ memberId, fromStoryteller }) =>
			fromStoryteller
				? { to: memberId, news: 'wrote', from: STORYTELLER }
				: { to: STORYTELLER, news: 'wrote', from: memberId }
		);
}

/** Who is told of what, now that `before` became `after`. */
export function slowNews(before: RoomState, after: RoomState, now: number): SlowNotice[] {
	const { stage } = after;
	const was = before.stage;
	if (!after.public?.slow) return [];
	const notices = written(before, after);
	if (!stage || !was || was.gameId !== stage.gameId) return notices;
	const tell = (to: string | undefined, news: SlowNews) => to && notices.push({ to, news });
	const players = after.members.filter((m) => m.seatId !== undefined);
	const same = was.kind === stage.kind && was.number === stage.number;

	if (!same && stage.kind === 'day') for (const { memberId } of players) tell(memberId, 'day');
	if (same && stage.over && !was.over) tell(STORYTELLER, `${stage.kind}-over`);

	const votes = after.slowVotes?.votes ?? [];
	const known = new Set(same ? before.slowVotes?.votes.map((v) => v.voteId) : []);
	for (const { voteId, nominator, nominee } of votes) {
		if (known.has(voteId) || nominator === nominee) continue;
		tell(players.find((m) => m.seatId === nominee)?.memberId, 'nominated');
	}
	if (same && stage.soon && !was.soon && !stage.over && votes.length)
		for (const { memberId, seatId } of players) {
			const planned = after.slowPlans?.some(
				(p) => p.memberId === memberId && p.does === 'vote' && !p.done
			);
			const voted = votes.some((v) => v.hands.includes(seatId!));
			if (!planned && !voted && votesLeft(after.nominating, seatId!) > 0)
				tell(memberId, 'last-hours');
		}

	const given = new Set(before.nightInfo?.map((i) => i.id));
	for (const { id, memberId, answer } of after.nightInfo ?? [])
		if (!given.has(id) && !answer) tell(memberId, 'given');
	if (stage.kind === 'night' && allIn(after) && !allIn(before)) tell(STORYTELLER, 'answers-in');

	const offer = after.standIn;
	if (offer && offer.memberId !== before.standIn?.memberId) tell(STORYTELLER, 'stand-in');
	if (offer && mayStandIn(after, offer.memberId, now) && !mayStandIn(before, offer.memberId, now))
		tell(offer.memberId, 'run-it');
	return notices;
}

/** What the room pushes to one device; the service worker has the words (slow-notification.ts). */
export interface SlowGamePushMessage {
	type: 'slow-game';
	news: SlowNews;
	/** Who wrote, by name, when they have one. */
	by?: string;
	/** The room's code, for a player's device to open. */
	code?: string;
	/** The game, for the Storyteller's device to open. */
	gameId?: string;
}

/** Where choosing the notification goes: the Storyteller's board, or the player's own screen. */
export function slowNewsPath({ code, gameId }: SlowGamePushMessage): string {
	if (gameId) return `/game/${encodeURIComponent(gameId)}`;
	return code && /^\d{6}$/.test(code) ? `/join/${code}` : '/play';
}

/** Whether a notification's stored page is one of these, as the service worker opens it. */
export const isSlowNewsPath = (path: unknown): path is string =>
	typeof path === 'string' && /^\/(game\/[\w%-]+|join\/\d{6})$/.test(path);
