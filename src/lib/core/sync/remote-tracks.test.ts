import { describe, expect, it } from 'vitest';
import {
	arrived,
	closedTracks,
	NO_TRACKS,
	playing,
	type RemoteTrack,
	type RemoteTracks
} from './remote-tracks.ts';

const track = (mid: string, speaker: string, kind: 'audio' | 'video' = 'video'): RemoteTrack => ({
	mid,
	speaker,
	kind
});
const mids = (tracks: RemoteTracks<RemoteTrack>) => tracks.shown.map((t) => t.mid);

/** Ann's voice and small picture, and Bob's small picture, all showing. */
const call = [track('1', 'ann', 'audio'), track('2', 'ann'), track('3', 'bob')].reduce(
	(tracks: RemoteTracks<RemoteTrack>, t) => arrived(tracks, t, false),
	NO_TRACKS
);

describe('a face going big or small', () => {
	it('shows a first picture and every voice at once', () => {
		expect(mids(call)).toEqual(['1', '2', '3']);
	});

	it('keeps the old picture until the new one plays, even once the room closed it', () => {
		const coming = arrived(call, track('4', 'ann'), false);
		expect(mids(coming)).toEqual(['1', '2', '3']);
		const closed = closedTracks(coming, ['2']);
		expect(mids(closed)).toEqual(['1', '2', '3']);
		expect(mids(playing(closed, '4'))).toEqual(['1', '3', '4']);
		expect(playing(closed, '4').closed).toEqual([]);
	});

	it('swaps at once when the new picture already plays', () => {
		expect(mids(arrived(call, track('4', 'ann'), true))).toEqual(['1', '3', '4']);
	});

	it('shows nothing of a person the room closed altogether', () => {
		const coming = arrived(call, track('4', 'ann'), false);
		expect(mids(closedTracks(coming, ['1', '2', '4']))).toEqual(['3']);
		// The old picture first, then the one that was to replace it.
		expect(mids(closedTracks(closedTracks(coming, ['2']), ['1', '4']))).toEqual(['3']);
		expect(mids(closedTracks(call, ['2']))).toEqual(['1', '3']);
	});

	it('keeps the old picture when only the new one is closed', () => {
		const coming = arrived(call, track('4', 'ann'), false);
		expect(mids(closedTracks(coming, ['4']))).toEqual(['1', '2', '3']);
		expect(playing(closedTracks(coming, ['4']), '4').shown).toHaveLength(3);
	});
});
