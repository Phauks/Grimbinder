/**
 * What this device's push subscription is for to the other accounts on it (push-uses.ts). Loaded
 * when a use ends or an account is signed out of, as every screen loads push-uses.ts.
 */
import { inPlaceOf, otherPlacesOf, readAt, writeAt } from '#lib/ui/storage-places.ts';
import { ACCOUNT_USES, parsePushUses, USES_KEY, type PushUse } from './push-uses.ts';

const usesAt = (key: string): PushUse[] => parsePushUses(readAt(key), false);

/** Whether another account on this device still wants its notifications. */
export function wantedByAnother(): boolean {
	return otherPlacesOf(USES_KEY).some((key) => usesAt(key).length > 0);
}

function endAt(key: string): void {
	writeAt(
		key,
		usesAt(key).filter((use) => !ACCOUNT_USES.includes(use))
	);
}

/** Signed out of `userId` here: its notifications no longer hold the subscription. */
export const signedOutOf = (userId: string): void => endAt(inPlaceOf(userId, USES_KEY));
