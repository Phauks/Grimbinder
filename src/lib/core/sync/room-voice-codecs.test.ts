import { afterEach, describe, expect, it, vi } from 'vitest';
import {
	detectLocalVideoCodecCapabilities,
	intersectVideoCodecCapabilities,
	setVideoCodecPreference,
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

describe('browser codec preference application', () => {
	afterEach(() => vi.unstubAllGlobals());

	it('advertises separate send and receive capabilities with VP8 as API fallback', () => {
		vi.stubGlobal('RTCRtpSender', {
			getCapabilities: () => ({ codecs: [{ mimeType: 'video/VP9' }, { mimeType: 'video/VP8' }] })
		});
		vi.stubGlobal('RTCRtpReceiver', {
			getCapabilities: () => ({ codecs: [{ mimeType: 'video/VP8' }] })
		});
		expect(detectLocalVideoCodecCapabilities()).toEqual({ send: ['vp9', 'vp8'], receive: ['vp8'] });
	});

	it('sets only the selected primary codec when auxiliary payload associations are unavailable', () => {
		const codecs = [
			{ mimeType: 'video/VP8', payloadType: 96 },
			{ mimeType: 'video/rtx', payloadType: 97, sdpFmtpLine: 'apt=96' },
			{ mimeType: 'video/VP9', payloadType: 98 },
			{ mimeType: 'video/rtx', payloadType: 99, sdpFmtpLine: 'apt=98' },
			{ mimeType: 'video/ulpfec', payloadType: 100 }
		];
		vi.stubGlobal('RTCRtpSender', { getCapabilities: () => ({ codecs }) });
		const setCodecPreferences = vi.fn();
		const transceiver = { setCodecPreferences } as unknown as RTCRtpTransceiver;
		expect(setVideoCodecPreference(transceiver, 'vp9', 'send')).toBe(true);
		expect(setCodecPreferences).toHaveBeenCalledWith([codecs[2]]);
	});

	it('does not silently claim a codec was applied when it is unavailable', () => {
		vi.stubGlobal('RTCRtpSender', {
			getCapabilities: () => ({ codecs: [{ mimeType: 'video/VP8' }] })
		});
		const setCodecPreferences = vi.fn();
		const transceiver = { setCodecPreferences } as unknown as RTCRtpTransceiver;
		expect(setVideoCodecPreference(transceiver, 'av1', 'send')).toBe(false);
		expect(setCodecPreferences).not.toHaveBeenCalled();
	});
});
