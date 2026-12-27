import { env as testEnv, runDurableObjectAlarm, runInDurableObject } from 'cloudflare:test';
import { expect, it } from 'vitest';
import { SITE_URL } from '../src/lib/core/brand.ts';
import { sha256Hex } from '../src/lib/core/codes/hash.ts';
import { APP_LINE_PATH, APP_PUSH_MARK, parsePushAddress } from '../src/lib/core/sync/web-push.ts';
import { handleAppLine, type AppLineEnv } from './app-line.ts';
import { pushToPhones, type PushEnv } from './push.ts';

const env = { ...(testEnv as unknown as AppLineEnv & PushEnv), OTHER_SITES: undefined };

async function app(secret: string) {
	const id = await sha256Hex(secret);
	const url = new URL(SITE_URL + APP_LINE_PATH + id);
	const ask = (said: string, upgrade = 'websocket') =>
		handleAppLine(
			new Request(url, { headers: { Upgrade: upgrade, Authorization: `Bearer ${said}` } }),
			env,
			url
		);
	const open = async () => {
		const socket = (await ask(secret))!.webSocket!;
		const heard: { id: number; news: { title: string; to?: string } }[] = [];
		socket.accept();
		socket.addEventListener('message', ({ data }) => void heard.push(JSON.parse(data as string)));
		return { socket, heard };
	};
	const address = parsePushAddress({ endpoint: url.href + APP_PUSH_MARK })!;
	const push = (code: string) =>
		pushToPhones(env, [['me', address, 'dana']], { type: 'call-town', code });
	const line = env.APP_LINES.get(env.APP_LINES.idFromName(id));
	return { ask, open, push, line };
}
const settled = () => new Promise((done) => setTimeout(done, 50));

it('opens a line only for the app that has its secret', async () => {
	const { ask } = await app('mine');
	expect((await ask('yours'))!.status).toBe(403);
	expect((await ask('mine', ''))!.status).toBe(426);
	expect((await ask('mine'))!.status).toBe(101);
});

it('tells an app that runs, and keeps the news until it was shown', async () => {
	const { open, push } = await app('runs');
	const first = await open();
	expect(await push('ABC')).toEqual([]);
	await settled();
	expect(first.heard).toMatchObject([{ id: 1, news: { title: expect.any(String), to: 'dana' } }]);
	first.socket.close();
	const again = await open();
	await settled();
	expect(again.heard).toHaveLength(1);
	again.socket.send('1');
	await settled();
	const last = await open();
	await settled();
	expect(last.heard).toEqual([]);
});

it('keeps only the newest with the same tag for an app that is closed', async () => {
	const { open, push } = await app('closed');
	(await open()).socket.close();
	await settled();
	await push('ABC');
	await push('DEF');
	const { heard } = await open();
	await settled();
	expect(heard.map(({ id }) => id)).toEqual([2]);
});

it('keeps news for a week at most, however long it may matter', async () => {
	const { open, line } = await app('week');
	(await open()).socket.close();
	await settled();
	const days = 24 * 60 * 60 * 1000;
	const from = Date.now();
	await line.tell('slow', {}, 30 * 24 * 60 * 60);
	await runInDurableObject(line, async (_, { storage }) => {
		const { news } = (await storage.get<{ news: { until: number }[] }>('kept'))!;
		expect(news).toHaveLength(1);
		expect(news[0].until - from).toBeLessThan(7 * days + 60_000);
		expect(news[0].until - from).toBeGreaterThan(6 * days);
	});
});

it('says an address is gone when its app never was, turned it off or stayed away', async () => {
	expect(await (await app('never')).push('ABC')).toEqual(['me']);
	const off = await app('off');
	(await off.open()).socket.send('off');
	await settled();
	expect(await off.push('ABC')).toEqual(['me']);

	const away = await app('away');
	(await away.open()).socket.close();
	await settled();
	await runInDurableObject(away.line, async (_, { storage }) => {
		await storage.put('kept', { seen: 0, next: 1, news: [] });
	});
	expect(await away.push('ABC')).toEqual(['me']);
	await runDurableObjectAlarm(away.line);
	await runInDurableObject(away.line, async (_, { storage }) =>
		expect((await storage.list()).size).toBe(0)
	);
});
