import { describe, expect, it } from 'vitest';
import { MAX_SPEED_BYTES } from '#lib/core/sync/speed-test.ts';
import { handleSpeed, type SpeedEnv } from './speed.ts';

const env = (success = true) =>
	({ SPEED_TESTS: { limit: async () => ({ success }) } }) as unknown as SpeedEnv;
const ask = async (path: string, init: RequestInit = {}, under = true) => {
	const url = new URL(path, 'https://speed.test');
	return handleSpeed(new Request(url, init), env(under), url);
};
const post = (body: BodyInit) => ask('/api/speed', { method: 'POST', body });

describe('Test speed on the server', () => {
	it('sends as many bytes as asked, that nothing may keep or squeeze', async () => {
		for (const bytes of [1, 65_536, 100_000]) {
			const answer = (await ask(`/api/speed/${bytes}`))!;
			expect((await answer.arrayBuffer()).byteLength).toBe(bytes);
			expect(answer.headers.get('Cache-Control')).toBe('no-store, no-transform');
		}
	});

	it('takes what is sent, up to the most a test sends', async () => {
		expect((await post(new Uint8Array(100_000)))?.status).toBe(200);
		expect((await post(new Uint8Array(MAX_SPEED_BYTES + 1)))?.status).toBe(413);
		expect((await ask(`/api/speed/${MAX_SPEED_BYTES + 1}`))?.status).toBe(413);
	});

	it('turns away too many tests, and anything else', async () => {
		expect((await ask('/api/speed/1', {}, false))?.status).toBe(429);
		expect((await ask('/api/speed'))?.status).toBe(405);
		expect((await ask('/api/speed/1', { method: 'POST', body: 'x' }))?.status).toBe(405);
		expect(await ask('/api/speedy')).toBeUndefined();
	});
});
