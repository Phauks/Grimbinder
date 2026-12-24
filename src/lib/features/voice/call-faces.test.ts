import { describe, expect, it } from 'vitest';
import { STORYTELLER } from '#lib/core/sync/room-voice.ts';
import {
	arrangeFaces,
	callFaces,
	everyoneElse,
	ownFace,
	seatFaces,
	YOU,
	withoutStoryteller,
	type CallFace,
	type FacesOf
} from './call-faces.ts';
import type { RemoteMedia } from './voice-call.svelte.ts';

/** A stand-in stream: callFaces only passes remote ones on and asks the local one for video. */
const stream = (video = true) =>
	({ getVideoTracks: () => (video ? [{}] : []) }) as unknown as MediaStream;
const media = (speaker: string, kind: 'audio' | 'video') =>
	({ mid: `${speaker}-${kind}`, speaker, kind, stream: stream() }) satisfies RemoteMedia;
const call = (remote: RemoteMedia[], more: Partial<FacesOf> = {}): FacesOf => ({
	remote,
	names: { [STORYTELLER]: 'Storyteller', a: 'Bea', b: 'Alex', c: 'Cy' },
	pictures: { c: '/api/room/ABC/image/c' },
	...more
});

describe('everyoneElse', () => {
	it('has the Storyteller first, then everyone by name, without this device', () => {
		const names = { a: 'Bea', you: 'Dee', b: 'Alex', [STORYTELLER]: 'Storyteller' };
		expect(everyoneElse(names, 'you').map(({ id }) => id)).toEqual([STORYTELLER, 'b', 'a']);
	});

	it('names no Storyteller in a room that has none', () => {
		const names = withoutStoryteller({ a: 'Bea', [STORYTELLER]: 'Storyteller' });
		expect(everyoneElse(names, 'you')).toEqual([{ id: 'a', name: 'Bea' }]);
	});
});

describe('callFaces', () => {
	it('puts the Storyteller first, everyone else by name, and you last', () => {
		const remote = [
			media('a', 'audio'),
			media(STORYTELLER, 'video'),
			media('b', 'video'),
			media('a', 'video')
		];
		const faces = callFaces(call(remote, { local: stream() }), true);
		expect(faces.map((f) => f.id)).toEqual([STORYTELLER, 'b', 'a', YOU]);
	});

	it('gives one face per person, with their camera, or their picture while it is off', () => {
		const remote = [media('c', 'audio'), media('b', 'audio'), media('b', 'video')];
		expect(callFaces(call(remote), false)).toEqual([
			{ id: 'b', name: 'Alex', video: expect.anything() },
			{ id: 'c', name: 'Cy', picture: '/api/room/ABC/image/c' }
		]);
	});

	it('shows your own face only once you join, by your name in the room, not "You"', () => {
		expect(callFaces(call([]), false)).toEqual([]);
		expect(callFaces(call([], { you: 'c', local: stream(false) }), true)).toEqual([
			{ id: YOU, name: 'Cy', picture: '/api/room/ABC/image/c', you: true, mirrored: true }
		]);
	});

	it('mirrors the cameras of those who chose Mirror my camera, and always your own', () => {
		const remote = [media('a', 'video'), media('b', 'video')];
		const faces = callFaces(call(remote, { you: 'c', local: stream(), mirrored: ['a'] }), true);
		expect(faces.filter((face) => face.mirrored).map((face) => face.id)).toEqual(['a', YOU]);
	});

	it('shows your picture, not your camera, while your camera is off', () => {
		const [own] = callFaces(call([], { you: 'c', local: stream(), cameraOff: true }), true);
		expect(own.video).toBeUndefined();
		expect(own.picture).toBe('/api/room/ABC/image/c');
	});
});

describe('seatFaces', () => {
	it('puts everyone seated on their seat, you too, and not the Storyteller', () => {
		const remote = [media(STORYTELLER, 'video'), media('a', 'audio'), media('b', 'video')];
		const faces = callFaces(
			call(remote, { seats: { a: 'seat-1', c: 'seat-3' }, you: 'c', local: stream() }),
			true
		);
		const onSeats = seatFaces(faces);
		expect([...onSeats.keys()]).toEqual(['seat-1', 'seat-3']);
		expect(onSeats.get('seat-1')?.name).toBe('Bea');
		expect(onSeats.get('seat-3')).toMatchObject({ id: YOU, you: true });
	});
});

describe('ownFace', () => {
	it('is there before you join, by your name in the room, with your picture', () => {
		expect(ownFace(call([], { you: 'c' }))).toMatchObject({
			id: YOU,
			you: true,
			name: 'Cy',
			picture: '/api/room/ABC/image/c'
		});
	});

	it('arranges faces pinned first, then as dragged, and leaves the enlarged one out', () => {
		const faces = ['a', 'b', 'c', 'd', 'e'].map((id): CallFace => ({ id, name: id }));
		const ids = (pinned: string[], order: string[], spotlit?: string) =>
			arrangeFaces(faces, pinned, order, spotlit).map((face) => face.id);
		expect(ids([], [])).toEqual(['a', 'b', 'c', 'd', 'e']);
		expect(ids(['d', 'b'], [])).toEqual(['d', 'b', 'a', 'c', 'e']);
		expect(ids([], ['c', 'a'])).toEqual(['c', 'a', 'b', 'd', 'e']);
		expect(ids(['e'], ['c', 'a'], 'c')).toEqual(['e', 'a', 'b', 'd']);
	});
});
