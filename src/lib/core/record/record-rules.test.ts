import { describe, expect, it } from 'vitest';
import {
	chooseOwn,
	CONSENT_WORDING,
	CONSENTS_KEPT,
	forGame,
	endGame,
	handOver,
	newRecordState,
	nextGame,
	recordedCameras,
	recordedSpeakers,
	switchRecording
} from './record-rules.ts';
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
		expect(state.on).toBe(true);
		expect(state.recording).toEqual({ id: 'r1', startedAt: 1000 });
	});

	it('carries on the same recording when turned off and on again', () => {
		let state = switchRecording(newRecordState(), true, 'r1', 1000);
		state = switchRecording(state, false, 'r2', 2000);
		expect(state.on).toBe(false);
		state = switchRecording(state, true, 'r3', 3000);
		expect(state.recording).toEqual({ id: 'r1', startedAt: 1000 });
	});

	it("starts no new recording while its owner's recordings fill their space", () => {
		const full = switchRecording(newRecordState(), true, 'r1', 1000, 'pro', 15_000_000_000);
		expect(full).toMatchObject({ on: false, full: 1000 });
		expect(full.recording).toBeUndefined();
		const started = switchRecording(full, true, 'r2', 2000, 'pro', 14_999_999_999);
		expect(started.recording).toEqual({ id: 'r2', startedAt: 2000, owner: 'pro' });
		expect(started.full).toBeUndefined();
	});

	it("carries on this game's recording whatever its owner's space holds", () => {
		let state = switchRecording(newRecordState(), true, 'r1', 1000, 'pro', 0);
		state = switchRecording(state, false, 'r2', 2000);
		state = switchRecording(state, true, 'r3', 3000, 'pro', 20_000_000_000);
		expect(state).toMatchObject({ on: true, recording: { id: 'r1' } });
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

describe('own choices', () => {
	const yes = { voice: true, camera: true, adult: true };

	it('records nothing of someone who did not say they are 18 or over', () => {
		const state = chooseOwn(newRecordState(), 'ann', { ...yes, adult: false }, 5);
		expect(state.optedIn).toEqual([]);
		expect(state.cameras).toEqual([]);
	});

	it('takes voice and camera apart, and keeps every choice with its wording', () => {
		let state = chooseOwn(newRecordState(), 'ann', { ...yes, camera: false }, 5);
		state = chooseOwn(state, 'ann', { ...yes, voice: false }, 9);
		expect(state.optedIn).toEqual([]);
		expect(state.cameras).toEqual(['ann']);
		expect(state.consents).toEqual([
			{ speaker: 'ann', voice: true, camera: false, adult: true, at: 5, wording: CONSENT_WORDING },
			{ speaker: 'ann', voice: false, camera: true, adult: true, at: 9, wording: CONSENT_WORDING }
		]);
	});

	it('records cameras only while recording is on', () => {
		const state = chooseOwn(newRecordState(), 'bob', yes, 1);
		expect(recordedCameras(state)).toEqual([]);
		expect(recordedCameras(switchRecording(state, true, 'r1', 2))).toEqual(['bob']);
	});

	it("keeps each person's first and newest choices, so flicking a switch can't fill the room", () => {
		let state = chooseOwn(newRecordState(), 'bob', yes, 0);
		for (let at = 1; at <= CONSENTS_KEPT + 5; at++) state = chooseOwn(state, 'ann', yes, at);
		const anns = state.consents.filter((c) => c.speaker === 'ann');
		expect(anns).toHaveLength(CONSENTS_KEPT);
		expect(anns[0]?.at).toBe(1);
		expect(anns.at(-1)?.at).toBe(CONSENTS_KEPT + 5);
		expect(state.consents.filter((c) => c.speaker === 'bob')).toHaveLength(1);
	});

	it('forgets every yes in the next game', () => {
		expect(nextGame()).toEqual(newRecordState());
	});
});

describe("following the room's game", () => {
	const yes = { voice: true, camera: false, adult: true };
	const on = chooseOwn(switchRecording(newRecordState(), true, 'r1', 1), 'ann', yes, 2);

	it('notes the first game without clearing what was chosen', () => {
		const state = forGame(on, 'g1', false, 3);
		expect(state.game).toBe('g1');
		expect(state.optedIn).toEqual(['ann']);
		expect(forGame(state, 'g1', false, 4)).toBe(state);
		expect(forGame(on, undefined, false, 4)).toBe(on);
	});

	it('ends the recording when the room goes back to no game', () => {
		const back = forGame(forGame(on, 'g1', false, 3), undefined, false, 6);
		expect(back.on).toBe(false);
		expect(back.endedAt).toBe(6);
		expect(forGame(back, undefined, false, 8)).toBe(back);
	});

	it('forgets every yes and the recording when a new game starts', () => {
		const state = forGame(forGame(on, 'g1', false, 3), 'g2', false, 4);
		expect(state).toEqual({ ...newRecordState(), game: 'g2' });
	});

	it('stops and ends the recording at Game over, once, and it is not carried on after', () => {
		const over = forGame(forGame(on, 'g1', false, 3), 'g1', true, 7);
		expect(over.on).toBe(false);
		expect(over.endedAt).toBe(7);
		expect(forGame(over, 'g1', true, 9)).toBe(over);
		expect(switchRecording(over, true, 'r2', 10)).toBe(over);
	});

	it('closes the end again when Game over is taken back, so the game goes on', () => {
		const over = forGame(forGame(on, 'g1', false, 3), 'g1', true, 7);
		const reopened = forGame(over, 'g1', false, 8);
		expect(reopened.endedAt).toBeUndefined();
		expect(reopened.recording).toEqual(over.recording);
		expect(switchRecording(reopened, true, 'r2', 9).on).toBe(true);
	});
});

describe('a new Storyteller taking over', () => {
	const yes = { voice: true, camera: true, adult: true };
	const both = chooseOwn(chooseOwn(newRecordState(), STORYTELLER, yes, 1), 'ann', yes, 2);

	it("notes the first Storyteller device, and doesn't pass their yes to the next", () => {
		const first = handOver(both, 'host-a');
		expect(first.optedIn).toEqual([STORYTELLER, 'ann']);
		expect(handOver(first, 'host-a')).toBe(first);
		const next = handOver(first, 'host-b');
		expect(next.optedIn).toEqual(['ann']);
		expect(next.cameras).toEqual(['ann']);
		expect(next.host).toBe('host-b');
	});
});

describe("the owner's download", () => {
	const started = switchRecording(newRecordState(), true, 'r1', 1, 'acct-pro');

	it('keeps the payer from when recording started', () => {
		expect(started.recording?.owner).toBe('acct-pro');
	});

	it('counts the first end only', () => {
		expect(endGame(endGame(started, 50), 90).endedAt).toBe(50);
	});
});
