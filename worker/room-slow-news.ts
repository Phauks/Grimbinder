/**
 * A slow game's news to devices not showing the app (core/sync/slow-news.ts), at the push
 * addresses they gave this room for it. It works with no account, as Back to town does.
 */
import type { PushAddresses } from '../src/lib/core/sync/room-push.ts';
import { STORYTELLER } from '../src/lib/core/sync/room-voice.ts';
import type { RoomState } from '../src/lib/core/sync/room.ts';
import { slowNews, WROTE_EVERY_MS, type SlowNotice } from '../src/lib/core/sync/slow-news.ts';
import type { FriendsEnv } from './friends/routes.ts';
import { pushToPhones, setRoomPushAddress, type PushEnv } from './push.ts';
import { blocksWriter } from './room-chat-blocks.ts';
import type { Attachment } from './room-sockets.ts';

type NewsEnv = PushEnv & Pick<FriendsEnv, 'FRIEND_BOOKS' | 'DATA'>;

const LIST = 'slow-push';
/** When each person was last told that someone wrote to them. */
const WROTE = 'slow-wrote';
const MIN_TTL_SECONDS = 15 * 60;

/** Everyone with the app on a screen now, by member id. */
function showing(ctx: DurableObjectState): Set<string> {
	return new Set(
		ctx.getWebSockets().flatMap((socket) => {
			const who = socket.deserializeAttachment() as Attachment | null;
			if (socket.readyState !== WebSocket.OPEN) return [];
			if (who?.role === 'host' && who.showing) return [STORYTELLER];
			return who?.role === 'player' && who.showing ? [who.memberId] : [];
		})
	);
}

/** Tells whoever isn't looking what changed between `before` and `after`. */
export const tellSlowNews = (
	ctx: DurableObjectState,
	env: NewsEnv,
	before: RoomState,
	after: RoomState
): Promise<void> => tellAway(ctx, env, after, slowNews(before, after, Date.now()));

/** `from` wrote to `to` privately, in a game whose room keeps it for them. */
export const tellWritten = (
	ctx: DurableObjectState,
	env: NewsEnv,
	room: RoomState,
	{ to, from }: { to: string; from: string }
): Promise<void> => tellAway(ctx, env, room, [{ to, news: 'wrote', from }]);

/** Whether `to` hears of a message from `from` now: not blocked, and not told of another lately. */
async function hearsOfWriting(
	ctx: DurableObjectState,
	env: NewsEnv,
	to: string,
	from: string,
	now: number
): Promise<boolean> {
	if (await blocksWriter(ctx, env, to, from)) return false;
	const told = (await ctx.storage.get<Record<string, number>>(WROTE)) ?? {};
	if (now - (told[to] ?? 0) < WROTE_EVERY_MS) return false;
	await ctx.storage.put(WROTE, { ...told, [to]: now });
	return true;
}

async function tellAway(
	ctx: DurableObjectState,
	env: NewsEnv,
	after: RoomState,
	all: SlowNotice[]
): Promise<void> {
	const now = Date.now();
	const here = all.length ? showing(ctx) : new Set();
	const notices = all.filter(({ to }) => !here.has(to));
	if (!notices.length) return;
	const addresses = (await ctx.storage.get<PushAddresses>(LIST)) ?? {};
	const code = await ctx.storage.get<string>('code');
	// Worth hearing of until the day or night is over, for a device that is off meanwhile.
	const left = Math.ceil(((after.stage?.endsAt ?? now) - now) / 1000);
	const ttl = Math.max(MIN_TTL_SECONDS, left);
	for (const { to, news, from } of notices) {
		const address = addresses[to];
		if (!address || (from && !(await hearsOfWriting(ctx, env, to, from, now)))) continue;
		const by =
			from === STORYTELLER
				? after.public?.storytellerName
				: after.members.find((m) => m.memberId === from)?.name;
		const where = to === STORYTELLER ? { gameId: after.gameId } : { code };
		const gone = await pushToPhones(
			env,
			[[to, address]],
			{ type: 'slow-game', news, ...(by && { by }), ...where },
			ttl
		);
		for (const id of gone) await setRoomPushAddress(ctx.storage, id, undefined, LIST);
	}
}

/** This device's address for the news, or that it wants no more of it. */
export const setSlowNewsAddress = (ctx: DurableObjectState, id: string, sent: unknown) =>
	setRoomPushAddress(ctx.storage, id, sent, LIST);
