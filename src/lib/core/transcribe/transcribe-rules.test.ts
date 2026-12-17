import { describe, expect, it } from 'vitest';
import {
	lineReaders,
	newTranscribeState,
	optIn,
	readersOfLine,
	transcribedSpeakers,
	type InCall,
	type TranscribeState
} from './transcribe-rules.ts';
import {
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

function on(...who: string[]): TranscribeState {
	let state = { ...newTranscribeState(), on: true };
	for (const id of who) state = optIn(state, id, true);
	return state;
}

function annAndBobInLibrary(): VoiceState {
	let voice = openRoom(newVoiceState(), 'lib', 'Library');
	voice = moveTo(voice, members, 'ann', 'lib');
	return moveTo(voice, members, 'bob', 'lib');
}

describe('who is transcribed', () => {
	it('is nobody until the Storyteller turns it on', () => {
		const state = optIn(newTranscribeState(), 'ann', true);
		expect(transcribedSpeakers(state, newVoiceState(), members, inCall)).toEqual([]);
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
		expect(transcribedSpeakers(on('ann', 'bob'), newVoiceState(), members, call)).toEqual([
			'bob'
		]);
	});

	it('is nobody at night outside the Storyteller call, where nobody hears anyone', () => {
		const night = setPhase(newVoiceState(), 'night');
		expect(transcribedSpeakers(on('ann', 'bob'), night, members, inCall)).toEqual([]);
	});

	it('at night is only those in the Storyteller call', () => {
		const night = setCall(setPhase(newVoiceState(), 'night'), members, ['ann']);
		expect(transcribedSpeakers(on('ann', 'bob', STORYTELLER), night, members, inCall)).toEqual(
			[STORYTELLER, 'ann']
		);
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

	it('goes only to those who heard it from start to end', () => {
		expect(readersOfLine(['ann', 'bob', 'cat'], ['bob', 'cat', 'dan'])).toEqual(['bob', 'cat']);
	});
});

describe('opting in', () => {
	it('is the same state when nothing changes', () => {
		const state = on('ann');
		expect(optIn(state, 'ann', true)).toBe(state);
		expect(optIn(state, 'bob', false)).toBe(state);
	});
});
