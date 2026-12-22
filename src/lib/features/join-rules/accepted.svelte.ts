/**
 * The rules this phone accepted for each room it joined (core/join-rules). Their time goes with
 * the room's hello, so a listed room with rules lets the newcomer in; their words stay on the
 * device with the room, as accepted, so the room's chat always shows them (Trevor, 2026-12-22:
 * "I want users to always be able to see the rules of conduct they accepted for the individual
 * room"). A room this phone leaves, or finds closed, takes its rules with it.
 */
import { untrack } from 'svelte';
import { parseJoinRules, type JoinRules } from '#lib/core/join-rules/join-rules.ts';
import { normaliseRoomCode } from '#lib/core/sync/room-code.ts';
import { MAX_RECENT_ROOMS } from '#lib/features/room/recent-rooms.ts';
import { readParsed, writeStored } from '#lib/ui/stored.ts';

const KEY = 'grim-games:room-rules:v1';

interface Accepted {
	code: string;
	rules: JoinRules;
	/** When this phone accepted them, in ms since the epoch. */
	acceptedAt: number;
}

function parseAccepted(raw: unknown): Accepted[] {
	if (!Array.isArray(raw)) return [];
	return raw.flatMap((item: Partial<Record<keyof Accepted, unknown>> | null) => {
		const code = typeof item?.code === 'string' ? normaliseRoomCode(item.code) : null;
		const rules = parseJoinRules(item?.rules);
		const at = item?.acceptedAt;
		return code && rules && typeof at === 'number' && Number.isFinite(at)
			? [{ code, rules, acceptedAt: at }]
			: [];
	});
}

/** Newest first, as many as the rooms this phone remembers. */
let accepted = $state.raw<readonly Accepted[]>(readParsed(KEY, parseAccepted));

function keep(next: readonly Accepted[]): void {
	accepted = next.slice(0, MAX_RECENT_ROOMS);
	writeStored(KEY, accepted.length ? accepted : undefined);
}

export function acceptRoomRules(code: string, rules: JoinRules): void {
	untrack(() =>
		keep([{ code, rules, acceptedAt: Date.now() }, ...accepted.filter((a) => a.code !== code)])
	);
}

/** The rules this phone accepted for room `code`, and when. */
export function acceptedRoomRules(
	code: string
): { rules: JoinRules; acceptedAt: number } | undefined {
	return accepted.find((a) => a.code === code);
}

/** Untracked: the screen that forgets a room isn't run again by its rules. */
export function forgetRoomRules(code: string): void {
	untrack(() => {
		if (accepted.some((a) => a.code === code)) keep(accepted.filter((a) => a.code !== code));
	});
}
