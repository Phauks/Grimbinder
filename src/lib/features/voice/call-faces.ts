/**
 * The faces a device shows in its call (online play, Trevor 2026-12-17: tiles beside the board
 * as mocked): everyone whose voice or camera the room sends it, and its own. The room decides
 * who arrives (core/sync/room-voice.ts), so this only puts them in order.
 */
import { STORYTELLER } from '#lib/core/sync/room-voice.ts';
import type { RemoteMedia } from './voice-call.svelte.ts';

export interface CallFace {
	/** Speaker id; `you` for this device's own face. */
	id: string;
	/** Their name in the room, as everyone else sees it on their face. */
	name: string;
	/** Their camera, while it is on and arriving. */
	video?: MediaStream;
	/** Their own picture, shown while there is no camera (Trevor, 2026-12-17: not a black screen). */
	picture?: string;
	you?: true;
}

/** This device's own face's id: never a speaker id, which are member ids or `storyteller`. */
export const YOU = 'you';

/** What of the call the faces come from (VoiceCall's own state). */
export interface FacesOf {
	remote: readonly RemoteMedia[];
	names: Readonly<Record<string, string>>;
	pictures: Readonly<Record<string, string>>;
	/** This device's own speaker id, when the room has said. */
	you?: string;
	local?: MediaStream;
	/** This device's camera is off. */
	cameraOff?: boolean;
}

/**
 * The Storyteller first, then everyone else by name, then this device last, as the mockup
 * (Trevor's pick) has them: a face stays where it is as others join. Your own face only once
 * you have joined.
 */
export function callFaces(call: FacesOf, joined: boolean): CallFace[] {
	const faces = new Map<string, CallFace>();
	const face = (id: string): CallFace => {
		const picture = call.pictures[id];
		return { id, name: call.names[id] ?? '', ...(picture ? { picture } : {}) };
	};
	for (const media of call.remote) {
		const one = faces.get(media.speaker) ?? face(media.speaker);
		if (media.kind === 'video') one.video = media.stream;
		faces.set(media.speaker, one);
	}
	const others = [...faces.values()].sort(
		(a, b) =>
			Number(b.id === STORYTELLER) - Number(a.id === STORYTELLER) || a.name.localeCompare(b.name)
	);
	if (!joined) return others;
	const own: CallFace = { ...(call.you ? face(call.you) : { name: '' }), id: YOU, you: true };
	if (call.local?.getVideoTracks().length && !call.cameraOff) own.video = call.local;
	return [...others, own];
}
