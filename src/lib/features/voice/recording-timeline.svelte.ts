/**
 * The Storyteller's device adds the game's timeline (its log) to the call's recording (test
 * builds only), a little after each change, so a recording can be replayed beside the game.
 */
import type { VoiceCall } from './voice-call.svelte.ts';
import { saveTimeline } from './recordings.ts';

/** Waits this long after a change before sending, so a busy night sends once. */
const SETTLE_MS = 10_000;
export const TIMELINE_FORMAT = 1;

/** Call from the Storyteller's game screen setup. */
export function keepRecordingTimeline(call: () => VoiceCall | undefined, log: () => unknown): void {
	$effect(() => {
		const recording = call()?.recording.recording;
		const entries = log();
		if (!recording || entries === undefined) return;
		const timer = setTimeout(() => {
			void saveTimeline(recording, { format: TIMELINE_FORMAT, entries }).catch(() => undefined);
		}, SETTLE_MS);
		return () => clearTimeout(timer);
	});
}
