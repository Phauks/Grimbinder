import { describe, expect, it } from 'vitest';
import { parseVoiceMessage, storytellerOnly } from './room-voice-protocol.ts';
import { DEFAULT_COMMUNICATION } from './room-voice.ts';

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

describe('voice protocol: transcription', () => {
	it("reads the Storyteller's switch with cleaned names", () => {
		expect(
			parseVoiceMessage({ type: 'voice-transcribe', on: true, words: [' Imp ', 'Imp', 3, 'Chef'] })
		).toEqual({ type: 'voice-transcribe', on: true, words: ['Imp', 'Chef'] });
		expect(parseVoiceMessage({ type: 'voice-transcribe', on: false })).toEqual({
			type: 'voice-transcribe',
			on: false
		});
		expect(parseVoiceMessage({ type: 'voice-transcribe', on: 'yes' })).toBeNull();
	});

	it('lets anyone opt in for their own voice, but only the Storyteller turn it on', () => {
		const me = parseVoiceMessage({ type: 'voice-transcribe-me', on: true });
		expect(me).toEqual({ type: 'voice-transcribe-me', on: true });
		expect(storytellerOnly(me!)).toBe(false);
		expect(storytellerOnly(parseVoiceMessage({ type: 'voice-transcribe', on: true })!)).toBe(true);
	});

	it('lets anyone agree to be recorded, but only the Storyteller turn recording on', () => {
		const me = parseVoiceMessage({ type: 'voice-record-me', on: true });
		expect(me).toEqual({ type: 'voice-record-me', on: true });
		expect(storytellerOnly(me!)).toBe(false);
		const on = parseVoiceMessage({ type: 'voice-record', on: true });
		expect(on).toEqual({ type: 'voice-record', on: true });
		expect(storytellerOnly(on!)).toBe(true);
		expect(parseVoiceMessage({ type: 'voice-record', on: 1 })).toBeNull();
	});

	it('lets only the Storyteller choose whether transcripts are kept after the game', () => {
		const keep = parseVoiceMessage({ type: 'voice-transcribe-keep', on: true });
		expect(keep).toEqual({ type: 'voice-transcribe-keep', on: true });
		expect(storytellerOnly(keep!)).toBe(true);
		expect(parseVoiceMessage({ type: 'voice-transcribe-keep' })).toBeNull();
	});
});

describe('voice protocol: private messages, replies, edits and reactions', () => {
	it('reads a private reply', () => {
		expect(
			parseVoiceMessage({ type: 'voice-chat', text: 'yes', to: 'ann', replyTo: 'abc' })
		).toEqual({
			type: 'voice-chat',
			text: 'yes',
			to: 'ann',
			replyTo: 'abc'
		});
	});

	it("refuses a private message sent into the spectators' chat", () => {
		expect(
			parseVoiceMessage({ type: 'voice-chat', text: 'x', to: 'ann', channel: 'spectators' })
		).toBeNull();
	});

	it('reads edits and reactions, and only the fixed reactions', () => {
		expect(parseVoiceMessage({ type: 'voice-chat-edit', id: 'abc', text: 'fixed' })).toEqual({
			type: 'voice-chat-edit',
			id: 'abc',
			text: 'fixed'
		});
		expect(
			parseVoiceMessage({ type: 'voice-chat-react', id: 'abc', emoji: '👍', on: true })
		).toEqual({
			type: 'voice-chat-react',
			id: 'abc',
			emoji: '👍',
			on: true
		});
		expect(
			parseVoiceMessage({ type: 'voice-chat-react', id: 'abc', emoji: 'hello', on: true })
		).toBeNull();
		expect(storytellerOnly({ type: 'voice-chat-react', id: 'abc', emoji: '👍', on: true })).toBe(
			false
		);
	});

	it("reads the game's communication part, from the Storyteller only", () => {
		const message = { type: 'voice-communication', rules: DEFAULT_COMMUNICATION } as const;
		expect(parseVoiceMessage(message)).toEqual(message);
		expect(storytellerOnly(message)).toBe(true);
		const odd = {
			...DEFAULT_COMMUNICATION,
			night: { ...DEFAULT_COMMUNICATION.night, video: 'all' }
		};
		expect(parseVoiceMessage({ type: 'voice-communication', rules: odd })).toBeNull();
	});

	it('carries a game whose dead may not speak, and only that', () => {
		const rules = DEFAULT_COMMUNICATION;
		expect(parseVoiceMessage({ type: 'voice-communication', rules, deadSpeak: false })).toEqual({
			type: 'voice-communication',
			rules,
			deadSpeak: false
		});
		expect(parseVoiceMessage({ type: 'voice-communication', rules, deadSpeak: 'no' })).toEqual({
			type: 'voice-communication',
			rules
		});
	});
});

describe('voice protocol: codec capability exchange', () => {
	it('accepts bounded AV1, VP9 and VP8 sender/receiver capabilities', () => {
		expect(
			parseVoiceMessage({
				type: 'voice-ready',
				codecs: { send: ['av1', 'vp9', 'vp8'], receive: ['vp9', 'vp8'] }
			})
		).toEqual({
			type: 'voice-ready',
			codecs: { send: ['av1', 'vp9', 'vp8'], receive: ['vp9', 'vp8'] }
		});
	});

	it('keeps older clients compatible and rejects malformed capability lists', () => {
		expect(parseVoiceMessage({ type: 'voice-ready' })).toEqual({ type: 'voice-ready' });
		expect(
			parseVoiceMessage({ type: 'voice-ready', codecs: { send: ['h264'], receive: ['vp8'] } })
		).toBeNull();
		expect(parseVoiceMessage({ type: 'voice-ready', codecs: { send: ['vp8'], receive: 'vp8' } })).toBeNull();
	});
});

describe('voice protocol: runtime codec overload', () => {
	it('accepts a supported codec overload report from any participant', () => {
		const report = parseVoiceMessage({ type: 'voice-codec-overloaded', codec: 'vp9' });
		expect(report).toEqual({ type: 'voice-codec-overloaded', codec: 'vp9' });
		expect(storytellerOnly(report!)).toBe(false);
	});

	it('rejects unsupported codecs in an overload report', () => {
		expect(parseVoiceMessage({ type: 'voice-codec-overloaded', codec: 'h264' })).toBeNull();
		expect(parseVoiceMessage({ type: 'voice-codec-overloaded' })).toBeNull();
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

describe('voice protocol: your own camera and microphone', () => {
	it("lets any device say its own camera or microphone is off, not just the Storyteller's", () => {
		for (const type of ['voice-camera', 'voice-mic'] as const) {
			const off = parseVoiceMessage({ type, on: false });
			expect(off).toEqual({ type, on: false });
			expect(storytellerOnly(off!)).toBe(false);
			expect(parseVoiceMessage({ type })).toBeNull();
		}
	});
});
