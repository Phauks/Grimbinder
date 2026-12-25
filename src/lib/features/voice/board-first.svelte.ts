import { gameCallOf } from './game-call.svelte.ts';

/**
 * While `needed`, a shared screen gives way to the board on this device: a vote to answer or what
 * the Storyteller gave this player is in its middle. The screen is back once that is done.
 */
export function boardFirst(needed: () => boolean): void {
	const gameCall = gameCallOf();
	$effect.pre(() => {
		const screen = gameCall?.call?.screen;
		if (!screen || !needed()) return;
		screen.busy = true;
		return () => (screen.busy = false);
	});
}
