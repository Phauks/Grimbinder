/**
 * What a push says and where a press on it goes, in the English messages' words: neither the
 * service worker nor the Worker can read the app's language. The service worker shows it itself;
 * for our own app (plan M205), which has no service worker awake to do so, the Worker sends it
 * ready to show (`appPush`, worker/push.ts).
 */
import { BRAND } from '#lib/core/brand.ts';
import { schedulePagePath, scheduleOpenNotification } from '#lib/core/schedule/schedule-push.ts';
import { publicGamePagePath } from '#lib/core/sync/game-alerts.ts';
import {
	GROUP_PUSH_PATH,
	groupGameNotification,
	INVITE_PUSH_PATH,
	inviteNotification,
	RULING_PUSH_PATH
} from '#lib/core/sync/invite-push.ts';
import { chatPath, messageNotification } from '#lib/core/sync/message-push.ts';
import type { PushMessage } from '#lib/core/sync/room-push.ts';
import { friends } from '#lib/i18n/messages/en/friends.ts';
import { groups } from '#lib/i18n/messages/en/groups.ts';
import { messages } from '#lib/i18n/messages/en/messages.ts';
import { publicGames } from '#lib/i18n/messages/en/public-games.ts';
import { room } from '#lib/i18n/messages/en/room.ts';
import { rulings } from '#lib/i18n/messages/en/rulings.ts';
import { schedule } from '#lib/i18n/messages/en/schedule.ts';
import { slowNotification } from './slow-notification.ts';

export interface ShownPush {
	title: string;
	body: string;
	/** One with the same tag takes the place of the last. */
	tag: string;
	/** The page a press opens. */
	open: string;
}

export const CALL_TOWN_TAG = 'call-town';

/** Back to town, and any push a newer build sends that this one can't read. */
const CALL_TOWN: ShownPush = {
	title: room['room.callTownHeard'],
	body: '',
	tag: CALL_TOWN_TAG,
	open: '/play'
};

/** `when` says a time in the device's own time zone, which the server doesn't know. */
export function shownPush(
	message: PushMessage | undefined,
	when: (at: number) => string
): ShownPush {
	switch (message?.type) {
		case 'friend-invite':
			return {
				...inviteNotification(message, {
					title: friends['friends.invitePush.title'],
					body: friends['friends.invitePush.body'],
					bodyWithScript: friends['friends.invitePush.bodyWithScript'],
					someone: friends['friends.invitePush.someone']
				}),
				// One per sender and script: an invite sent again replaces the first.
				tag: `friend-invite:${message.from ?? ''}:${message.title}`,
				open: INVITE_PUSH_PATH
			};
		case 'group-game':
			return {
				...groupGameNotification(message, {
					body: groups['groups.push.body'],
					bodyWithScript: groups['groups.push.bodyWithScript'],
					needs: groups['groups.push.needs'],
					needsWithScript: groups['groups.push.needsWithScript'],
					someone: groups['groups.push.someone']
				}),
				// One per group, Storyteller and script: the same game shown again replaces it.
				tag: `group-game:${message.group}:${message.from ?? ''}:${message.title}`,
				open: GROUP_PUSH_PATH
			};
		case 'ruling':
			return {
				...inviteNotification(message, {
					title: rulings['rulings.push.title'],
					body: rulings['rulings.push.body'],
					bodyWithScript: rulings['rulings.push.bodyWithScript'],
					someone: rulings['rulings.push.someone']
				}),
				// One per Storyteller: their next question replaces the last, which it closed.
				tag: `ruling:${message.from ?? ''}`,
				open: RULING_PUSH_PATH
			};
		case 'scheduled-open':
			return {
				...scheduleOpenNotification(message, {
					title: schedule['schedule.push.title'],
					body: schedule['schedule.push.body']
				}),
				tag: `scheduled-open:${message.id}`,
				open: schedulePagePath(message.id)
			};
		case 'scheduled-notice':
			return {
				...scheduleOpenNotification(
					message,
					{
						title: schedule[`schedule.push.${message.notice}.title`],
						body: schedule[`schedule.push.${message.notice}.body`]
					},
					when(message.at)
				),
				tag: `scheduled-${message.notice}:${message.id}`,
				open: schedulePagePath(message.id)
			};
		case 'public-game':
			return {
				title: publicGames['public-games.push.title'].replace('{name}', () => message.name),
				body: message.game,
				tag: `public-game:${message.code}`,
				open: publicGamePagePath(message.code)
			};
		case 'account-message':
			return {
				...messageNotification(message, {
					title: messages['messages.push.title'],
					body: messages['messages.push.body'],
					channel: messages['messages.channel.inGroup'],
					someone: messages['messages.push.someone']
				}),
				// One per chat or channel: the next message there replaces it.
				tag: `account-message:${message.chat}`,
				open: chatPath(message.chat)
			};
		case 'slow-game':
			return slowNotification(message) ?? CALL_TOWN;
		default:
			return CALL_TOWN;
	}
}

/** Said in Streamer mode in place of who and what a notification is about. */
export const STREAMING_PUSH = { title: BRAND.name, body: messages['messages.push.streaming'] };

/**
 * A push as our own app is sent it (its `NewsService`), which writes `at` in the device's own time
 * zone in place of `{when}`.
 */
export function appPush(message: PushMessage): ShownPush & { at?: number } {
	const shown = shownPush(message, () => '{when}');
	return 'at' in message ? { ...shown, at: message.at } : shown;
}
