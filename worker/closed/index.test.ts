import { expect, it } from 'vitest';
import { APP_NAME } from '../../src/lib/core/brand.ts';
import {
	MAINTENANCE_HEADER,
	readMaintenance,
	tellsMaintenance
} from '../../src/lib/core/maintenance/maintenance.ts';
import closed from './index.ts';

const ask = (path: string) =>
	closed.fetch(new Request(`https://example.com${path}`) as Parameters<typeof closed.fetch>[0]);

it('gives everyone the page, at any address', async () => {
	for (const path of ['/', '/join/123456', '/service-worker.js']) {
		const answer = ask(path);
		expect(answer.status).toBe(503);
		expect(answer.headers.get('Content-Type')).toContain('text/html');
		const page = await answer.text();
		expect(page).toContain(APP_NAME);
		expect(page).toContain("We're down for maintenance");
	}
});

it('tells an app already on a device as its own server would', () => {
	const { status, headers } = ask('/api/auth/session');
	expect([status, tellsMaintenance(headers)]).toEqual([503, true]);
	expect(readMaintenance(headers.get(MAINTENANCE_HEADER))).toMatchObject({
		startsIn: 0,
		games: 'finish'
	});
});
