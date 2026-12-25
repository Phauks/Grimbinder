/**
 * How an achievement's card arrives as it is unlocked (Trevor, 2026-12-24: "Create animation set
 * for unlocking achievements"). The app draws them (features/achievements/UnlockCard.svelte).
 */
export const UNLOCK_MOTIONS = ['coin', 'doors', 'eclipse', 'dealt', 'brand', 'sparks'] as const;
export type UnlockMotion = (typeof UNLOCK_MOTIONS)[number];
/** One of them each time, or a different one every time. */
export type UnlockChoice = UnlockMotion | 'random';

/** The choice stored or synced; none when it isn't one. */
export const parseUnlockChoice = (raw: unknown): UnlockChoice | undefined =>
	raw === 'random' ? raw : UNLOCK_MOTIONS.find((motion) => motion === raw);

/** The one to play; at random, never the one that played `last`. */
export function motionFor(
	choice: UnlockChoice = 'random',
	last?: UnlockMotion,
	random: () => number = Math.random
): UnlockMotion {
	if (choice !== 'random') return choice;
	const others = UNLOCK_MOTIONS.filter((motion) => motion !== last);
	return others[Math.floor(random() * others.length)];
}
