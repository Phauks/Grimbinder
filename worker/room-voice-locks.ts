/**
 * Keeps the keys of a call that a program on the Storyteller's computer carries
 * (core/sync/call-locks.ts) in line with who may hear and see whom, and tells each device its own.
 * The program is never told any of them.
 */
import { SCREEN } from '../src/lib/core/sync/room-voice-pulls.ts';
import { screenOf } from '../src/lib/core/sync/room-screens.ts';
import { toHex } from '../src/lib/core/codes/hash.ts';
import { keysFor, nextLocks } from '../src/lib/core/sync/call-locks.ts';
import { heardBy, type VoiceMember, type VoiceState } from '../src/lib/core/sync/room-voice.ts';
import {
	moderationAllows,
	type VoiceModeration
} from '../src/lib/core/sync/room-voice-moderation.ts';
import type { VoiceServerMessage } from '../src/lib/core/sync/room-voice-protocol.ts';
import type { SfuState } from './room-voice-sync.ts';

const newKey = () => toHex(crypto.getRandomValues(new Uint8Array(16)));

/**
 * The keys as `rules` have it now. What a device can't see at the moment (a face scrolled away)
 * doesn't count, only what it may: a key would otherwise change with every scroll.
 */
export function syncLocks(
	state: SfuState,
	rules: { voice: VoiceState; roster: VoiceMember[]; mod: VoiceModeration | undefined },
	tell: (speaker: string, message: VoiceServerMessage) => void
): void {
	if (!state.onHost) return;
	const sessions = Object.fromEntries(
		Object.entries(state.pubs).map(([speaker, pub]) => [speaker, pub.sessionId])
	);
	const { locks, changed } = nextLocks(
		state.locks ?? {},
		sessions,
		(listener, speaker, kind) =>
			kind === SCREEN
				? moderationAllows(rules.mod, listener, speaker, 'video') &&
					screenOf(rules.voice, rules.roster, listener) === speaker
				: moderationAllows(rules.mod, listener, speaker, kind) &&
					heardBy(rules.voice, rules.roster, listener, [speaker], kind).length > 0,
		newKey
	);
	state.locks = locks;
	for (const speaker of changed)
		if (state.pubs[speaker]) tell(speaker, { type: 'voice-keys', ...keysFor(locks, speaker) });
}
