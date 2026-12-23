/**
 * Tells the room's call when it is night, on the device that runs the game, so it talks as the
 * game's file says for a night or a day (its communication part). Shared by the Storyteller's
 * board and the narrator of a game the app runs. Call from a component's setup, inside a screen
 * that follows the room's call.
 */
import { gameCallOf } from './game-call.svelte.ts';

export function callFollowsPhase(isNight: () => boolean): void {
	const gameCall = gameCallOf();
	if (!gameCall) return;
	$effect(() => {
		const call = gameCall.call;
		const phase = isNight() ? 'night' : 'day';
		if (call?.view && call.view.phase !== phase) call.setPhase(phase);
	});
}
