import { expect, it } from 'vitest';
import { ADMIN_LOG_API, type AdminLog } from '../src/lib/core/protocol/admin/act-protocol.ts';
import {
	SITE_STATUS_API,
	type SiteProblems
} from '../src/lib/core/protocol/admin/site-status-protocol.ts';
import { MINUTE } from '../src/lib/core/status/status.ts';
import type { StatusEnv } from './status/index.ts';
import { ADMIN_EMAIL, signedIn, testEnv } from './testing/client.ts';

it('lets admins, and nobody else, say what happened in a problem', async () => {
	const { STATUS_BOOK } = testEnv as unknown as StatusEnv;
	const book = STATUS_BOOK.get(STATUS_BOOK.idFromName('all'));
	const began = Date.now() - 10 * MINUTE;
	for (const n of [0, 1]) await book.add({ at: began + n * MINUTE, failed: ['rooms'] });

	const change = { problem: began, title: 'Rooms fell over', note: 'We restarted them.' };
	const player = await signedIn('no-admin@example.com');
	expect((await player.post(SITE_STATUS_API, change)).status).toBe(404);

	const admin = await signedIn(ADMIN_EMAIL);
	const problems = async (body: unknown) =>
		((await (await admin.post(SITE_STATUS_API, body)).json()) as SiteProblems).problems;
	expect(await problems({})).toMatchObject([{ from: began }]);
	const [written] = await problems(change);
	expect(written).toMatchObject({ title: change.title, notes: [{ text: change.note }] });
	expect((await admin.post(SITE_STATUS_API, { ...change, problem: 5 })).status).toBe(404);
	expect((await admin.post(SITE_STATUS_API, { problem: began, note: ' ' })).status).toBe(400);
	expect((await problems({ problem: began, remove: written.notes![0].at }))[0].notes).toEqual([]);

	const { lines } = (await (await admin.post(ADMIN_LOG_API)).json()) as AdminLog;
	expect(lines.map(({ action, reason }) => [action, reason])).toContainEqual([
		'status-page',
		change.note
	]);
});
