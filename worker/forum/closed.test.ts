import { expect, it } from 'vitest';
import { FORUM_LIST_API, FORUM_OPEN } from '../../src/lib/core/forum/forum.ts';
import { ADMIN_EMAIL, signedIn } from '../testing/client.ts';

it.skipIf(FORUM_OPEN)('answers only admins until it opens', async () => {
	const ann = await signedIn('ann@example.com', 'ann');
	expect((await ann.post(FORUM_LIST_API, { page: 1 })).status).toBe(404);
	const admin = await signedIn(ADMIN_EMAIL, 'boss');
	await admin.put('/api/account/adult', { adult: true });
	expect((await admin.post(FORUM_LIST_API, { page: 1 })).status).toBe(200);
});
