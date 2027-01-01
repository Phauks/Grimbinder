/**
 * A slow game's news to devices not showing the app (core/sync/slow-news.ts), at the push
 * addresses they gave this room for it. It works with no account, as Back to town does.
 */
import type { PushAddresses } from '../src/lib/core/sync/room-push.ts';
import { storytellerId } from '../src/lib/core/sync/room-storytellers.ts';
import { coStoryteller, isStoryteller, STORYTELLER } from '../src/lib/core/sync/room-voice.ts';
import type { RoomState } from '../src/lib/core/sync/room.ts';
import { slowNews, WROTE_EVERY_MS, type SlowNotice } from '../src/lib/core/sync/slow-news.ts';
import type { FriendsEnv } from './friends/routes.ts';
import { pushToPhones, setRoomPushAddress, type PushEnv } from './push.ts';
import { blocksWriter } from './room-chat-blocks.ts';
import type { Attachment } from './room-sockets.ts';
import { speakerOf } from './room-voice-sockets.ts';

type NewsEnv = PushEnv & Pick<FriendsEnv, 'FRIEND_BOOKS' | 'DATA'>;

const LIST = 'slow-push';
/** When each person was last told that someone wrote to them. */
const WROTE = 'slow-wrote';
const MIN_TTL_SECONDS = 15 * 60;

/** Everyone with the app on a screen now, by speaker id. */
function showing(ctx: DurableObjectState): Set<string> {
	return new Set(
		ctx.getWebSockets().flatMap((socket) => {
			const who = socket.deserializeAttachment() as Attachment | null;
			if (socket.readyState !== WebSocket.OPEN) return [];
			if (who?.role !== 'host' && who?.role !== 'player') return [];
			return who.showing ? [speakerOf(who)] : [];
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

/** What the Storyteller hears, each of several does. */
const toEach = ({ coStorytellers = [] }: RoomState, notice: SlowNotice): SlowNotice[] =>
	notice.to === STORYTELLER
		? [
				notice,
				...coStorytellers.map(({ keyHash }) => ({
					...notice,
					to: coStoryteller(storytellerId(keyHash))
				}))
			]
		: [notice];

async function tellAway(
	ctx: DurableObjectState,
	env: NewsEnv,
	after: RoomState,
	all: SlowNotice[]
): Promise<void> {
	const now = Date.now();
	const here = all.length ? showing(ctx) : new Set();
	const notices = all.flatMap((notice) => toEach(after, notice)).filter(({ to }) => !here.has(to));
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
			from && isStoryteller(from)
				? after.public?.storytellerName
				: after.members.find((m) => m.memberId === from)?.name;
		const where = isStoryteller(to) ? { gameId: after.gameId } : { code };
		const gone = await pushToPhones(
			env,
			[[to, address]],
			{ type: 'slow-game', news, ...(by && { by }), ...where },
			ttl
		);
		for (const id of gone) await setRoomPushAddress(ctx.storage, id, undefined, LIST);
	}
}

/**
 * The Storyteller who spoke as `gone` hears no more of the game, and `next` is the first now: their
 * address is where the first one's was.
 */
export async function passSlowNews(
	{ storage }: DurableObjectState,
	gone: string,
	next: string | undefined
): Promise<void> {
	const addresses = (await storage.get<PushAddresses>(LIST)) ?? {};
	const { [gone]: old, ...others } = addresses;
	if (!old && !(next && next in others)) return;
	if (next && others[next]) {
		others[gone] = others[next];
		delete others[next];
	}
	await storage.put(LIST, others);
}

/** This device's address for the news, or that it wants no more of it. */
export const setSlowNewsAddress = (ctx: DurableObjectState, id: string, sent: unknown) =>
	setRoomPushAddress(ctx.storage, id, sent, LIST);
