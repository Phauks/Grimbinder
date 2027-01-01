/**
 * The preview a chat app shows for a room's, a scheduled game's, a news post's or an event's link
 * (src/lib/core/share/link-preview.ts), written into the app's page as it is served. The app's
 * own service worker answers a device that has been here before, so this is mostly read by chat
 * apps and first visits. Anyone with either link can open what it leads to, so it says nothing
 * they couldn't read there. Anything wrong or slow leaves the app's own preview.
 */
import {
	eventLinkPreview,
	newsLinkPreview,
	roomLinkPreview,
	scheduledLinkPreview,
	type LinkPreview
} from '../src/lib/core/share/link-preview.ts';
import { FIRST_GAME } from '../src/lib/core/data/games/first-game.ts';
import { rulesetById } from '../src/lib/core/data/ruleset/index.ts';
import { movedGame, movedTo } from '../src/lib/core/data/ruleset/moved-games.ts';
import { parseSchedulePath, SCHEDULE_API } from '../src/lib/core/schedule/schedule.ts';
import { normaliseRoomCode } from '../src/lib/core/sync/room-code.ts';
import { shownEvent } from './events/routes.ts';
import { clientAddress } from './http.ts';
import { livePost, type NewsEnv } from './news/routes.ts';
import { allowed, type LimitsEnv } from './rate-limits.ts';
import type { RoomEnv } from './room-env.ts';
import { scheduledGame, type ScheduleEnv } from './schedule-routes.ts';

export type PreviewEnv = RoomEnv & ScheduleEnv & LimitsEnv & NewsEnv;

/** A page is never held up longer than this for its preview. */
const WAIT_MS = 1000;

/** A game's name by its id: one the app brings, or one it once brought, from the Workshop. */
export const gameName = (id: string): string | undefined =>
	id === FIRST_GAME.id
		? FIRST_GAME.name
		: (rulesetById(id)?.name ?? (movedGame(id) ?? movedTo(id))?.name);

async function roomPreview(
	request: Request,
	env: PreviewEnv,
	code: string
): Promise<LinkPreview | undefined> {
	// The same limit as asking the room itself (room-routes.ts), so this is no way round it.
	if (!(await allowed(env, env.ROOM_JOINS, clientAddress(request)))) return undefined;
	const room = await env.ROOMS.get(env.ROOMS.idFromName(code)).linkGame();
	return room && roomLinkPreview(code, room.name ?? (room.id ? gameName(room.id) : undefined));
}

async function schedulePreview(env: PreviewEnv, id: string): Promise<LinkPreview | undefined> {
	const record = await scheduledGame(env, id)?.get(Date.now());
	if (!record || record.cancelled !== undefined) return undefined;
	return scheduledLinkPreview(
		record.draft,
		record.draft.games.flatMap((game) => gameName(game) ?? [])
	);
}

async function newsPreview(env: PreviewEnv, id: string): Promise<LinkPreview | undefined> {
	const post = await livePost(env, id);
	return post && newsLinkPreview(post);
}

async function eventPreview(env: PreviewEnv, id: string): Promise<LinkPreview | undefined> {
	const event = await shownEvent(env, id);
	return event && eventLinkPreview(event);
}

/** The preview for the page at `url`; undefined for a page that shows the app's own. */
export async function linkPreview(
	request: Request,
	env: PreviewEnv,
	url: URL
): Promise<LinkPreview | undefined> {
	const code = normaliseRoomCode(/^\/join\/([^/]+)\/?$/.exec(url.pathname)?.[1] ?? '');
	const scheduled = url.pathname.startsWith('/scheduled/')
		? parseSchedulePath(url.pathname.replace('/scheduled', SCHEDULE_API))
		: undefined;
	const news = /^\/news\/([^/]+)\/?$/.exec(url.pathname)?.[1];
	const event = /^\/events\/([^/]+)\/?$/.exec(url.pathname)?.[1];
	const asked = code
		? roomPreview(request, env, code)
		: scheduled && !scheduled.action
			? schedulePreview(env, scheduled.id)
			: news
				? newsPreview(env, news)
				: event
					? eventPreview(env, event)
					: undefined;
	if (!asked) return undefined;
	const late = new Promise<undefined>((done) => setTimeout(done, WAIT_MS));
	return Promise.race([asked, late]).catch(() => undefined);
}
