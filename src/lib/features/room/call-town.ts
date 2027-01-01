import { liveDayTimer } from '#lib/features/day/day-timer.svelte.ts';
import { momentSound } from '#lib/features/sound/moment-sounds.svelte.ts';
import { soundPacks } from '#lib/features/sound/sound-packs.svelte.ts';
import { soundboard } from '#lib/features/sound/soundboard.svelte.ts';
import { roomHost } from './host.svelte.ts';

/**
 * Back to town (plan U2): stops the day timer (Trevor, 2026-11-02: always available) and calls
 * every player's phone with its moment's sound, set in Settings > Sound (Trevor, 2026-11-19),
 * or none. False when no room's phones could be reached.
 */
export function callTown(): boolean {
	if (liveDayTimer.running) liveDayTimer.toggle();
	liveDayTimer.usedSinceTown = false;
	const sound = momentSound('townCall');
	if (sound && soundPacks.trial) soundboard.play(sound, 'townCall', { after: true });
	return roomHost().phase.callTown(sound);
}

// The day timer reaching 0:00 calls the town itself, with no confirm and, without a room,
// nothing said (Trevor, 2026-11-15: "If timer goes down to 0, should activate back to town").
liveDayTimer.onTimeUp(() => {
	// With several Storytellers it runs out on each of their devices, and one says so.
	if (!roomHost().storytellers.publishes) return;
	// The room's devices ring by themselves (room-sounds.svelte.ts); a pack being tried rings here.
	const sound = soundPacks.trial && momentSound('timeUp');
	if (sound) soundboard.play(sound, 'timeUp');
	callTown();
});
