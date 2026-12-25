import { describe, expect, it } from 'vitest';
import {
	CAMERA,
	EMPTY_RETRY_MS,
	EMPTY_TIMED_TRIES,
	markEmpty,
	nextEmptyRetry,
	noChanges,
	onlySending,
	pullChanges,
	sendsNothing,
	wantedTracks,
	type Publication,
	type Pull
} from './room-voice-pulls.ts';
import { newVoiceState, STORYTELLER, type VoiceMember } from './room-voice.ts';

const members: VoiceMember[] = [
	{ memberId: 'ann', seated: true },
	{ memberId: 'bob', seated: true }
];
const camera = (sessionId: string): Publication => ({
	sessionId,
	tracks: [
		{ name: 'mic', kind: 'audio' },
		{ name: CAMERA.small, kind: 'video' },
		{ name: CAMERA.large, kind: 'video' }
	],
	connected: true
});
const publications = { ann: camera('s-ann'), bob: camera('s-bob'), [STORYTELLER]: camera('s-st') };

describe('camera pictures: small tiles and one spotlight face', () => {
	it('sends every camera small, once, beside its voice', () => {
		const want = wantedTracks(newVoiceState(), members, publications, STORYTELLER);
		expect(want.map((t) => `${t.speaker}/${t.track}`)).toEqual([
			'ann/mic',
			'bob/mic',
			'ann/cam',
			'bob/cam'
		]);
	});

	it('sends nobody a camera that is off, only its voice', () => {
		const off = { ...publications, bob: { ...camera('s-bob'), cameraOff: true as const } };
		const want = wantedTracks(newVoiceState(), members, off, STORYTELLER, 'bob');
		expect(want.map((t) => `${t.speaker}/${t.track}`)).toEqual(['ann/mic', 'bob/mic', 'ann/cam']);
	});

	// Trevor, 2026-12-18: "I wanna reduce that" (each phone's data in a call).
	it('sends no camera a phone cannot see, but still the voice', () => {
		const scrolled = wantedTracks(newVoiceState(), members, publications, STORYTELLER, undefined, {
			speakers: ['ann']
		});
		expect(scrolled.map((t) => `${t.speaker}/${t.track}`)).toEqual([
			'ann/mic',
			'bob/mic',
			'bob/cam'
		]);
		const away = wantedTracks(newVoiceState(), members, publications, STORYTELLER, 'bob', {
			all: true
		});
		expect(away.map((t) => `${t.speaker}/${t.track}`)).toEqual(['ann/mic', 'bob/mic']);
	});

	it('shows a face big from its small picture while its connection is slow', () => {
		const slow = { ...publications, bob: { ...camera('s-bob'), slow: true as const } };
		const want = wantedTracks(newVoiceState(), members, slow, 'ann', 'bob');
		expect(want.map((t) => `${t.speaker}/${t.track}`)).toContain('bob/cam');
		expect(want.map((t) => t.track)).not.toContain(CAMERA.large);
	});

	it('sends the one camera a small call window shows while the app is away, always small', () => {
		const want = wantedTracks(newVoiceState(), members, publications, STORYTELLER, 'bob', {
			all: true,
			but: 'bob'
		});
		expect(want.map((t) => `${t.speaker}/${t.track}`)).toEqual(['ann/mic', 'bob/mic', 'bob/cam']);
	});

	it('still sends the spotlit face when its tile is scrolled away', () => {
		const want = wantedTracks(newVoiceState(), members, publications, STORYTELLER, 'bob', {
			speakers: ['bob']
		});
		expect(want.filter((t) => t.track !== 'mic').map((t) => t.speaker)).toEqual(['ann', 'bob']);
	});

	it('sends the spotlit face large and the rest small', () => {
		const want = wantedTracks(newVoiceState(), members, publications, STORYTELLER, 'bob');
		const cams = want.filter((t) => t.track !== 'mic');
		expect(cams.map((t) => `${t.speaker}/${t.track}`)).toEqual(['ann/cam', 'bob/cam-large']);
	});

	it('keeps the old picture until the new size is there, then closes it', () => {
		const have: Pull[] = [
			{ speaker: 'ann', track: 'mic', mid: '1' },
			{ speaker: 'ann', track: 'cam', mid: '2' },
			{ speaker: 'bob', track: 'mic', mid: '3' },
			{ speaker: 'bob', track: 'cam', mid: '4' }
		];
		const big = wantedTracks(newVoiceState(), members, publications, STORYTELLER, 'ann');
		const spot = pullChanges(have, big);
		expect(spot.add.map((t) => `${t.speaker}/${t.track}`)).toEqual(['ann/cam-large']);
		expect(spot.close).toEqual([]);
		expect(spot.replaced.map((p) => p.mid)).toEqual(['2']);

		const both = [...have, { speaker: 'ann', track: 'cam-large', mid: '5' }];
		const after = pullChanges(both, big);
		expect(after.add).toEqual([]);
		expect(after.close.map((p) => p.mid)).toEqual(['2']);
		expect(after.replaced).toEqual([]);

		const small = wantedTracks(newVoiceState(), members, publications, STORYTELLER);
		expect(noChanges(pullChanges(have, small))).toBe(true);
	});

	it('closes a camera no longer wanted at once, whatever its size', () => {
		const have: Pull[] = [
			{ speaker: 'ann', track: 'cam-large', mid: '2' },
			{ speaker: 'bob', track: 'cam', mid: '4' }
		];
		const off = { ...publications, ann: { ...camera('s-ann'), cameraOff: true as const } };
		const want = wantedTracks(newVoiceState(), members, off, STORYTELLER, 'ann');
		expect(pullChanges(have, want).close.map((p) => p.mid)).toEqual(['2']);
	});

	it("ignores a spotlight on someone the phone doesn't receive", () => {
		const want = wantedTracks(newVoiceState(), members, publications, 'ann', 'ann');
		expect(want.filter((t) => t.track === CAMERA.large)).toEqual([]);
	});
});

