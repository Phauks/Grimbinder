/** What the Friends page's "Waiting for you" card lists (Trevor, 2026-12-22: layout A). */
import type { InboxScript } from '#lib/core/protocol/friends/friend-scripts-protocol.ts';
import type {
	FriendAccount,
	FriendInvite,
	FriendsResponse
} from '#lib/core/protocol/friends/friends-protocol.ts';

/** One thing waiting for an answer, from the friend (or asker) it came from. */
export type WaitingItem = { key: string; from: FriendAccount } & (
	| { kind: 'invite'; invite: FriendInvite }
	| { kind: 'request' }
	| { kind: 'script'; script: InboxScript }
);

/**
 * Game invites first, since a game won't wait, then friend requests, then scripts friends
 * sent, each in the order the Worker gave.
 */
export function waitingItems(
	friends: Pick<FriendsResponse, 'incoming' | 'invites'> | undefined,
	inbox: readonly InboxScript[] | undefined
): WaitingItem[] {
	return [
		...(friends?.invites ?? []).map((invite) => ({
			kind: 'invite' as const,
			key: `invite:${invite.id}`,
			from: invite.from,
			invite
		})),
		...(friends?.incoming ?? []).map((from) => ({
			kind: 'request' as const,
			key: `request:${from.id}`,
			from
		})),
		...(inbox ?? []).map((script) => ({
			kind: 'script' as const,
			key: `script:${script.id}`,
			from: script.from,
			script
		}))
	];
}
