import { afterEach, expect, it, vi } from 'vitest';
import { SPEED_STEPS } from '#lib/core/sync/speed-test.ts';
import { SpeedTest } from './speed-test.svelte.ts';

afterEach(() => vi.restoreAllMocks());

/** A server that takes `ms` to send or take anything, after answering at once. */
function server(ms: number) {
	const asked: string[] = [];
	const wait = () => new Promise((done) => setTimeout(done, ms));
	vi.spyOn(window, 'fetch').mockImplementation(async (url, init) => {
		const body = init?.body as Blob | undefined;
		asked.push(`${init?.method ?? 'GET'} ${String(url)}${body ? ` ${body.size}` : ''}`);
		if (body) await wait();
		return {
			ok: true,
			arrayBuffer: async () => void (await wait())
		} as unknown as Response;
	});
	return asked;
}

it('tests the download, then the upload, and stops as soon as it can tell', async () => {
	const asked = server(450);
	const test = new SpeedTest();
	const run = test.run();
	expect(test.running).toBe('download');
	// Pressed again meanwhile: still one test.
	void test.run();
	await run;
	expect(asked).toEqual([`GET /api/speed/${SPEED_STEPS[0]}`, `POST /api/speed ${SPEED_STEPS[0]}`]);
	// 100 KB in 450 ms at best, which is 1.8 Mbps; a busy machine takes longer.
	for (const speed of [test.download, test.upload]) {
		expect(speed).toBeGreaterThan(0);
		expect(speed).toBeLessThanOrEqual(1.8);
	}
	expect(test.running).toBeUndefined();
});

it('says when it could not finish, and shows no speed', async () => {
	vi.spyOn(window, 'fetch').mockResolvedValue(new Response('', { status: 429 }));
	const test = new SpeedTest();
	await test.run();
	expect(test).toMatchObject({ failed: true, download: undefined, running: undefined });
});
