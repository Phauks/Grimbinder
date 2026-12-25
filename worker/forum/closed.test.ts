import { expect, it, vi } from 'vitest';
import { FORUM_LIST_API } from '../../src/lib/core/forum/forum.ts';
import { ADMIN_EMAIL, signedIn } from '../testing/client.ts';

vi.mock(import('../../src/lib/core/forum/forum.ts'), async (original) => ({
	...(await original()),
	FORUM_OPEN: false
}));

it('answers only admins while it is closed', async () => {
	const ann = await signedIn('ann@example.com', 'ann');
	await ann.put('/api/account/adult', { adult: true });
	expect((await ann.post(FORUM_LIST_API, { page: 1 })).status).toBe(404);
	const admin = await signedIn(ADMIN_EMAIL, 'boss');
	await admin.put('/api/account/adult', { adult: true });
	expect((await admin.post(FORUM_LIST_API, { page: 1 })).status).toBe(200);
});
