/**
 * The preview a chat app shows for a room's or a scheduled game's link
 * (src/lib/core/share/link-preview.ts), written into the app's page as it is served. The app's
 * own service worker answers a device that has been here before, so this is mostly read by chat
 * apps and first visits. Anyone with either link can open what it leads to, so it says nothing
 * they couldn't read there. Anything wrong or slow leaves the app's own preview.
 */
import {
	roomLinkPreview,
	scheduledLinkPreview,
	type LinkPreview
} from '../src/lib/core/share/link-preview.ts';
import { rulesetById } from '../src/lib/core/data/ruleset/index.ts';
import { movedGame, movedTo } from '../src/lib/core/data/ruleset/moved-games.ts';
import { electionRules } from '../src/lib/core/elections/rules.ts';
import { parseSchedulePath, SCHEDULE_API } from '../src/lib/core/schedule/schedule.ts';
import { normaliseRoomCode } from '../src/lib/core/sync/room-code.ts';
import {
	TABLE_GAME_NAMES,
	type NamedTableGame
} from '../src/lib/features/modes/table-game-names.ts';
import { oneNight } from '../src/lib/i18n/messages/en/one-night.ts';
import { twoRooms } from '../src/lib/i18n/messages/en/two-rooms.ts';
import { wordGames } from '../src/lib/i18n/messages/en/word-games.ts';
import { clientAddress } from './http.ts';
import { allowed, type LimitsEnv } from './rate-limits.ts';
import type { RoomEnv } from './room-env.ts';
import { scheduledGame, type ScheduleEnv } from './schedule-routes.ts';

export type PreviewEnv = RoomEnv & ScheduleEnv & LimitsEnv;

/** A page is never held up longer than this for its preview. */
const WAIT_MS = 1000;

const NAMES = { ...wordGames, ...oneNight, ...twoRooms };

/** A bundled game's name by its id, in English, as chat apps ask in no one's language. */
export function gameName(id: string): string | undefined {
	return (
		rulesetById(id)?.name ??
		(movedGame(id) ?? movedTo(id))?.name ??
		electionRules(id)?.name ??
		(Object.hasOwn(TABLE_GAME_NAMES, id)
			? NAMES[TABLE_GAME_NAMES[id as NamedTableGame]]
			: undefined)
	);
}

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
	const asked = code
		? roomPreview(request, env, code)
		: scheduled && !scheduled.action
			? schedulePreview(env, scheduled.id)
			: undefined;
	if (!asked) return undefined;
	const late = new Promise<undefined>((done) => setTimeout(done, WAIT_MS));
	return Promise.race([asked, late]).catch(() => undefined);
}
