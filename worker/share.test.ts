import { runDurableObjectAlarm } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';
import {
	sharedRecap,
	type CreatedRecap
} from '../src/lib/core/protocol/history/recap-share-api.ts';
import type { CreatedShare } from '../src/lib/core/protocol/scripts/share-codes-api.ts';
import { localShare } from './share.ts';
import { Device, testEnv } from './testing/client.ts';

/** Deletes what is at `path` with this key, as the sharing device does. */
const remove = (path: string, key: string) =>
	new Device().fetch(path, { method: 'DELETE', headers: { 'X-Delete-Key': key } });

async function share(script: unknown): Promise<CreatedShare> {
	const answer = await new Device().post('/api/share', script);
	expect(answer.status).toBe(201);
	return answer.json();
}

describe('a shared script', () => {
	it('opens for anyone with its code, until its sharer deletes it', async () => {
		const { code, deleteKey } = await share([{ id: '_meta', name: 'Mine' }, 'imp']);
		const path = `/api/share/${code}`;
		const opened = await new Device().get(path);
		expect(await opened.json()).toEqual({ json: [{ id: '_meta', name: 'Mine' }, 'imp'] });

		expect((await remove(path, 'not-the-key')).status).toBe(404);
		expect((await new Device().delete(path)).status).toBe(404);
		expect((await new Device().get(path)).status).toBe(200);
		expect((await remove(path, deleteKey)).status).toBe(204);
		expect((await new Device().get(path)).status).toBe(404);
	});

	it('goes when its time is up', async () => {
		const { code } = await share(['imp']);
		expect(await runDurableObjectAlarm(localShare(testEnv, code))).toBe(true);
		expect((await new Device().get(`/api/share/${code}`)).status).toBe(404);
	});

	it('never replaces one already under its code', async () => {
		const { code } = await share(['imp']);
		expect(await localShare(testEnv, code).create('["pukka"]', 'x')).toBe(false);
		expect(await (await new Device().get(`/api/share/${code}`)).json()).toEqual({ json: ['imp'] });
	});

	it('must be a script of a sensible size', async () => {
		const device = new Device();
		for (const body of [{}, [], 'imp', Array(401).fill('imp')]) {
			expect((await device.post('/api/share', body)).status).toBe(400);
		}
		expect((await device.post('/api/share', ['x'.repeat(3_000_000)])).status).toBe(400);
	});

	it("can't be found by trying many codes from one address", async () => {
		const device = new Device();
		const answers: number[] = [];
		for (let i = 0; i < 100 && answers.at(-1) !== 429; i++) {
			answers.push((await device.get(`/api/share/${String(100000 + i)}`)).status);
		}
		expect(answers.at(-1)).toBe(429);
	});
});

describe('a shared recap', () => {
	const recap = sharedRecap(
		{
			title: 'Friday',
			played: '1 December',
			result: 'Good won',
			days: 3,
			seats: [{ seatId: 's1', number: 1, name: 'Ann', dead: false }],
			log: [],
			notes: []
		},
		{ log: false, image: false, notes: false }
	);

	it('opens by its link, and only its sharer deletes it', async () => {
		const answer = await new Device().post('/api/recap', recap);
		expect(answer.status).toBe(201);
		const { id, deleteKey } = (await answer.json()) as CreatedRecap;
		const path = `/api/recap/${id}`;
		expect(await (await new Device().get(path)).json()).toEqual(recap);
		expect((await remove(path, 'not-the-key')).status).toBe(404);
		expect((await remove(path, deleteKey)).status).toBe(204);
		expect((await new Device().get(path)).status).toBe(404);
	});

	it('goes when its time is up', async () => {
		const { id } = (await (await new Device().post('/api/recap', recap)).json()) as CreatedRecap;
		const { RECAPS } = testEnv;
		expect(await runDurableObjectAlarm(RECAPS.get(RECAPS.idFromName(id)))).toBe(true);
		expect((await new Device().get(`/api/recap/${id}`)).status).toBe(404);
	});
});
