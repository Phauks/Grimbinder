/**
 * Game invites on a phone with the app closed (plan F8): someone who turns on "Notify me of game
 * invites" on Friends gives their account this device's push address (web-push.ts), and a
 * friend's invite (plan F4) is pushed to each one. Invites only, never other friend news
 * (Trevor: friends must not be spammy), and off until turned on.
 */
import type { PushAddress } from './web-push.ts';

/** Devices one account keeps for invite notifications; the newest are kept. */
export const MAX_PUSH_DEVICES = 5;

/**
 * An invite is about a game starting soon: a phone off for longer than this would only hear
 * it late, so the push service drops it then.
 */
export const INVITE_PUSH_TTL_SECONDS = 60 * 60;

/** One device an account gets invite notifications on, and when it was last added. */
export interface PushDevice extends PushAddress {
	at: number;
}

/**
 * The account's devices with `address` added (or renewed, by its endpoint), newest first, at
 * most `MAX_PUSH_DEVICES`: a device past the cap is the one used longest ago.
 */
export function addPushDevice(
	devices: readonly PushDevice[],
	address: PushAddress,
	now: number
): PushDevice[] {
	const others = devices.filter((device) => device.endpoint !== address.endpoint);
	const added: PushDevice = { endpoint: address.endpoint, keys: { ...address.keys }, at: now };
	return [added, ...others].sort((a, b) => b.at - a.at).slice(0, MAX_PUSH_DEVICES);
}

/** The devices left when the push service said these endpoints are gone, or one turned off. */
export function dropPushDevices(
	devices: readonly PushDevice[],
	endpoints: Iterable<string>
): PushDevice[] {
	const gone = new Set(endpoints);
	return devices.filter((device) => !gone.has(device.endpoint));
}

/**
 * What an invite push carries: who sent it and the game's script name, never the room code
 * (a tap opens Friends, whose invite has Join). The service worker words it.
 */
export interface InvitePushMessage {
	type: 'friend-invite';
	/** The Storyteller's username; null when their account has none. */
	from: string | null;
	/** The script's name, as the invite shows it; empty when there was none. */
	title: string;
}

/** The longest script name a push carries, so the message stays well inside one record. */
const MAX_PUSH_TITLE = 100;

export function invitePushMessage(from: string | null, title: string): InvitePushMessage {
	return { type: 'friend-invite', from, title: title.trim().slice(0, MAX_PUSH_TITLE) };
}

/** Where a tap on an invite notification opens: the Friends page, whose invites have Join. */
export const INVITE_PUSH_PATH = '/friends';

/**
 * The notification's words, from English templates (the service worker can't read the app's
 * language): `{name}` is the Storyteller, `{title}` the script.
 */
export function inviteNotification(
	message: Pick<InvitePushMessage, 'from' | 'title'>,
	words: { title: string; body: string; bodyWithScript: string; someone: string }
): { title: string; body: string } {
	const name = message.from || words.someone;
	const template = message.title ? words.bodyWithScript : words.body;
	return {
		title: words.title,
		// One pass, so a name or script that holds "{title}" or "$&" is shown as it is.
		body: template.replace(/\{(name|title)\}/g, (_, key: string) =>
			key === 'name' ? name : message.title
		)
	};
}

/**
 * A new game in one of the account's groups (plan M119), pushed to the devices its account
 * turned notifications on for (each member, each group, off until turned on): who started it,
 * the script and the group's name, never a code. A tap opens Groups, where the game has Join.
 */
export interface GroupGamePushMessage {
	type: 'group-game';
	/** The Storyteller's username; null when their account has none. */
	from: string | null;
	group: string;
	/** The script's name; empty when there was none. */
	title: string;
	/** A game already on asks for more players (plan M242). */
	needs?: true;
}

export function groupGamePushMessage(
	from: string | null,
	group: string,
	title: string,
	needs = false
): GroupGamePushMessage {
	return {
		...(needs ? { needs: true as const } : {}),
		type: 'group-game',
		from,
		group: group.trim().slice(0, MAX_PUSH_TITLE),
		title: title.trim().slice(0, MAX_PUSH_TITLE)
	};
}

/** Where a tap on a group's game notification opens: Groups, whose games have Join. */
export const GROUP_PUSH_PATH = '/groups';

/**
 * The notification's words, from English templates: the title is the group's name, `{name}`
 * the Storyteller and `{title}` the script.
 */
export function groupGameNotification(
	message: GroupGamePushMessage,
	words: {
		body: string;
		bodyWithScript: string;
		needs: string;
		needsWithScript: string;
		someone: string;
	}
): { title: string; body: string } {
	const name = message.from || words.someone;
	const [plain, withScript] = message.needs
		? [words.needs, words.needsWithScript]
		: [words.body, words.bodyWithScript];
	const template = message.title ? withScript : plain;
	return {
		title: message.group,
		body: template.replace(/\{(name|title)\}/g, (_, key: string) =>
			key === 'name' ? name : message.title
		)
	};
}

/**
 * A question about a ruling (plan M159), pushed to the devices its account turned that on for: who
 * asks and the game, never the question, which the lock screen would show. A tap opens Rulings.
 */
export interface RulingPushMessage {
	type: 'ruling';
	/** The Storyteller's username; null when their account has none. */
	from: string | null;
	/** The script's name; empty when there was none. */
	title: string;
}

/** The game waits minutes for a ruling, not hours: a phone off for longer finds it in the app. */
export const RULING_PUSH_TTL_SECONDS = 15 * 60;

export function rulingPushMessage(from: string | null, title: string): RulingPushMessage {
	return { type: 'ruling', from, title: title.trim().slice(0, MAX_PUSH_TITLE) };
}

/** Where a tap on a question's notification opens. */
export const RULING_PUSH_PATH = '/rulings';

/**
 * What the service worker tells the app's open windows when it shows one of these
 * notifications, for the app's own Notification sound (sound/app-sounds.svelte.ts).
 */
export const APP_NOTIFIED = 'app-notified';
