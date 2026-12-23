/**
 * A synced list whose code loads only once someone is signed in: every page registers its kind,
 * so the account sends it and the first sign-in sheet counts it, and the list's own stores
 * and readers come after (opening speed, Trevor 2026-12-22).
 */
import { PHONE_FRAME_PREFIX } from '#lib/ui/phone-frame.ts';
import type { DocKind } from '../account-protocol.ts';
import { firstSignIn } from '../first-sign-in.svelte.ts';
import { account } from '../account.svelte.ts';
import type { ConflictRules } from './outbox.ts';
import { accountSync } from './sync.svelte.ts';

/** What the sheet and the account ask of a list; `SyncedList` without what it holds. */
interface LoadedList {
	offerCount(): number;
	upload(): void;
	skip(): void;
}

const loads: (() => Promise<LoadedList>)[] = [];

/** The Test room's phone frames are pretend players, who share one real person's account. */
const inPhoneFrame = () =>
	typeof window !== 'undefined' && window.name.startsWith(PHONE_FRAME_PREFIX);

export function lazyList(
	kind: DocKind,
	conflict: ConflictRules,
	load: () => Promise<LoadedList>
): void {
	if (inPhoneFrame()) return;
	accountSync.register(kind, conflict);
	loads.push(load);
	firstSignIn.register(kind, {
		count: async () => (await load()).offerCount(),
		upload: async () => (await load()).upload(),
		skip: async () => (await load()).skip()
	});
}

/** Loads every list, so changes made here are heard. */
export async function loadLists(): Promise<void> {
	// A list that can't load now (offline, never cached) follows from the next page load.
	await Promise.allSettled(loads.map((load) => load()));
}

account.onChange((user) => {
	if (user) void loadLists();
});
