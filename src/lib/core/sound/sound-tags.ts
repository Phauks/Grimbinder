/**
 * What a recording may hold that someone would rather not hear (Trevor, 2026-12-24: "make it so
 * songs can be tagged and you can choose not to have those tags"). A fixed list, so one choice
 * skips them in every pack.
 */
export const SOUND_TAGS = [
	'heartbeat',
	'voices',
	'screams',
	'sirens',
	'thunder',
	'gunshots',
	'sudden',
	'animals'
] as const;
export type SoundTag = (typeof SOUND_TAGS)[number];

/** The tags in a list that the app knows, each once, in the list's order. */
export function parseSoundTags(value: unknown): SoundTag[] {
	return Array.isArray(value) ? SOUND_TAGS.filter((tag) => value.includes(tag)) : [];
}

/** Whether a recording with these tags is one to skip. */
export function skipsSound(
	tags: readonly SoundTag[] | undefined,
	skipped: readonly SoundTag[]
): boolean {
	return !!tags?.some((tag) => skipped.includes(tag));
}
