import { describe, expect, it } from 'vitest';
import {
	heardSpeakers,
	lineReaders,
	newTranscribeState,
	optIn,
	readersOfLine,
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

/** `who` agreed to their voice being written down. */
function on(...who: string[]): TranscribeState {
	return { ...newTranscribeState(), optedIn: who };
}

/** Whose microphones someone else hears, of those who agreed. */
const heard = (state: TranscribeState, voice: VoiceState, call = inCall) =>
	heardSpeakers(state.optedIn, voice, members, call);

function annAndBobInLibrary(): VoiceState {
	let voice = openRoom(newVoiceState(), 'lib', 'Library');
	voice = moveTo(voice, members, 'ann', 'lib');
	return moveTo(voice, members, 'bob', 'lib');
}

describe('who is worth recording', () => {
	it('is nobody alone in their room, whom nobody hears', () => {
		const alone = moveTo(annAndBobInLibrary(), members, 'bob', 'town');
		expect(heard(on('ann'), alone)).toEqual([]);
		expect(heard(on('ann'), annAndBobInLibrary())).toEqual(['ann']);
	});

	it('is only the people who opted in for their own voice', () => {
		expect(heard(on('ann', 'cat'), newVoiceState())).toEqual(['ann', 'cat']);
	});

	it('stops when someone opts out', () => {
		const state = optIn(on('ann', 'cat'), 'ann', false);
		expect(heard(state, newVoiceState())).toEqual(['cat']);
	});

	it('skips someone listening without a microphone', () => {
		const call = inCall.map((c) => (c.speaker === 'ann' ? { ...c, audio: false } : c));
		expect(heard(on('ann', 'bob'), newVoiceState(), call)).toEqual(['bob']);
	});

	it('is nobody at night outside the Storyteller call, where nobody hears anyone', () => {
		const night = setPhase(newVoiceState(), 'night');
		expect(heard(on('ann', 'bob'), night)).toEqual([]);
	});

	it('at night is only those in the Storyteller call', () => {
		const night = setCall(setPhase(newVoiceState(), 'night'), members, ['ann']);
		expect(heard(on('ann', 'bob', STORYTELLER), night)).toEqual([STORYTELLER, 'ann']);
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

describe('opting in', () => {
	it('is the same state when nothing changes', () => {
		const state = on('ann');
		expect(optIn(state, 'ann', true)).toBe(state);
		expect(optIn(state, 'bob', false)).toBe(state);
	});
});
