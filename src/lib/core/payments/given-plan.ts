/**
 * Pro given free to someone who contributes (Trevor, 2026-12-23: "reward community members or
 * certain groups of members for contributing with free access"). Kept with the account and apart
 * from anything it pays for, so it holds while payments are off and ends by itself. A group is
 * everyone given it for the same `reason`.
 */
export interface GivenPlan {
	/** When it ends by itself; null for good. */
	until: number | null;
	/** What it thanks them for, in an admin's words to them, such as "Testing". */
	reason: string;
	at: number;
	/** The name of the player group whose license it is; absent when it was given to the person. */
	group?: string;
	/**
	 * The friend who bought it for them (gifts.ts), with no `reason`: their account id where it is
	 * kept, their username once sent out (worker/account/gift-names.ts), '' once they are gone.
	 */
	from?: string;
	/** With `from` '': they supported the app once (support.ts), so nobody gave it to them. */
	support?: true;
	/** It is theirs while they are on `from`'s plan (shared-plan.ts), rather than a gift. */
	shared?: true;
	/** It came from a code (core/promo): `reason` is the code's name, sent only to admins. */
	fromCode?: true;
}

/** A friend's gift that starts once the account has no other Pro (gifts.ts). */
export interface WaitingGift {
	from: string;
	/** As in `GivenPlan`. */
	support?: true;
	months: number;
}

/** The most licenses one player group can have (Trevor, 2026-12-24: "limit number of free licenses"). */
export const MAX_GROUP_LICENSES = 50;

/** Licenses given to a player group, which its owner hands out to members (worker/friends/licenses.ts). */
export interface GroupLicenses {
	count: number;
	until: number | null;
	reason: string;
	at: number;
}
/** With the accounts that hold one. */
export interface HeldLicenses extends GroupLicenses {
	holders: string[];
}

/** How long Pro can be given for, in days; null is for good. */
export const GIVEN_DAYS = [30, 90, 365, null] as const;
export type GivenDays = (typeof GIVEN_DAYS)[number];

const DAY_MS = 24 * 60 * 60 * 1000;

/** When Pro given at `now` ends: with a day, so all who are given it that day end together. */
export const givenUntil = (days: GivenDays, now: number): number | null =>
	days === null ? null : Math.ceil(now / DAY_MS + days) * DAY_MS;

export const givenNow = (given: GivenPlan | undefined, now: number): boolean =>
	given !== undefined && (given.until === null || now < given.until);

/** Everyone given Pro for the same thing. */
export interface GivenGroup<T> {
	reason: string;
	people: T[];
	/** When it ends for all of them; undefined when they differ. */
	until: number | null | undefined;
}

/**
 * The accounts given Pro themselves by what it thanks them for, in reading order. Those with a
 * player group's license are listed with their group, and a friend's gift is between friends.
 */
export function givenGroups<T extends { given?: GivenPlan }>(
	people: readonly T[]
): GivenGroup<T>[] {
	const groups = new Map<string, GivenGroup<T>>();
	for (const person of people) {
		if (!person.given || person.given.group || person.given.from !== undefined) continue;
		const { reason, until } = person.given;
		const group = groups.get(reason);
		if (!group) groups.set(reason, { reason, people: [person], until });
		else {
			group.people.push(person);
			if (group.until !== until) group.until = undefined;
		}
	}
	return [...groups.values()].sort((a, b) => a.reason.localeCompare(b.reason));
}
