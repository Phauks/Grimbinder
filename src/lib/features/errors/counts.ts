import { buildInfo } from '#lib/build-info.ts';
import { fetchWithTimeout } from '#lib/ui/fetch.ts';
import type { AppError } from './app-error.ts';
import { countsSwitch } from './counts-switch.svelte.ts';
import {
	COUNTS_API,
	placeOf,
	type AppCount,
	type CountKind
} from '#lib/core/protocol/errors/counts-protocol.ts';
import { resolveBuiltStack } from './source-stack.ts';

/**
 * Adds one to the server's anonymous counts (counts-protocol.ts): a game started or joined, or
 * an error. Offline, nothing is counted and nothing is kept to send later. A browser driven by a
 * program counts nothing: our own checks of the live site were 72 of its first 75 counts
 * (2026-12-23). Never throws and never logs, since a count that fails must not become an error
 * to count.
 */
async function send(count: Omit<AppCount, 'build'>): Promise<void> {
	// The development server and unit tests have no Worker to count.
	if (!countsSwitch.on || import.meta.env.DEV) return;
	const { onLine, webdriver } = globalThis.navigator ?? {};
	if (onLine === false || webdriver) return;
	try {
		await fetchWithTimeout(COUNTS_API, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ ...count, build: buildInfo.commit.slice(0, 7) }),
			// The session cookie stays behind: a count is nobody's.
			credentials: 'omit',
			keepalive: true
		});
	} catch {
		// Lost, as the counts are only ever about right.
	}
}

export function countGame(kind: Exclude<CountKind, 'error'>): void {
	void send({ kind });
}

/** Problems counted since the app opened, so one that repeats counts once. */
const counted = new Set<string>();

/** Counts a logged problem by its kind and the line it came from, never its message. */
export async function countError({ key, area, name, stack, handled }: AppError): Promise<void> {
	if (counted.has(key)) return;
	counted.add(key);
	const place = placeOf(stack && (await resolveBuiltStack(stack)));
	await send({ kind: 'error', error: { area, name, place, handled } });
}
