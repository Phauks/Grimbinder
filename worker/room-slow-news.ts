/**
 * A slow game's news to devices not showing the app (core/sync/slow-news.ts), at the push
 * addresses they gave this room for it. It works with no account, as Back to town does.
 */
import type { PushAddresses } from '../src/lib/core/sync/room-push.ts';
import { STORYTELLER } from '../src/lib/core/sync/room-voice.ts';
import type { RoomState } from '../src/lib/core/sync/room.ts';
import { slowNews } from '../src/lib/core/sync/slow-news.ts';
import { pushToPhones, setRoomPushAddress, type PushEnv } from './push.ts';
import type { Attachment } from './room-sockets.ts';

const LIST = 'slow-push';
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
export async function tellSlowNews(
	ctx: DurableObjectState,
	env: PushEnv,
	before: RoomState,
	after: RoomState
): Promise<void> {
	const now = Date.now();
	const here = showing(ctx);
	const notices = slowNews(before, after, now).filter(({ to }) => !here.has(to));
	if (!notices.length) return;
	const addresses = (await ctx.storage.get<PushAddresses>(LIST)) ?? {};
	const code = await ctx.storage.get<string>('code');
	// Worth hearing of until the day or night is over, for a device that is off meanwhile.
	const left = Math.ceil(((after.stage?.endsAt ?? now) - now) / 1000);
	const ttl = Math.max(MIN_TTL_SECONDS, left);
	for (const { to, news } of notices) {
		const address = addresses[to];
		if (!address) continue;
		const where = to === STORYTELLER ? { gameId: after.gameId } : { code };
		const gone = await pushToPhones(
			env,
			[[to, address]],
			{ type: 'slow-game', news, ...where },
			ttl
		);
		for (const id of gone) await setRoomPushAddress(ctx.storage, id, undefined, LIST);
	}
}

/** This device's address for the news, or that it wants no more of it. */
export const setSlowNewsAddress = (ctx: DurableObjectState, id: string, sent: unknown) =>
	setRoomPushAddress(ctx.storage, id, sent, LIST);
