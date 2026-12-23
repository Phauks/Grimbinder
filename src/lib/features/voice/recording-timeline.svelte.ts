/**
 * The Storyteller's device adds the game's timeline to the call's recording (test builds
 * only), a little after each change, so a recording can be replayed beside the game. Only what
 * `buildTimeline` keeps leaves the device: never a note, written info or an undone step.
 */
import { appliedEntries } from '#lib/core/engine/applied-entries.ts';
import type { GameLog } from '#lib/core/engine/log.ts';
import { buildTimeline } from '#lib/core/record/timeline.ts';
import type { VoiceCall } from './voice-call.svelte.ts';
import { saveTimeline } from './recordings.ts';

/** Waits this long after a change before sending, so a busy night sends once. */
const SETTLE_MS = 10_000;

/** Call from the Storyteller's game screen setup. */
export function keepRecordingTimeline(
	call: () => VoiceCall | undefined,
	log: () => GameLog | undefined
): void {
	$effect(() => {
		const recording = call()?.recording.recording;
		const game = log();
		if (!recording || !game) return;
		const timeline = buildTimeline(appliedEntries(game));
		const timer = setTimeout(() => {
			void saveTimeline(recording, timeline).catch(() => undefined);
		}, SETTLE_MS);
		return () => clearTimeout(timer);
	});
}
