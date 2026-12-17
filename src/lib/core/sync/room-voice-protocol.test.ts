import { describe, expect, it } from 'vitest';
import { parseVoiceMessage } from './room-voice-protocol.ts';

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
