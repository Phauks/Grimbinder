import { describe, expect, it } from 'vitest';
import { newRecordState, recordedSpeakers, switchRecording } from './record-rules.ts';
import { optIn, type InCall } from '../transcribe/transcribe-rules.ts';
import {
	moveTo,
	newVoiceState,
	openRoom,
	setPhase,
	STORYTELLER,
	type VoiceMember
} from '../sync/room-voice.ts';

const members: VoiceMember[] = [
	{ memberId: 'ann', seated: true },
	{ memberId: 'bob', seated: true },
	{ memberId: 'cat', seated: true }
];
const inCall: InCall[] = [STORYTELLER, 'ann', 'bob', 'cat'].map((speaker) => ({
	speaker,
	audio: true
}));

describe('recording switch', () => {
	it('starts a recording the first time it is turned on', () => {
		const state = switchRecording(newRecordState(), true, 'r1', 1000);
		expect(state).toEqual({ on: true, optedIn: [], recording: { id: 'r1', startedAt: 1000 } });
	});

	it('carries on the same recording when turned off and on again', () => {
		let state = switchRecording(newRecordState(), true, 'r1', 1000);
		state = switchRecording(state, false, 'r2', 2000);
		expect(state.on).toBe(false);
		state = switchRecording(state, true, 'r3', 3000);
		expect(state.recording).toEqual({ id: 'r1', startedAt: 1000 });
	});

	it('is unchanged when already so', () => {
		const state = newRecordState();
		expect(switchRecording(state, false, 'r1', 1)).toBe(state);
	});
});

describe('who is recorded', () => {
	it('is nobody until the Storyteller turns it on, whoever opted in', () => {
		const state = optIn(newRecordState(), 'ann', true);
		expect(recordedSpeakers(state, newVoiceState(), members, inCall)).toEqual([]);
	});

	it('is only the people who agreed for their own voice', () => {
		let state = switchRecording(newRecordState(), true, 'r1', 1);
		state = optIn(state, 'bob', true);
		expect(recordedSpeakers(state, newVoiceState(), members, inCall)).toEqual(['bob']);
	});

	it('leaves out someone nobody hears, such as a player alone in a day room', () => {
		let state = switchRecording(newRecordState(), true, 'r1', 1);
		state = optIn(state, 'ann', true);
		let voice = openRoom(newVoiceState(), 'lib', 'Library');
		voice = moveTo(voice, members, 'ann', 'lib');
		expect(recordedSpeakers(state, voice, members, inCall)).toEqual([]);
	});

	it('records nobody at night outside the Storyteller call', () => {
		let state = switchRecording(newRecordState(), true, 'r1', 1);
		state = optIn(state, 'ann', true);
		const night = setPhase(newVoiceState(), 'night');
		expect(recordedSpeakers(state, night, members, inCall)).toEqual([]);
	});

	it('leaves out someone whose microphone sends nothing', () => {
		let state = switchRecording(newRecordState(), true, 'r1', 1);
		state = optIn(state, 'cat', true);
		const muted = inCall.map((c) => (c.speaker === 'cat' ? { ...c, audio: false } : c));
		expect(recordedSpeakers(state, newVoiceState(), members, muted)).toEqual([]);
	});
});
