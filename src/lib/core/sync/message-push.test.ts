import { describe, expect, it } from 'vitest';
import {
	chatInHash,
	chatPath,
	isChatPath,
	messageNotification,
	type MessagePushMessage
} from './message-push.ts';

const words = {
	title: 'New message',
	body: '{name} sent a message',
	channel: '{group}, # {name}',
	someone: 'Someone'
};
const message = (over: Partial<MessagePushMessage> = {}): MessagePushMessage => ({
	type: 'account-message',
	from: 'ann',
	name: '',
	chat: 'p-1',
	...over
});

describe('a new message as a notification', () => {
	it('is titled with the chat, and its channel when it has several', () => {
		expect(messageNotification(message(), words)).toEqual({
			title: 'New message',
			body: 'ann sent a message'
		});
		expect(messageNotification(message({ name: 'Friday crew' }), words).title).toBe('Friday crew');
		expect(messageNotification(message({ name: 'Cafe', channel: 'rules' }), words).title).toBe(
			'Cafe, # rules'
		);
	});

	it('shows a name that looks like a template as it is', () => {
		const odd = message({ from: null, name: '{name} $&', channel: '{group}' });
		expect(messageNotification(odd, words)).toEqual({
			title: '{name} $&, # {group}',
			body: 'Someone sent a message'
		});
	});

	it('opens its chat, and nothing but a chat', () => {
		expect(chatPath('p-1')).toBe('/messages#p-1');
		expect(chatPath('g-ab12.3')).toBe('/groups/ab12#g-ab12.3');
		for (const chat of ['p-1', 'g-ab12', 'g-ab12.3']) expect(isChatPath(chatPath(chat))).toBe(true);
		expect(chatInHash('#g-ab12.3')).toBe('g-ab12.3');
		const other = ['/messages', '/messages#', '/messages#a/b', '/play#p-1', '/groups/x#g-ab12'];
		for (const path of [...other, undefined]) {
			expect(isChatPath(path)).toBe(false);
		}
	});
});
