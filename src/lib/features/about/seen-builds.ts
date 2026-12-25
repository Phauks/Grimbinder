/**
 * The build this device runs and the one it ran before, so the Changelog can mark what the last
 * update brought (Trevor, 2026-12-25: "you can also denote since last update?"). A record in
 * another format reads as none.
 */
import { readStored, writeStored } from '#lib/ui/stored.ts';

const KEY = 'grim-games:builds:v1';

export interface SeenBuilds {
	/** The full commit of the build that ran last. */
	current: string;
	/** The one before it; absent until the device has updated once. */
	previous?: string;
}

/** The record once `commit` is the build running. */
export function seenBuilds(stored: unknown, commit: string): SeenBuilds {
	const { current, previous } = (stored ?? {}) as Partial<Record<keyof SeenBuilds, unknown>>;
	if (typeof current !== 'string') return { current: commit };
	if (current !== commit) return { current: commit, previous: current };
	return typeof previous === 'string' ? { current, previous } : { current };
}

/** Notes that this build is running; called as the app opens. */
export function recordBuild(commit: string): void {
	writeStored(KEY, seenBuilds(readStored(KEY), commit));
}

/** The build the last update replaced, whether or not this one is noted yet. */
export function previousBuild(commit: string): string | undefined {
	return seenBuilds(readStored(KEY), commit).previous;
}