describe('tracks that send nothing are not asked for', () => {
	const tracks = [
		{ name: 'mic', kind: 'audio' as const },
		{ name: 'cam', kind: 'video' as const }
	];
	const add = [
		{ speaker: 'ann', track: 'mic', sessionId: 'a' },
		{ speaker: 'ann', track: 'cam', sessionId: 'a' }
	];
	const close = [{ speaker: 'ben', track: 'mic', mid: '3' }];

	it("leaves out a microphone that's off, but keeps closing what is no longer wanted", () => {
		const pubs = {
			ann: { sessionId: 'a', tracks, connected: true as const, micOff: true as const }
		};
		const changes = onlySending({ add, close, replaced: [] }, pubs, 1000);
		expect(changes.add.map((t) => t.track)).toEqual(['cam']);
		expect(changes.close).toEqual(close);
	});

	it('leaves out a track the SFU called empty, and asks again after a while', () => {
		const pubs: Record<string, Publication> = { ann: { sessionId: 'a', tracks, connected: true } };
		markEmpty(pubs.ann, 'cam', 1000);
		expect(onlySending({ add, close: [], replaced: [] }, pubs, 1000 + 5000).add).toHaveLength(1);
		expect(sendsNothing(pubs.ann, 'cam', 1000 + EMPTY_RETRY_MS)).toBe(false);
		expect(
			onlySending({ add, close: [], replaced: [] }, pubs, 1000 + EMPTY_RETRY_MS).add
		).toHaveLength(2);
		expect(nextEmptyRetry(pubs, 0)).toBe(1000 + EMPTY_RETRY_MS);
	});

	it('waits twice as long after each refusal, and stops asking on its own after a few', () => {
		const pubs: Record<string, Publication> = { ann: { sessionId: 'a', tracks, connected: true } };
		markEmpty(pubs.ann, 'cam', 0);
		markEmpty(pubs.ann, 'cam', 0);
		expect(pubs.ann.empty?.cam).toEqual({ until: 2 * EMPTY_RETRY_MS, tries: 2 });
		for (let i = 2; i < EMPTY_TIMED_TRIES; i++) markEmpty(pubs.ann, 'cam', 0);
		expect(nextEmptyRetry(pubs, 0)).toBeDefined();
		markEmpty(pubs.ann, 'cam', 0);
		expect(nextEmptyRetry(pubs, 0)).toBeUndefined();
	});

	// A camera called empty, then turned off, is wanted by nobody: its timer must not run for ever.
	it('sets no timer for a time that has passed', () => {
		const pubs: Record<string, Publication> = { ann: { sessionId: 'a', tracks, connected: true } };
		markEmpty(pubs.ann, 'cam', 0);
		expect(nextEmptyRetry(pubs, EMPTY_RETRY_MS)).toBeUndefined();
	});

	it('asks for tracks that send', () => {
		const pubs = { ann: { sessionId: 'a', tracks, connected: true as const } };
		expect(onlySending({ add, close: [], replaced: [] }, pubs, 0).add).toEqual(add);
	});
});
