/**
 * The rules this phone accepted for each room it joined (core/join-rules), and whether it agreed
 * to the room being recorded or streamed (Trevor, 2026-12-24: "consent before joining") and was told
 * what a slow game keeps (core/sync/slow-game.ts). All go
 * with the room's hello, so a listed room that asks for them lets the newcomer in; the rules'
 * words stay on the device with the room, as accepted, so the room's chat always shows them
 * (Trevor, 2026-12-22: "I want users to always be able to see the rules of conduct they accepted
 * for the individual room"). A room this phone leaves, or finds closed, takes them with it.
 */
import { untrack } from 'svelte';
import { parseJoinRules, type JoinRules } from '#lib/core/join-rules/join-rules.ts';
import type { JoinTerms } from '#lib/core/sync/room.ts';
import { normaliseRoomCode } from '#lib/core/sync/room-code.ts';
import { agreesToSlow, type SlowTerms } from '#lib/core/sync/slow-game.ts';
import { MAX_RECENT_ROOMS, MAX_GOING_ROOMS } from '#lib/features/room/recent-rooms.ts';
import { readParsed, writeStored } from '#lib/ui/stored.ts';

const KEY = 'grim-games:room-rules:v1';

interface Accepted extends SlowTerms {
	code: string;
	rules?: JoinRules;
	/** It agreed to the room being recorded or streamed. */
	recorded?: true;
	/** When this phone accepted them, in ms since the epoch. */
	acceptedAt: number;
}

/** What a newcomer agrees to, without the room's name. */
export type AgreedTerms = Omit<JoinTerms, 'name'>;

function parseAccepted(raw: unknown): Accepted[] {
	if (!Array.isArray(raw)) return [];
	return raw.flatMap((item: Partial<Record<keyof Accepted, unknown>> | null) => {
		const code = typeof item?.code === 'string' ? normaliseRoomCode(item.code) : null;
		const rules = parseJoinRules(item?.rules);
		const recorded = item?.recorded === true;
		const at = item?.acceptedAt;
		const slow = item?.slow === true;
		if (!code || (!rules && !recorded && !slow) || typeof at !== 'number' || !Number.isFinite(at))
			return [];
		return [
			{
				code,
				...(rules && { rules }),
				...(recorded && { recorded }),
				...(slow && { slow }),
				...(item?.standIn === true && { standIn: true }),
				acceptedAt: at
			}
		];
	});
}

/** Newest first, as many as the rooms this phone remembers: slow games apart, as they last weeks. */
let accepted = $state.raw<readonly Accepted[]>(readParsed(KEY, parseAccepted));

function keep(next: readonly Accepted[]): void {
	const slow = next.filter((a) => a.slow).slice(0, MAX_GOING_ROOMS);
	accepted = [...slow, ...next.filter((a) => !a.slow).slice(0, MAX_RECENT_ROOMS)];
	writeStored(KEY, accepted.length ? accepted : undefined);
}

export function acceptRoomRules(
	code: string,
	{ rules, recorded, slow, standIn }: AgreedTerms
): void {
	untrack(() =>
		keep([
			{
				code,
				...(rules && { rules }),
				...(recorded && { recorded }),
				...(slow && { slow }),
				...(standIn && { standIn }),
				acceptedAt: Date.now()
			},
			...accepted.filter((a) => a.code !== code)
		])
	);
}

/** What this phone agreed to for room `code`, and when. */
export function acceptedRoomRules(
	code: string
): (AgreedTerms & { acceptedAt: number }) | undefined {
	return accepted.find((a) => a.code === code);
}

/**
 * Whether joining room `code` asks first: rules this phone hasn't accepted as they are now, or
 * being recorded or a slow game that it hasn't agreed to.
 */
export function termsToAgree(code: string, terms: AgreedTerms | undefined): boolean {
	if (!terms) return false;
	const kept = acceptedRoomRules(code);
	return (
		(terms.rules !== undefined && kept?.rules?.at !== terms.rules.at) ||
		(terms.recorded === true && !kept?.recorded) ||
		!agreesToSlow(terms, kept)
	);
}

/** Untracked: the screen that forgets a room isn't run again by its rules. */
export function forgetRoomRules(code: string): void {
	untrack(() => {
		if (accepted.some((a) => a.code === code)) keep(accepted.filter((a) => a.code !== code));
	});
}
