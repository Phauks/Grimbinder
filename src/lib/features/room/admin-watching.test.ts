import { expect, test } from 'vitest';
import { adminWatches, setAdminWatching } from './admin-watching.svelte.ts';

test('the mark stays while any of the device’s sockets in the room says an admin is watching', () => {
	const seat = {};
	const call = {};
	setAdminWatching(seat, '123456', true);
	setAdminWatching(call, '123456', true);
	setAdminWatching(call, '123456', false);
	expect(adminWatches('123456')).toBe(true);
	expect(adminWatches('654321')).toBe(false);
	setAdminWatching(seat, '123456', false);
	expect(adminWatches('123456')).toBe(false);
	expect(adminWatches(undefined)).toBe(false);
});
