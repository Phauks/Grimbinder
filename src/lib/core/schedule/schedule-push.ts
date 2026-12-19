/**
 * A scheduled game opening (plan M117): when its host opens the game, everyone going hears it on
 * the devices their account gets game invites on (plan F8), the switch they already turned on
 * for games. The push carries the game's id and name, never the room code: a tap opens the
 * game's page, whose Join has it.
 */

export interface ScheduleOpenPushMessage {
	type: 'scheduled-open';
	/** The scheduled game's id, for its page. */
	id: string;
	/** The game's name, as its page shows it. */
	name: string;
}

/** The longest name a push carries, so the message stays well inside one record. */
const MAX_PUSH_NAME = 100;

export function scheduleOpenMessage(id: string, name: string): ScheduleOpenPushMessage {
	return { type: 'scheduled-open', id, name: name.trim().slice(0, MAX_PUSH_NAME) };
}

/** The game starts about now: a phone off for longer than this would only hear it late. */
export const SCHEDULE_OPEN_PUSH_TTL_SECONDS = 60 * 60;

/** Where a tap on the notification opens: the game's own page. */
export const schedulePagePath = (id: string) => `/scheduled/${id}`;

/** Whether a notification's path is a scheduled game's page. */
export const isSchedulePagePath = (path: unknown): path is string =>
	typeof path === 'string' && /^\/scheduled\/[a-z0-9]{10}$/.test(path);

/** The notification's words, from English templates (the service worker can't read the app's language). */
export function scheduleOpenNotification(
	message: ScheduleOpenPushMessage,
	words: { title: string; body: string }
): { title: string; body: string } {
	// One pass, so a name that holds "{name}" or "$&" is shown as it is.
	const fill = (text: string) => text.replace(/\{name\}/g, () => message.name);
	return { title: fill(words.title), body: fill(words.body) };
}
