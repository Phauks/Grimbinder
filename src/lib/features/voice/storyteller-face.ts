import { hasTalks } from '#lib/core/sync/room-voice-talks.ts';
import { isStoryteller, STORYTELLER } from '#lib/core/sync/room-voice.ts';
import { callFaces, facesFor, ownFace, type CallFace } from './call-faces.ts';
import { callSettings } from './call-settings.svelte.ts';
import { facesOf } from './faces-of.ts';
import type { VoiceCall } from './voice-call.svelte.ts';

/** Whether this device shows the call's faces on the board (the On the seats view). */
export const facesOnBoard = (call: VoiceCall | undefined): boolean =>
	call?.on === true && callSettings.current.view === 'seats';

/** The Storyteller's face, as it reaches a player's device, where the board shows the call's faces. */
export function storytellerFace(call: VoiceCall | undefined): CallFace | undefined {
	return call && facesOnBoard(call)
		? callFaces(facesOf(call), false).find((face) => face.id === STORYTELLER)
		: undefined;
}

/**
 * The Storyteller in the middle of the board. On a player's board a press on them asks for a
 * private talk, so where the game has those they are there with nothing arriving too (Trevor,
 * 2026-12-24).
 */
export function storytellerToPress(call: VoiceCall | undefined): CallFace | undefined {
	return call &&
		facesOnBoard(call) &&
		!isStoryteller(call.you) &&
		!call.noStoryteller &&
		hasTalks(call.view?.communication)
		? facesFor(facesOf(call), [STORYTELLER])[0]
		: storytellerFace(call);
}

/**
 * The face of a vote's clock: the Storyteller, on their own board too (Trevor, 2026-12-24:
 * "Storyteller video should not disappear during nomination").
 */
export function clockFace(call: VoiceCall | undefined): CallFace | undefined {
	return call && facesOnBoard(call) && isStoryteller(call.you)
		? ownFace(facesOf(call))
		: storytellerFace(call);
}
