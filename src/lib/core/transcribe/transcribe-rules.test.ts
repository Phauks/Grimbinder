import { describe, expect, it } from 'vitest';
import {
	lineReaders,
	newTranscribeState,
	optIn,
	readCaptions,
	readersOfLine,
	transcribedSpeakers,
	type InCall,
	type TranscribeState
} from './transcribe-rules.ts';
import {
	DEFAULT_COMMUNICATION,
	moveTo,
	newVoiceState,
	openRoom,
	setCall,
	setPhase,
	STORYTELLER,
	type VoiceMember,
	type VoiceState
} from '../sync/room-voice.ts';

const members: VoiceMember[] = [
	{ memberId: 'ann', seated: true },
	{ memberId: 'bob', seated: true },
	{ memberId: 'cat', seated: true },
	{ memberId: 'dan', seated: true }
];
const everyone = [STORYTELLER, 'ann', 'bob', 'cat', 'dan'];
const inCall: InCall[] = everyone.map((speaker) => ({ speaker, audio: true }));

/** `who` let their voice be captioned, and everyone reads captions. */
function on(...who: string[]): TranscribeState {
	return { ...newTranscribeState(), reading: everyone, optedIn: who };
}

function annAndBobInLibrary(): VoiceState {
	let voice = openRoom(newVoiceState(), 'lib', 'Library');
	voice = moveTo(voice, members, 'ann', 'lib');
	return moveTo(voice, members, 'bob', 'lib');
}

describe('who is transcribed', () => {
	it('is nobody until someone else who hears them reads captions', () => {
		const spoken = optIn(newTranscribeState(), 'ann', true);
		expect(transcribedSpeakers(spoken, newVoiceState(), members, inCall)).toEqual([]);
		const alone = readCaptions(spoken, 'ann', true);
		expect(transcribedSpeakers(alone, newVoiceState(), members, inCall)).toEqual([]);
		const read = readCaptions(spoken, 'bob', true);
		expect(transcribedSpeakers(read, newVoiceState(), members, inCall)).toEqual(['ann']);
	});

	it('is nobody whose only reader is in another room', () => {
		const state = readCaptions(optIn(newTranscribeState(), 'ann', true), 'cat', true);
		expect(transcribedSpeakers(state, annAndBobInLibrary(), members, inCall)).toEqual([]);
	});

	it('is only the people who opted in for their own voice', () => {
		expect(transcribedSpeakers(on('ann', 'cat'), newVoiceState(), members, inCall)).toEqual([
			'ann',
			'cat'
		]);
	});

	it('stops when someone opts out', () => {
		const state = optIn(on('ann', 'cat'), 'ann', false);
		expect(transcribedSpeakers(state, newVoiceState(), members, inCall)).toEqual(['cat']);
	});

	it('skips someone listening without a microphone', () => {
		const call = inCall.map((c) => (c.speaker === 'ann' ? { ...c, audio: false } : c));
		expect(transcribedSpeakers(on('ann', 'bob'), newVoiceState(), members, call)).toEqual(['bob']);
	});

	it('is nobody at night outside the Storyteller call, where nobody hears anyone', () => {
		const night = setPhase(newVoiceState(), 'night');
		expect(transcribedSpeakers(on('ann', 'bob'), night, members, inCall)).toEqual([]);
	});

	it('at night is only those in the Storyteller call', () => {
		const night = setCall(setPhase(newVoiceState(), 'night'), members, ['ann']);
		expect(transcribedSpeakers(on('ann', 'bob', STORYTELLER), night, members, inCall)).toEqual([
			STORYTELLER,
			'ann'
		]);
	});
});

describe('who reads a line', () => {
	it('in Town is everyone in Town, the speaker included', () => {
		expect(lineReaders(newVoiceState(), members, 'ann', everyone)).toEqual(everyone);
	});

	it('in a day room is only the people in that room', () => {
		expect(lineReaders(annAndBobInLibrary(), members, 'ann', everyone)).toEqual(['ann', 'bob']);
	});

	it('in a day room reaches the Storyteller only while listening in', () => {
		const listening = { ...annAndBobInLibrary(), storytellerListens: true as const };
		expect(lineReaders(listening, members, 'ann', everyone)).toEqual([STORYTELLER, 'ann', 'bob']);
	});

	it("from Town doesn't reach the people in a room", () => {
		expect(lineReaders(annAndBobInLibrary(), members, 'cat', everyone)).toEqual([
			STORYTELLER,
			'cat',
			'dan'
		]);
	});

	it('in the Storyteller call at night is only the call', () => {
		const night = setCall(setPhase(newVoiceState(), 'night'), members, ['dan']);
		expect(lineReaders(night, members, STORYTELLER, everyone)).toEqual([STORYTELLER, 'dan']);
		expect(lineReaders(night, members, 'dan', everyone)).toEqual([STORYTELLER, 'dan']);
	});

	it('that was signed is whoever sees the signer, voices or not', () => {
		const { day } = DEFAULT_COMMUNICATION;
		const silent: VoiceState = {
			...newVoiceState(),
			communication: { ...DEFAULT_COMMUNICATION, day: { ...day, voice: 'off' } }
		};
		expect(lineReaders(silent, members, 'ann', everyone)).toEqual(['ann']);
		expect(lineReaders(silent, members, 'ann', everyone, 'video')).toEqual(everyone);
	});

	it('goes only to those who heard it from start to end', () => {
		expect(readersOfLine(['ann', 'bob', 'cat'], ['bob', 'cat', 'dan'])).toEqual(['bob', 'cat']);
	});
});

describe('reading captions', () => {
	it('is each reader on their own, and the same state when nothing changes', () => {
		const state = readCaptions(newTranscribeState(), 'ann', true);
		expect(state.reading).toEqual(['ann']);
		expect(readCaptions(state, 'ann', true)).toBe(state);
		expect(readCaptions(state, 'ann', false).reading).toEqual([]);
	});
});

describe('opting in', () => {
	it('is the same state when nothing changes', () => {
		const state = on('ann');
		expect(optIn(state, 'ann', true)).toBe(state);
		expect(optIn(state, 'bob', false)).toBe(state);
	});
});
