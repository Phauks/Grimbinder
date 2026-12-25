/**
 * When the app listens for new messages and rulings: once there is someone to write to, whichever
 * of the chats and the friends arrives first.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import * as api from '#lib/features/account/account-api.ts';
import { account } from '#lib/features/account/account.svelte.ts';
import { FRIENDS_API } from '#lib/core/protocol/friends/friends-protocol.ts';
import { MESSAGES_API } from '#lib/core/protocol/messages/messages-protocol.ts';
import { LiveMessages } from './live.ts';
import { messages } from './messages.svelte.ts';

vi.mock('#lib/features/account/signed-in.ts', () => ({}));
vi.mock('#lib/features/account/account-api.ts', { spy: true });

const ann = { id: 'ann', username: 'ann', icon: null, at: 0 };
const nobody = { friends: [], incoming: [], outgoing: [], blocked: [], findable: true };

type Session = Parameters<typeof account.signedIn>[0];

let friendsAnswer: PromiseWithResolvers<unknown>;
const start = vi.spyOn(LiveMessages.prototype, 'start');

beforeEach(async () => {
	start.mockReset();
	friendsAnswer = Promise.withResolvers();
	vi.mocked(api.call).mockImplementation(((path: string) => {
		if (path === MESSAGES_API) return Promise.resolve({ chats: [] });
		if (path === FRIENDS_API) return friendsAnswer.promise;
		return new Promise(() => {});
	}) as typeof api.call);
	account.signedIn({} as Session);
	account.signedIn({ user: { id: crypto.randomUUID() } } as Session);
	await vi.waitFor(() => expect(messages.chats).toEqual([]));
});
afterEach(() => {
	account.signedIn({} as Session);
	vi.mocked(api.call).mockReset();
});

it('listens when the friends arrive after the chats', async () => {
	expect(start).not.toHaveBeenCalled();
	friendsAnswer.resolve({ ...nobody, friends: [ann] });
	await vi.waitFor(() => expect(start).toHaveBeenCalled());
});

it('keeps no line open for someone with nobody to write to', async () => {
	friendsAnswer.resolve(nobody);
	await new Promise((done) => setTimeout(done, 50));
	expect(start).not.toHaveBeenCalled();
});
