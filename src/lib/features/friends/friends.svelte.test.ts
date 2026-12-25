/**
 * The friends list while answers cross: a list asked for before a change can arrive after it.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import * as api from '#lib/features/account/account-api.ts';
import { account } from '#lib/features/account/account.svelte.ts';
import type { FriendsResponse } from '#lib/core/protocol/friends/friends-protocol.ts';
import { friends } from './friends.svelte.ts';

vi.mock('#lib/features/account/signed-in.ts', () => ({}));
vi.mock('#lib/features/account/account-api.ts', { spy: true });

const ann = { id: 'ann', username: 'ann', icon: null, at: 0 };
const none: FriendsResponse = {
	friends: [],
	incoming: [],
	outgoing: [],
	blocked: [],
	findable: true
};
const asked: FriendsResponse = { ...none, outgoing: [ann] };

/** The lists asked for and not answered yet, oldest first. */
let lists: PromiseWithResolvers<FriendsResponse>[];
/** What a change answers. */
let changed: unknown;

type Session = Parameters<typeof account.signedIn>[0];

beforeEach(async () => {
	lists = [];
	vi.mocked(api.call).mockImplementation(((_path: string, method = 'GET') => {
		if (method !== 'GET') return Promise.resolve(changed);
		const list = Promise.withResolvers<FriendsResponse>();
		lists.push(list);
		return list.promise;
	}) as typeof api.call);
	account.signedIn({} as Session);
	account.signedIn({ user: { id: crypto.randomUUID() } } as Session);
	for (const list of lists.splice(0)) list.resolve(none);
	await vi.waitFor(() => expect(friends.data).toEqual(none));
});
afterEach(() => vi.restoreAllMocks());

it('keeps a sent request when an older list arrives after it', async () => {
	const loading = friends.load();
	changed = { ok: true, outcome: 'sent', friends: asked };
	await friends.request('ann');
	lists[0]!.resolve(none);
	await loading;
	expect(friends.data).toEqual(asked);
});

it('keeps an accepted friend when an older list arrives after it', async () => {
	const loading = friends.load();
	changed = { ...none, friends: [ann] };
	await friends.act('accept', 'ann');
	lists[0]!.resolve({ ...none, incoming: [ann] });
	await loading;
	expect(friends.data?.friends).toEqual([ann]);
});

it('says nothing about an older list that failed after a change', async () => {
	const loading = friends.load();
	changed = { ok: true, outcome: 'sent', friends: asked };
	await friends.request('ann');
	lists[0]!.reject(new api.AccountApiError('offline', 0));
	await loading;
	expect(friends.error).toBe('');
	expect(friends.data).toEqual(asked);
});

it('shows a list asked for after the change', async () => {
	changed = { ok: true, outcome: 'sent', friends: asked };
	await friends.request('ann');
	const loading = friends.load();
	lists[0]!.resolve(none);
	await loading;
	expect(friends.data).toEqual(none);
});
