/**
 * The signed-in account's friends (plan F1), loaded from `worker/friends/routes.ts` when
 * someone signs in and whenever the Friends page opens. Signed out, there is nothing.
 */
import type { ProfileLook } from '#lib/core/profile/look.ts';
import { reportError } from '#lib/features/errors/report.svelte.ts';
import { AccountApiError, call } from '#lib/features/account/account-api.ts';
import { account } from '#lib/features/account/account.svelte.ts';
import { readStored } from '#lib/ui/stored.ts';
import {
	FRIEND_ASK_API,
	type AskRequest,
	type AskResponse,
	friendActionApi,
	FRIEND_INVITE_API,
	FRIEND_INVITE_DISMISS_API,
	FRIEND_PRESENCE_API,
	FRIEND_ROOM_API,
	FRIEND_RECENT_API,
	FRIEND_REQUESTS_API,
	FRIEND_SEAT_API,
	FRIEND_SETTINGS_API,
	FRIENDS_API,
	type FriendAction,
	type FriendsResponse,
	type FriendTarget,
	type InviteRequest,
	type InviteResponse,
	type RequestResponse,
	type SeatFriendResponse,
	type WaitingCounts
} from '#lib/core/protocol/friends/friends-protocol.ts';

let data = $state.raw<FriendsResponse | undefined>(undefined);
let error = $state('');
/** Bumped when the account changes, so an answer for the previous one is dropped. */
let generation = 0;

/** Bumped by every change made here, so a list asked for before one never replaces its answer. */
let changes = 0;

/** What a change answered: the newest list there is. */
function changed(next: FriendsResponse): void {
	changes++;
	data = next;
	error = '';
}

async function update(ask: () => Promise<FriendsResponse>, isChange = true): Promise<void> {
	const started = generation;
	const before = changes;
	const late = () => started !== generation || (!isChange && before !== changes);
	try {
		const next = await ask();
		if (late()) return;
		if (isChange) return changed(next);
		data = next;
		error = '';
	} catch (e) {
		if (late()) return;
		error = e instanceof Error ? e.message : String(e);
		if (!(e instanceof AccountApiError)) reportError(e, { area: 'friends', notify: false });
		throw e;
	}
}

export const friends = {
	/** Undefined until loaded, and while signed out. */
	get data(): FriendsResponse | undefined {
		return data;
	},
	/** Why the last load or change failed; empty when it worked. */
	get error(): string {
		return error;
	},
	/** How a friend looks (Trevor, 2026-12-22); undefined for anyone who isn't one. */
	look(id: string): ProfileLook | undefined {
		return data?.looks?.[id];
	},
	/** Requests, invites and sent scripts waiting for this account's answer (plan F1, F4, F9). */
	get waiting(): number {
		return (
			(data?.incoming.length ?? 0) + (data?.invites?.length ?? 0) + (data?.counts?.scripts ?? 0)
		);
	},
	/** Requests to join waiting in the groups this account owns (plan M119). */
	get groupRequests(): number {
		return data?.counts?.groupRequests ?? 0;
	},
	/** What a list loaded on its own page says is waiting, so the menu's counts follow it. */
	count(counts: Partial<WaitingCounts>): void {
		if (data)
			data = { ...data, counts: { scripts: 0, groupRequests: 0, ...data.counts, ...counts } };
	},
	load(): Promise<void> {
		if (account.status !== 'signed-in') return Promise.resolve();
		return update(() => call<FriendsResponse>(FRIENDS_API), false).catch(() => {});
	},
	/** Asks the account with this username; the answer says whether it worked. */
	async request(username: string): Promise<RequestResponse> {
		const started = generation;
		const answer = await call<RequestResponse>(FRIEND_REQUESTS_API, 'POST', { username });
		if (answer.ok && started === generation) changed(answer.friends);
		return answer;
	},
	/**
	 * The player in a live room's seat (plan F2), or someone on Recent players (F3): whether
	 * they can be added, or, with `send`, asks them, or, with `block`, blocks them. The Friends
	 * page reloads after either.
	 */
	async seat(
		request: FriendTarget & { send?: boolean; block?: boolean }
	): Promise<SeatFriendResponse> {
		const api = 'recent' in request ? FRIEND_RECENT_API : FRIEND_SEAT_API;
		const answer = await call<SeatFriendResponse>(api, 'POST', request);
		if ((request.send || request.block) && !answer.refused) void friends.load();
		return answer;
	},
	act(action: FriendAction, id: string): Promise<void> {
		return update(() => call<FriendsResponse>(friendActionApi(action), 'POST', { id }));
	},
	/** Blocks the account with this username, from its profile. */
	block(username: string): Promise<void> {
		return update(() => call<FriendsResponse>(friendActionApi('block'), 'POST', { username }));
	},
	/**
	 * Which friends are already in the room this account runs, or, with `id`, invites that
	 * friend to it (plan F4).
	 */
	invite(request: InviteRequest): Promise<InviteResponse> {
		return call<InviteResponse>(FRIEND_INVITE_API, 'POST', request);
	},
	/** Asks friends and groups for more players for the room this account runs (plan M242). */
	ask(request: AskRequest): Promise<AskResponse> {
		return call<AskResponse>(FRIEND_ASK_API, 'POST', request);
	},
	/** Declines an invite; it goes from the list at once. */
	async dismissInvite(id: number): Promise<void> {
		await call(FRIEND_INVITE_DISMISS_API, 'POST', { id });
		if (data) changed({ ...data, invites: data.invites?.filter((invite) => invite.id !== id) });
	},
	/** Shows friends this account's presence, or hides it (plan F5). */
	setShowPresence(show: boolean): Promise<void> {
		return update(() => call<FriendsResponse>(FRIEND_PRESENCE_API, 'PUT', { show }));
	},
	/**
	 * Whether friends may join the room this account runs without an invite (plan F5); with
	 * `open`, sets it.
	 */
	async friendRoom(code: string, open?: boolean): Promise<boolean> {
		const body = open === undefined ? { code } : { code, open };
		return (await call<{ open: boolean }>(FRIEND_ROOM_API, 'POST', body)).open;
	},
	setFindable(findable: boolean): Promise<void> {
		return update(() => call<FriendsResponse>(FRIEND_SETTINGS_API, 'PUT', { findable }));
	}
};

// Invites arrive when the app opens or comes back to the front (plan F4), and as a
// notification with the app closed once that is turned on (plan F8, invite-push.svelte.ts).
if (typeof document !== 'undefined') {
	document.addEventListener('visibilitychange', () => {
		if (document.visibilityState === 'visible') void friends.load();
	});
}

let signedIn: string | undefined;
account.onChange((user) => {
	if (signedIn && !user) {
		void import('./invite-push.svelte.ts')
			.then((push) => push.releaseAccountPush())
			.catch((e: unknown) => reportError(e, { area: 'friends', notify: false }));
	}
	signedIn = user?.id;
	generation++;
	data = undefined;
	error = '';
	if (user) void friends.load();
	// Loading it asks the account about this device, which ties the notifications it has here to
	// this sign-in, so they end with it (worker/friends/push-devices.ts). Only on a device that
	// has had some turned on.
	if (user && readStored('grim-games:push-uses')) {
		void import('./invite-push.svelte.ts').catch((e: unknown) =>
			reportError(e, { area: 'friends', notify: false })
		);
	}
});
