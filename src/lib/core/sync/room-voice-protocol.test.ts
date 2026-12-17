import { describe, expect, it } from 'vitest';
import { parseVoiceMessage, storytellerOnly } from './room-voice-protocol.ts';

describe('voice protocol: chat channels', () => {
	it("reads room chat and the spectators' chat", () => {
		expect(parseVoiceMessage({ type: 'voice-chat', text: 'hi' })).toEqual({
			type: 'voice-chat',
			text: 'hi'
		});
		expect(parseVoiceMessage({ type: 'voice-chat', text: 'hi', channel: 'spectators' })).toEqual({
			type: 'voice-chat',
			text: 'hi',
			channel: 'spectators'
		});
	});

	it('refuses an unknown channel', () => {
		expect(parseVoiceMessage({ type: 'voice-chat', text: 'hi', channel: 'players' })).toBeNull();
	});
});

describe('voice protocol: a mirrored camera', () => {
	it('reads Mirror on and off, from any device', () => {
		expect(parseVoiceMessage({ type: 'voice-mirror', mirrored: true })).toEqual({
			type: 'voice-mirror',
			mirrored: true
		});
		expect(parseVoiceMessage({ type: 'voice-mirror', mirrored: false })).toEqual({
			type: 'voice-mirror',
			mirrored: false
		});
		expect(parseVoiceMessage({ type: 'voice-mirror' })).toBeNull();
		expect(storytellerOnly({ type: 'voice-mirror', mirrored: true })).toBe(false);
	});

	it('keeps a join mirrored only when it says so plainly', () => {
		const tracks = [{ mid: '1', name: 'cam', kind: 'video' }];
		expect(parseVoiceMessage({ type: 'voice-join', sdp: 'v=0', tracks, mirrored: true })).toEqual({
			type: 'voice-join',
			sdp: 'v=0',
			tracks,
			mirrored: true
		});
		expect(parseVoiceMessage({ type: 'voice-join', sdp: 'v=0', tracks, mirrored: 'yes' })).toEqual({
			type: 'voice-join',
			sdp: 'v=0',
			tracks
		});
	});
});
