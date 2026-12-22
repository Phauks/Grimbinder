import { describe, expect, it } from 'vitest';
import {
	intersectVideoCodecCapabilities,
	selectRoomVideoCodec,
	supportedVideoCodecs,
	type VideoCodecParticipant
} from './room-voice-codecs.ts';

describe('room voice video codecs', () => {
	it('recognizes supported video MIME types, case-insensitively', () => {
		expect(
			supportedVideoCodecs([
				{ mimeType: 'video/VP8' },
				{ mimeType: 'video/VP9' },
				{ mimeType: 'video/AV1' },
				{ mimeType: 'audio/opus' },
				{ mimeType: 'video/h264' },
				{ mimeType: 'video/vp9' }
			])
		).toEqual(['av1', 'vp9', 'vp8']);
	});

	it('returns no capabilities when the browser does not expose a capability list', () => {
		expect(supportedVideoCodecs(undefined)).toEqual([]);
		expect(supportedVideoCodecs(null)).toEqual([]);
	});

	it('intersects encoder and decoder capability lists', () => {
		expect(
			intersectVideoCodecCapabilities(
				[{ mimeType: 'video/av1' }, { mimeType: 'video/vp9' }, { mimeType: 'video/vp8' }],
				[{ mimeType: 'video/vp9' }, { mimeType: 'video/vp8' }]
			)
		).toEqual(['vp9', 'vp8']);
		expect(intersectVideoCodecCapabilities(undefined, [{ mimeType: 'video/vp8' }])).toEqual([]);
	});

	it('selects the preferred common codec', () => {
		const everyone: VideoCodecParticipant[] = [
			{ send: ['av1', 'vp9', 'vp8'], receive: ['av1', 'vp9', 'vp8'] },
			{ send: ['vp9', 'vp8'], receive: ['vp9', 'vp8'] }
		];
		expect(selectRoomVideoCodec(everyone)).toBe('vp9');
	});

	it('requires both encoder and decoder support where a participant uses video', () => {
		expect(
			selectRoomVideoCodec([
				{ send: ['av1', 'vp9', 'vp8'], receive: ['av1', 'vp9', 'vp8'] },
				{ send: ['av1', 'vp8'], receive: ['vp9', 'vp8'] }
			])
		).toBe('vp8');
	});

	it('lets a listen-only participant constrain receive compatibility without requiring an encoder', () => {
		expect(
			selectRoomVideoCodec([
				{ send: ['av1', 'vp9', 'vp8'], receive: ['av1', 'vp9', 'vp8'] },
				{ send: [], receive: ['vp9', 'vp8'], sendsVideo: false }
			])
		).toBe('vp9');
	});

	it('does not constrain the room when a participant neither sends nor receives video', () => {
		expect(
			selectRoomVideoCodec([
				{ send: ['av1', 'vp9', 'vp8'], receive: ['av1', 'vp9', 'vp8'] },
				{ send: [], receive: [], sendsVideo: false, receivesVideo: false }
			])
		).toBe('vp9');
	});

	it('falls back to VP8 when advanced codecs are not common', () => {
		expect(
			selectRoomVideoCodec([
				{ send: ['av1', 'vp9', 'vp8'], receive: ['av1', 'vp9', 'vp8'] },
				{ send: ['vp8'], receive: ['vp8'] }
			])
		).toBe('vp8');
	});

	it('returns undefined when there is no common codec instead of guessing', () => {
		expect(
			selectRoomVideoCodec([
				{ send: ['av1'], receive: ['av1'] },
				{ send: ['vp8'], receive: ['vp8'] }
			])
		).toBeUndefined();
	});

	it('uses VP8 for a room with no video participants', () => {
		expect(selectRoomVideoCodec([])).toBe('vp8');
	});
});
