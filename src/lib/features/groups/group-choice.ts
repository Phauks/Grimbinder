import type { FriendAccount } from '#lib/core/protocol/friends/friends-protocol.ts';
import { t } from '#lib/i18n/locale.svelte.ts';

/** What someone does to a group that asks first: leaving, deleting, or making a member its owner. */
export type GroupChoice =
	| { kind: 'leave' }
	| { kind: 'delete' }
	| { kind: 'handBack' }
	| { kind: 'owner'; person: FriendAccount };

export const accountName = (person: FriendAccount): string =>
	person.username ?? t('friends.noUsername');
