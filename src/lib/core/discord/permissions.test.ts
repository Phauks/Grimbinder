import { describe, expect, it } from 'vitest';
import { BOT_PERMISSIONS, channelsToPostIn, type ServerChannel } from './permissions.ts';

const all = String(BOT_PERMISSIONS);
const bot = { id: 'bot', server: 'server', roles: ['role-a', 'role-b'], permissions: all };
const channel = (over: Partial<ServerChannel> = {}): ServerChannel => ({
	id: '1',
	name: 'game-night',
	type: 0,
	...over
});
const works = (over: Partial<ServerChannel>, as = bot) =>
	channelsToPostIn([channel(over)], as).length === 1;

describe('the channels the bot can post in', () => {
	it('leaves out voice channels and categories', () => {
		expect(works({ type: 0 })).toBe(true);
		expect(works({ type: 5 })).toBe(true);
		expect(works({ type: 2 })).toBe(false);
		expect(works({ type: 4 })).toBe(false);
	});

	it('leaves out a channel closed to everyone, unless the bot or its role is let in', () => {
		const closed = { id: 'server', allow: '0', deny: all };
		expect(works({ permission_overwrites: [closed] })).toBe(false);
		for (const id of ['role-b', 'bot']) {
			expect(works({ permission_overwrites: [closed, { id, allow: all, deny: '0' }] })).toBe(true);
		}
	});

	it('lets one role’s yes win over another’s no, and the bot’s own rule over both', () => {
		const roles = [
			{ id: 'role-a', allow: all, deny: '0' },
			{ id: 'role-b', allow: '0', deny: all }
		];
		expect(works({ permission_overwrites: roles })).toBe(true);
		expect(works({ permission_overwrites: [...roles, { id: 'bot', allow: '0', deny: all }] })).toBe(
			false
		);
	});

	it('counts an administrator in everywhere, and needs all three permissions', () => {
		const closed = [{ id: 'server', allow: '0', deny: all }];
		expect(works({ permission_overwrites: closed }, { ...bot, permissions: '8' })).toBe(true);
		expect(works({}, { ...bot, permissions: '1024' })).toBe(false);
	});

	it('keeps the server’s order', () => {
		const list = channelsToPostIn(
			[channel({ id: '2', name: 'b', position: 2 }), channel({ id: '1', name: 'a', position: 1 })],
			bot
		);
		expect(list.map(({ name }) => name)).toEqual(['a', 'b']);
	});
});
