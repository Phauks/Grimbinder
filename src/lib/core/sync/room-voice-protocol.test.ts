import { describe, expect, it } from 'vitest';
import { FULL_OFFER, parseVoiceMessage, storytellerOnly } from './room-voice-protocol.ts';
import { messageFits } from './room.ts';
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
	it('lets anyone have their own voice captioned', () => {
		const type = 'voice-transcribe-me';
		const message = parseVoiceMessage({ type, on: true });
		expect(message).toEqual({ type, on: true });
		expect(storytellerOnly(message!)).toBe(false);
		expect(parseVoiceMessage({ type, on: 'yes' })).toBeNull();
	});

	it('lets anyone agree to be recorded, but only the Storyteller turn recording on', () => {
		const choice = { voice: true, camera: false, adult: true };
		const me = parseVoiceMessage({ type: 'voice-record-me', ...choice });
		expect(me).toEqual({ type: 'voice-record-me', ...choice });
		expect(parseVoiceMessage({ type: 'voice-record-me', on: true })).toBeNull();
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

	it('reads who types where', () => {
		const type = 'voice-chat-typing';
		expect(parseVoiceMessage({ type, text: 'secret' })).toEqual({ type });
		expect(parseVoiceMessage({ type, channel: 'spectators' })).toEqual({
			type,
			channel: 'spectators'
		});
		expect(parseVoiceMessage({ type, to: 'ann', stop: true })).toEqual({
			type,
			to: 'ann',
			stop: true
		});
		expect(parseVoiceMessage({ type, to: 7 })).toBeNull();
		expect(storytellerOnly({ type })).toBe(false);
	});

	it('reads a pin, which any phone may send', () => {
		const pin = { type: 'voice-chat-pin', id: 'abc', on: true } as const;
		expect(parseVoiceMessage(pin)).toEqual(pin);
		expect(parseVoiceMessage({ ...pin, on: 'yes' })).toBeNull();
		expect(storytellerOnly(pin)).toBe(false);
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
		const whisper = { ...DEFAULT_COMMUNICATION, talksNight: 'whisper' };
		expect(parseVoiceMessage({ type: 'voice-communication', rules: whisper })).toBeNull();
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

	it('carries the seats that may not speak, and drops anything that is no seat', () => {
		const rules = DEFAULT_COMMUNICATION;
		expect(
			parseVoiceMessage({ type: 'voice-communication', rules, silentSeats: ['s1', 7, ''] })
		).toEqual({ type: 'voice-communication', rules, silentSeats: ['s1'] });
		expect(parseVoiceMessage({ type: 'voice-communication', rules, silentSeats: 's1' })).toEqual({
			type: 'voice-communication',
			rules
		});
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
	it('keeps which streams send nothing yet when joining', () => {
		const track = { mid: '1', name: 'cam', kind: 'video' };
		const tracks = [
			{ ...track, idle: true },
			{ ...track, idle: 'no' }
		];
		expect(parseVoiceMessage({ type: 'voice-join', sdp: 'v=0', tracks })).toEqual({
			type: 'voice-join',
			sdp: 'v=0',
			tracks: [{ ...track, idle: true }, track]
		});
	});

	it('lets any device say it sends its large picture', () => {
		const large = parseVoiceMessage({ type: 'voice-large' });
		expect(large).toEqual({ type: 'voice-large' });
		expect(storytellerOnly(large!)).toBe(false);
	});

	it("lets any device say its own camera or microphone is off, not just the Storyteller's", () => {
		for (const type of ['voice-camera', 'voice-mic'] as const) {
			const off = parseVoiceMessage({ type, on: false });
			expect(off).toEqual({ type, on: false });
			expect(storytellerOnly(off!)).toBe(false);
			expect(parseVoiceMessage({ type })).toBeNull();
		}
	});

	it('lets any device say its connection is slow', () => {
		const slow = parseVoiceMessage({ type: 'voice-slow', on: true });
		expect(slow).toEqual({ type: 'voice-slow', on: true });
		expect(storytellerOnly(slow!)).toBe(false);
		expect(parseVoiceMessage({ type: 'voice-slow' })).toBeNull();
	});

	it("takes a quick emoji from any device, only one of the chat's", () => {
		const react = parseVoiceMessage({ type: 'voice-react', emoji: '😂', from: 'bob' });
		expect(react).toEqual({ type: 'voice-react', emoji: '😂' });
		expect(storytellerOnly(react!)).toBe(false);
		expect(parseVoiceMessage({ type: 'voice-react', emoji: 'I am the Outlaw' })).toBeNull();
	});
});

describe('how long a call description may be', () => {
	const sdp = (length: number) => 'v'.repeat(length);

	it('lets any device share its screen, and only whoever runs the room allow it, or reactions', () => {
		const share = parseVoiceMessage({ type: 'voice-screen', on: true })!;
		expect(share).toEqual({ type: 'voice-screen', on: true });
		expect(storytellerOnly(share)).toBe(false);
		const allow = parseVoiceMessage({ type: 'voice-screens', on: true, more: 1 })!;
		expect(allow).toEqual({ type: 'voice-screens', on: true });
		expect(storytellerOnly(allow)).toBe(true);
		const reactions = parseVoiceMessage({ type: 'voice-reactions', on: false, more: 1 })!;
		expect(reactions).toEqual({ type: 'voice-reactions', on: false });
		expect(storytellerOnly(reactions)).toBe(true);
		expect(parseVoiceMessage({ type: 'voice-reactions' })).toBeNull();
		expect(parseVoiceMessage({ type: 'voice-screen', on: false, member: 4 })).toBeNull();
		expect(parseVoiceMessage({ type: 'voice-screen' })).toBeNull();
		expect(parseVoiceMessage({ type: 'voice-unseen', screen: true })).toEqual({
			type: 'voice-unseen',
			speakers: [],
			screen: true
		});
		expect(parseVoiceMessage({ type: 'voice-unseen', faces: true })).toEqual({
			type: 'voice-unseen',
			speakers: [],
			faces: true
		});
	});

	it('takes the answer to the longest offer a device answers, but no such offer to join', () => {
		expect(parseVoiceMessage({ type: 'voice-answer', sdp: sdp(FULL_OFFER) })).not.toBeNull();
		const tracks = [{ mid: '0', name: 'mic', kind: 'audio' }];
		expect(parseVoiceMessage({ type: 'voice-join', sdp: sdp(FULL_OFFER), tracks })).toBeNull();
	});

	it('gets through the room from a phone, line endings and all', () => {
		const answer = JSON.stringify({
			type: 'voice-answer',
			sdp: 'a=rtpmap:96 VP8/90000\r\n'.repeat(Math.ceil(FULL_OFFER / 23))
		});
		expect(messageFits(answer.length, 'voice-answer', false)).toBe(true);
		expect(messageFits(answer.length, 'voice-answer', true)).toBe(true);
		expect(messageFits(answer.length, 'message', false)).toBe(false);
	});

	it('takes an external call with a Discord link or none, and only from who holds the switches', () => {
		const link = 'https://discord.gg/aB3xyz';
		const away = parseVoiceMessage({ type: 'voice-discord', link: 'discord.gg/aB3xyz' });
		expect(away).toEqual({ type: 'voice-discord', external: true, link });
		expect(storytellerOnly(away!)).toBe(true);
		expect(parseVoiceMessage({ type: 'voice-discord', external: true })).toEqual({
			type: 'voice-discord',
			external: true
		});
		expect(parseVoiceMessage({ type: 'voice-discord' })).toEqual({ type: 'voice-discord' });
		expect(
			parseVoiceMessage({ type: 'voice-discord', external: true, link: 'https://example.com/x' })
		).toBeNull();
	});
});
