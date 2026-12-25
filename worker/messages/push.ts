/** Notifications of new messages with the app closed: whose devices get one, and which are gone. */
import type { MessagePushMessage } from '../../src/lib/core/sync/message-push.ts';
import type { PushAddress } from '../../src/lib/core/sync/web-push.ts';
import { chatAndChannel } from '../../src/lib/core/protocol/messages/messages-protocol.ts';
import { devicesToPush } from '../friends/push-devices.ts';
import { friendBook } from '../friends/routes.ts';
import { chatRoom, type MessagesEnv } from './messages.ts';

/** A new line to push to those whose app is closed (pushDevices). */
export interface NewLine {
	from: string;
	message: MessagePushMessage;
}

/** An account and the devices it gets new messages on. */
export type AccountDevices = [account: string, devices: PushAddress[]];

/**
 * The devices a new line is pushed to: of those who turned that on for the chat, the ones with
 * no app open (`open` were told there) who don't block who wrote it. They count as told.
 */
export async function pushDevices(
	env: MessagesEnv,
	{ from, message }: NewLine,
	open: string[]
): Promise<AccountDevices[]> {
	const { chat: id, channel } = chatAndChannel(message.chat);
	const chat = chatRoom(env, id);
	const now = Date.now();
	const skip = new Set([from, ...open]);
	const asked = (await chat.toNotify(channel, now)).filter((other) => !skip.has(other));
	const found = await Promise.all(
		asked.map(async (other): Promise<AccountDevices> => {
			const book = friendBook(env, other);
			const blocks = (await book.relationTo(from)).blocked;
			return [other, blocks ? [] : await devicesToPush(env, other, 'messages')];
		})
	);
	const told = found.filter(([, devices]) => devices.length);
	if (told.length) {
		await chat.notified(
			channel,
			told.map(([other]) => other),
			now
		);
	}
	return told;
}

/** Devices the push service says are gone are forgotten. */
export async function dropPushDevices(
	env: MessagesEnv,
	gone: [account: string, endpoints: string[]][]
): Promise<void> {
	await Promise.all(
		gone.map(([account, endpoints]) =>
			friendBook(env, account).dropPushDevices(endpoints, 'messages')
		)
	);
}
