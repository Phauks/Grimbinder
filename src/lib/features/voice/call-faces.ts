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
	name: string;
	/** Their camera, when it arrives; none shows their initial. */
	video?: MediaStream;
	you?: true;
}

/** This device's own face's id: never a speaker id, which are member ids or `storyteller`. */
export const YOU = 'you';

/**
 * The Storyteller first, then everyone else by name, then this device last, as the mockup
 * (Trevor's pick) has them: a face stays where it is as others join.
 */
export function callFaces(
	remote: readonly RemoteMedia[],
	names: Readonly<Record<string, string>>,
	local: MediaStream | undefined,
	joined: boolean
): CallFace[] {
	const faces = new Map<string, CallFace>();
	for (const media of remote) {
		const face = faces.get(media.speaker) ?? {
			id: media.speaker,
			name: names[media.speaker] ?? ''
		};
		if (media.kind === 'video') face.video = media.stream;
		faces.set(media.speaker, face);
	}
	const others = [...faces.values()].sort(
		(a, b) =>
			Number(b.id === STORYTELLER) - Number(a.id === STORYTELLER) || a.name.localeCompare(b.name)
	);
	if (!joined) return others;
	const video = local?.getVideoTracks().length ? local : undefined;
	return [...others, { id: YOU, name: '', you: true, ...(video ? { video } : {}) }];
}
