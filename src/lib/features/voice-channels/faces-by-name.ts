/** The faces of a voice channel's call by username, for a place that has its people by name. */
import { facesFor, ownFace, YOU, type CallFace } from '#lib/features/voice/call-faces.ts';
import { facesOf } from '#lib/features/voice/faces-of.ts';
import type { channelCall } from './channel-call.svelte.ts';

export interface NamedFace extends CallFace {
	speaking: boolean;
}

export function facesByName(from: typeof channelCall | undefined): ReadonlyMap<string, NamedFace> {
	const call = from?.held?.main;
	if (!from || !call) return new Map();
	const ids = Object.keys(from.people);
	const faces = facesFor(
		facesOf(call),
		ids.filter((id) => id !== call.you)
	);
	const own = call.you && ids.includes(call.you) ? [ownFace(facesOf(call))] : [];
	return new Map(
		[...faces, ...own].map((face) => [
			from.people[face.id === YOU ? call.you! : face.id].username,
			{ ...face, speaking: call.speaking.includes(face.id) }
		])
	);
}
