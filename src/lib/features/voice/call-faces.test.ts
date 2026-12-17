import { describe, expect, it } from 'vitest';
import { STORYTELLER } from '#lib/core/sync/room-voice.ts';
import { callFaces, YOU } from './call-faces.ts';
import type { RemoteMedia } from './voice-call.svelte.ts';

/** A stand-in stream: callFaces only passes remote ones on and asks the local one for video. */
const stream = (video = true) =>
	({ getVideoTracks: () => (video ? [{}] : []) }) as unknown as MediaStream;
const media = (speaker: string, kind: 'audio' | 'video', mid = `${speaker}-${kind}`) =>
	({ mid, speaker, kind, stream: stream() }) satisfies RemoteMedia;
const names = { [STORYTELLER]: 'Storyteller', a: 'Bea', b: 'Alex', c: 'Cy' };

describe('callFaces', () => {
	it('puts the Storyteller first, everyone else by name, and you last', () => {
		const faces = callFaces(
			[media('a', 'audio'), media(STORYTELLER, 'video'), media('b', 'video'), media('a', 'video')],
			names,
			stream(),
			true
		);
		expect(faces.map((f) => f.id)).toEqual([STORYTELLER, 'b', 'a', YOU]);
	});

	it('gives one face per person, with their camera when it arrives', () => {
		const faces = callFaces(
			[media('c', 'audio'), media('b', 'audio'), media('b', 'video')],
			names,
			undefined,
			false
		);
		expect(faces).toEqual([
			{ id: 'b', name: 'Alex', video: expect.anything() },
			{ id: 'c', name: 'Cy' }
		]);
	});

	it('shows no face of your own until you join, and your initial with no camera', () => {
		expect(callFaces([], names, undefined, false)).toEqual([]);
		expect(callFaces([], names, stream(false), true)).toEqual([{ id: YOU, name: '', you: true }]);
	});
});
