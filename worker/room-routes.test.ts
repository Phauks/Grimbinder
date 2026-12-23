import { describe, expect, it, vi } from 'vitest';
import { handleRoom } from './room-routes.ts';

// Only workerd has it; the routes under test never reach a Durable Object.
vi.mock('cloudflare:workers', () => ({ DurableObject: class {} }));

type Env = Parameters<typeof handleRoom>[1];

/** A caller over every limit; anything else the routes ask for says they went on. */
const overLimit = (vars: { SHARE_LIMITS?: string }) => {
	const spent = { limit: async () => ({ success: false }) };
	return { ROOM_CREATES: spent, ROOM_JOINS: spent, ...vars } as unknown as Env;
};

const ask = async (path: string, init: RequestInit, env: Env) => {
	const url = new URL(path, 'https://room.test');
	return (await handleRoom(new Request(url, init), env, url))?.status;
};

describe('the limits on rooms per address', () => {
	it('turn away a caller who opens, joins or uploads too often', async () => {
		const env = overLimit({});
		expect(await ask('/api/rooms', { method: 'POST', body: '{}' }, env)).toBe(429);
		expect(await ask('/api/room/123456', {}, env)).toBe(429);
		const image = `/api/room/123456/image/${'a'.repeat(64)}`;
		expect(await ask(image, { method: 'PUT', body: 'x' }, env)).toBe(429);
		const clock = image.replace('/image/', '/clock/');
		expect(await ask(clock, { method: 'PUT', body: 'x' }, env)).toBe(429);
	});

	it('are off for the e2e server, whose tests share one address', async () => {
		// Past the limit, a request with no host key is a bad one.
		const env = overLimit({ SHARE_LIMITS: 'off' });
		expect(await ask('/api/rooms', { method: 'POST', body: '{}' }, env)).toBe(400);
	});
});
