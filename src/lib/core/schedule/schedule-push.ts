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

/** What else a person going, or waiting, is told of a game (plan M171). */
export const SCHEDULE_NOTICES = ['soon', 'cancelled', 'seat', 'cohost', 'new'] as const;
export type ScheduleNotice = (typeof SCHEDULE_NOTICES)[number];

/**
 * The reminder they asked for (`soon`), the game's cancelling, a seat that came free for
 * someone waiting (`seat`), or being made a co-host (`cohost`, plan M240): sent to devices
 * turned on for scheduled games. A game newly showing in one of their groups (`new`) goes to
 * those who asked to hear of its games. The device writes the start in its own time zone.
 */
export interface ScheduleNoticePushMessage {
	type: 'scheduled-notice';
	notice: ScheduleNotice;
	id: string;
	name: string;
	/** When it starts (ms since the epoch). */
	at: number;
	/** The group's name, with `new`. */
	group?: string;
}

export const scheduleNoticeMessage = (
	notice: ScheduleNotice,
	id: string,
	name: string,
	at: number,
	group?: string
): ScheduleNoticePushMessage => ({
	type: 'scheduled-notice',
	notice,
	id,
	name: name.trim().slice(0, MAX_PUSH_NAME),
	at,
	...(group ? { group: group.trim().slice(0, MAX_PUSH_NAME) } : {})
});

/** News of a seat or a cancelling is worth hearing for a day; a reminder only until the start. */
export const scheduleNoticeTtl = (notice: ScheduleNotice, at: number, now: number) =>
	Math.max(
		60,
		notice === 'soon' ? Math.min(24 * 60 * 60, Math.round((at - now) / 1000)) : 24 * 60 * 60
	);

/** Where a tap on the notification opens: the game's own page. */
export const schedulePagePath = (id: string) => `/scheduled/${id}`;

/** Whether a notification's path is a scheduled game's page. */
export const isSchedulePagePath = (path: unknown): path is string =>
	typeof path === 'string' && /^\/scheduled\/[a-z0-9]{10}$/.test(path);

/** The notification's words, from English templates (the service worker can't read the app's language). */
export function scheduleOpenNotification(
	message: ScheduleOpenPushMessage | ScheduleNoticePushMessage,
	words: { title: string; body: string },
	when = ''
): { title: string; body: string } {
	const parts: Record<string, string> = {
		name: message.name,
		when,
		group: 'group' in message ? (message.group ?? '') : ''
	};
	// One pass, so a name that holds "{name}" or "$&" is shown as it is.
	const fill = (text: string) =>
		text.replace(/\{(name|when|group)\}/g, (_, part: string) => parts[part]);
	return { title: fill(words.title), body: fill(words.body) };
}
