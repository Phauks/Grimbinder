/**
 * Keeps the keys of a call that a program on the Storyteller's computer carries
 * (core/sync/call-locks.ts) in line with who may hear and see whom, and tells each device its own.
 * The program is never told any of them.
 */
import { SCREEN } from '../src/lib/core/sync/room-voice-pulls.ts';
import { screenOf } from '../src/lib/core/sync/room-screens.ts';
import { toHex } from '../src/lib/core/codes/hash.ts';
import { keysFor, nextLocks } from '../src/lib/core/sync/call-locks.ts';
import {
	heardBy,
	type MediaKind,
	type VoiceMember,
	type VoiceState
} from '../src/lib/core/sync/room-voice.ts';
import {
	moderationAllows,
	type VoiceModeration
} from '../src/lib/core/sync/room-voice-moderation.ts';
import type { VoiceServerMessage } from '../src/lib/core/sync/room-voice-protocol.ts';
import type { PageListener } from './room-stream.ts';
import type { SfuState } from './room-voice-sync.ts';

const newKey = () => toHex(crypto.getRandomValues(new Uint8Array(16)));

/**
 * The keys as `rules` have it now. What a device can't see at the moment (a face scrolled away)
 * doesn't count, only what it may: a key would otherwise change with every scroll. The `pages` a
 * stream comes from have those of the voices and cameras they may show now, never a screen's.
 */
export function syncLocks(
	state: SfuState,
	rules: { voice: VoiceState; roster: VoiceMember[]; mod: VoiceModeration | undefined },
	tell: (speaker: string, message: VoiceServerMessage) => void,
	pages: readonly PageListener[] = []
): void {
	if (!state.onHost) return;
	const sessions = Object.fromEntries(
		Object.entries(state.pubs).map(([speaker, pub]) => [speaker, pub.sessionId])
	);
	const page = new Map(pages.map((one) => [one.id, one]));
	const hears = (listener: string, speaker: string, kind: MediaKind) =>
		page.get(listener)?.hears(speaker, kind) ??
		heardBy(rules.voice, rules.roster, listener, [speaker], kind).length > 0;
	const { locks, changed } = nextLocks(
		state.locks ?? {},
		sessions,
		(listener, speaker, kind) =>
			kind === SCREEN
				? !page.has(listener) &&
					moderationAllows(rules.mod, listener, speaker, 'video') &&
					screenOf(rules.voice, rules.roster, listener) === speaker
				: moderationAllows(rules.mod, listener, speaker, kind) && hears(listener, speaker, kind),
		newKey,
		[...page.keys()]
	);
	state.locks = locks;
	for (const id of changed) {
		const message = { type: 'voice-keys', ...keysFor(locks, id) } as const;
		if (state.pubs[id]) tell(id, message);
		else page.get(id)?.tell(message);
	}
}
