/**
 * This device's call in the game on its screen (online play, Trevor 2026-12-17: "i meant actual
 * in-game"): the Storyteller's in the room they host, a player's in the room they joined. It
 * rides that room's own socket (VoiceCall), so it opens and closes with the screen.
 */
import { getContext, setContext } from 'svelte';
import { VoiceCall, type VoiceSocket } from './voice-call.svelte.ts';

export class GameCall {
	call = $state.raw<VoiceCall>();
}

const KEY = Symbol('game-call');

/**
 * Follows the room `socket` (with its code): a call while there is one, a new one when it changes (a Room transfer), none
 * once it goes. Call from a component's setup; its descendants find it with `gameCallOf`.
 */
export function followGameCall(
	socket: () => { socket: VoiceSocket; code: string } | undefined,
	role: 'host' | 'player'
): GameCall {
	const held = new GameCall();
	setContext(KEY, held);
	$effect(() => {
		const current = socket();
		if (!current) return;
		const call = new VoiceCall(current.socket, role, current.code);
		held.call = call;
		return () => {
			call.stop();
			if (held.call === call) held.call = undefined;
		};
	});
	return held;
}

/** The game screen's call, when this component is inside one that follows it. */
export function gameCallOf(): GameCall | undefined {
	return getContext<GameCall | undefined>(KEY);
}
