/**
 * A Workshop item's version numbers, which say who needs an update (Trevor, 2026-12-24: "tied to
 * functionality"; mockups-15): the first number goes up when everyone in the game needs it, the
 * second when only the Storyteller does, the third for a fix nobody has to have. One whole number
 * holds all three, 2.4.1 as 2004001, so versions still compare, sort and store as numbers.
 */

/** Who needs a new version. */
export const VERSION_UPDATES = ['everyone', 'storyteller', 'fix'] as const;
export type VersionUpdate = (typeof VERSION_UPDATES)[number];

/** How much each part of the number counts for. */
const PART: Readonly<Record<VersionUpdate, number>> = {
	everyone: 1_000_000,
	storyteller: 1000,
	fix: 1
};

/** An item's first version: 1.0. */
export const FIRST_VERSION = PART.everyone;

/** The version after `version` that `update` need. */
export function nextVersion(version: number, update: VersionUpdate): number {
	const part = PART[update];
	return (Math.floor(version / part) + 1) * part;
}

/** Who a version was for, from its number. */
export function updateOf(version: number): VersionUpdate {
	return VERSION_UPDATES.find((update) => version % PART[update] === 0) ?? 'fix';
}

/** "3.0", or "2.4.1" for a fix. A bare count, from before numbers had parts, stays as it was. */
export function versionLabel(version: number): string {
	if (version < PART.storyteller) return String(version);
	const first = Math.floor(version / PART.everyone);
	const second = Math.floor(version / PART.storyteller) % 1000;
	const third = version % PART.storyteller;
	return third ? `${first}.${second}.${third}` : `${first}.${second}`;
}

/** Whether a player who has version `have` may join a game that plays `plays` with it. */
export const playsWith = (have: number, plays: number): boolean =>
	Math.floor(have / PART.everyone) >= Math.floor(plays / PART.everyone);

/** Reads who needs a publish's new version; everyone, when it doesn't say. */
export function readUpdate(value: unknown): VersionUpdate | undefined {
	return value === undefined ? 'everyone' : VERSION_UPDATES.find((update) => update === value);
}
