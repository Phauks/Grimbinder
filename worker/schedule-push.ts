/**
 * What people going to a scheduled game are told with the app closed: its host opened it (plan
 * M117), the reminder they asked for, that it is cancelled, or that a seat came free (plan
 * M171). Each account's devices for scheduled games hear all of it; its game invite devices hear
 * only the opening, as before.
 */
import {
	SCHEDULE_OPEN_PUSH_TTL_SECONDS,
	scheduleNoticeMessage,
	scheduleNoticeTtl,
	scheduleOpenMessage,
	type ScheduleNotice
} from '../src/lib/core/schedule/schedule-push.ts';
import type { PushMessage } from '../src/lib/core/sync/room-push.ts';
import type { PushAddress } from '../src/lib/core/sync/web-push.ts';
import type { PushKind } from '../src/lib/core/protocol/friends/friends-protocol.ts';
import { devicesToPush } from './friends/push-devices.ts';
import { friendBook, type FriendsEnv } from './friends/routes.ts';
import { pushToPhones } from './push.ts';
import type { WebhookEvent } from '../src/lib/core/protocol/account/webhooks.ts';
import { tellWebhooks } from './webhooks/tell.ts';

/** Pushes `message` once to each device of `people` that takes any of `kinds`. */
async function tell(
	env: FriendsEnv,
	people: string[],
	kinds: PushKind[],
	message: PushMessage,
	ttl: number
): Promise<void> {
	await Promise.allSettled(
		people.map(async (person) => {
			const to = new Map<string, PushAddress>();
			for (const kind of kinds) {
				// A kind the shared data Worker is too old for has no devices.
				const found = await devicesToPush(env, person, kind).catch(() => []);
				for (const address of found) to.set(address.endpoint, address);
			}
			const gone = await pushToPhones(
				env,
				[...to].map(([endpoint, address]) => [endpoint, address, person]),
				message,
				ttl
			);
			if (gone.length)
				for (const kind of kinds) await friendBook(env, person).dropPushDevices(gone, kind);
		})
	);
}

/** Tells everyone going that the game is open. */
export const pushOpen = async (
	env: FriendsEnv,
	id: string,
	name: string,
	people: string[]
): Promise<void> => {
	await tellWebhooks(env, people, 'game.opened', { game: id });
	await tell(
		env,
		people,
		['invites', 'scheduled'],
		scheduleOpenMessage(id, name),
		SCHEDULE_OPEN_PUSH_TTL_SECONDS
	);
};

/** What a webhook hears of too; a reminder is one each person asked for on their devices. */
const TO_WEBHOOKS: Partial<Record<ScheduleNotice, WebhookEvent>> = {
	cancelled: 'game.cancelled',
	seat: 'game.seat'
};

export const pushNotice = async (
	env: FriendsEnv,
	notice: ScheduleNotice,
	game: { id: string; name: string; at: number; people: string[] }
): Promise<void> => {
	const event = TO_WEBHOOKS[notice];
	if (event) await tellWebhooks(env, game.people, event, { game: game.id });
	await tell(
		env,
		game.people,
		['scheduled'],
		scheduleNoticeMessage(notice, game.id, game.name, game.at),
		scheduleNoticeTtl(notice, game.at, Date.now())
	);
};

/** Tells a group's members, on the devices where they asked to hear of its games, of a new one. */
export const pushScheduled = (
	env: FriendsEnv,
	group: string,
	game: { id: string; name: string; at: number; people: string[] }
) =>
	tell(
		env,
		game.people,
		['groups'],
		scheduleNoticeMessage('new', game.id, game.name, game.at, group),
		scheduleNoticeTtl('new', game.at, Date.now())
	);
