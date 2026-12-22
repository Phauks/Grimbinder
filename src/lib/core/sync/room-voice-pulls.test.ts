import { describe, expect, it } from 'vitest';
import {
	EMPTY_RETRY_MS,
	EMPTY_TIMED_TRIES,
	LAYERS,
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
import { moveTo, newVoiceState, openRoom, STORYTELLER, TOWN, type VoiceMember } from './room-voice.ts';

const members: VoiceMember[] = [
	{ memberId: 'ann', seated: true },
	{ memberId: 'bob', seated: true }
];
const camera = (sessionId: string): Publication => ({
	sessionId,
	tracks: [
		{ name: 'mic', kind: 'audio' },
		{ name: 'cam', kind: 'video' }
	],
	connected: true
});
const publications = { ann: camera('s-ann'), bob: camera('s-bob'), [STORYTELLER]: camera('s-st') };

describe('camera pictures: small tiles and one spotlight face', () => {
	it('sends every camera small, and audio with no picture size', () => {
		const want = wantedTracks(newVoiceState(), members, publications, STORYTELLER);
		expect(want.map((t) => `${t.speaker}/${t.track}/${t.layer ?? '-'}`)).toEqual([
			'ann/mic/-',
			'bob/mic/-',
			`ann/cam/${LAYERS.small}`,
			`bob/cam/${LAYERS.small}`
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

	it('still sends the spotlit face when its tile is scrolled away', () => {
		const want = wantedTracks(newVoiceState(), members, publications, STORYTELLER, 'bob', {
			speakers: ['bob']
		});
		expect(want.filter((t) => t.track === 'cam').map((t) => t.speaker)).toEqual(['ann', 'bob']);
	});

	it('sends the spotlit face large and the rest small', () => {
		const want = wantedTracks(newVoiceState(), members, publications, STORYTELLER, 'bob');
		const cams = want.filter((t) => t.track === 'cam');
		expect(cams.map((t) => `${t.speaker}/${t.layer}`)).toEqual([
			`ann/${LAYERS.small}`,
			`bob/${LAYERS.large}`
		]);
	});

	it('swaps the picture size of a kept pull instead of closing it', () => {
		const have: Pull[] = [
			{ speaker: 'ann', track: 'mic', mid: '1' },
			{ speaker: 'ann', track: 'cam', mid: '2', layer: LAYERS.small },
			{ speaker: 'bob', track: 'mic', mid: '3' },
			{ speaker: 'bob', track: 'cam', mid: '4', layer: LAYERS.small }
		];
		const spot = pullChanges(
			have,
			wantedTracks(newVoiceState(), members, publications, STORYTELLER, 'ann')
		);
		expect(spot.add).toEqual([]);
		expect(spot.close).toEqual([]);
		expect(spot.relayer.map((r) => `${r.pull.mid}/${r.layer}`)).toEqual([`2/${LAYERS.large}`]);
		expect(noChanges(spot)).toBe(false);

		const back = pullChanges(
			have,
			wantedTracks(newVoiceState(), members, publications, STORYTELLER)
		);
		expect(noChanges(back)).toBe(true);
	});

	it("ignores a spotlight on someone the phone doesn't receive", () => {
		const want = wantedTracks(newVoiceState(), members, publications, 'ann', 'ann');
		expect(want.filter((t) => t.layer === LAYERS.large)).toEqual([]);
	});

	it('closes subscriptions on a move to another room and restores them on return', () => {
		const together = moveTo(
			moveTo(openRoom(newVoiceState(), 'lib', 'Library'), members, 'ann', 'lib', true),
			members,
			'bob',
			'lib',
			true
		);
		const listening = wantedTracks(together, members, publications, 'ann');
		const have: Pull[] = listening
			.filter((track) => track.speaker === 'bob')
			.map((track, index) => ({
				speaker: track.speaker,
				track: track.track,
				mid: String(index + 1),
				...(track.layer && { layer: track.layer })
			}));
		expect(have.map((pull) => pull.track)).toEqual(['mic', 'cam']);

		const apart = moveTo(together, members, 'bob', TOWN, true);
		const away = pullChanges(have, wantedTracks(apart, members, publications, 'ann'));
		expect(away.add).toEqual([]);
		expect(away.close.map((pull) => pull.track)).toEqual(['mic', 'cam']);

		const returned = moveTo(apart, members, 'bob', 'lib', true);
		const back = pullChanges([], wantedTracks(returned, members, publications, 'ann'));
		expect(back.close).toEqual([]);
		expect(back.add.map((track) => track.track)).toEqual(['mic', 'cam']);
	});
});

describe('tracks that send nothing are not asked for', () => {
	const tracks = [
		{ name: 'mic', kind: 'audio' as const },
		{ name: 'cam', kind: 'video' as const }
	];
	const add = [
		{ speaker: 'ann', track: 'mic', sessionId: 'a' },
		{ speaker: 'ann', track: 'cam', sessionId: 'a', layer: LAYERS.small }
	];
	const close = [{ speaker: 'ben', track: 'mic', mid: '3' }];

	it("leaves out a microphone that's off, but keeps closing what is no longer wanted", () => {
		const pubs = {
			ann: { sessionId: 'a', tracks, connected: true as const, micOff: true as const }
		};
		const changes = onlySending({ add, close, relayer: [] }, pubs, 1000);
		expect(changes.add.map((t) => t.track)).toEqual(['cam']);
		expect(changes.close).toEqual(close);
	});

	it('leaves out a track the SFU called empty, and asks again after a while', () => {
		const pubs: Record<string, Publication> = { ann: { sessionId: 'a', tracks, connected: true } };
		markEmpty(pubs.ann, 'cam', 1000);
		expect(onlySending({ add, close: [], relayer: [] }, pubs, 1000 + 5000).add).toHaveLength(1);
		expect(sendsNothing(pubs.ann, 'cam', 1000 + EMPTY_RETRY_MS)).toBe(false);
		expect(
			onlySending({ add, close: [], relayer: [] }, pubs, 1000 + EMPTY_RETRY_MS).add
		).toHaveLength(2);
		expect(nextEmptyRetry(pubs)).toBe(1000 + EMPTY_RETRY_MS);
	});

	it('waits twice as long after each refusal, and stops asking on its own after a few', () => {
		const pubs: Record<string, Publication> = { ann: { sessionId: 'a', tracks, connected: true } };
		markEmpty(pubs.ann, 'cam', 0);
		markEmpty(pubs.ann, 'cam', 0);
		expect(pubs.ann.empty?.cam).toEqual({ until: 2 * EMPTY_RETRY_MS, tries: 2 });
		for (let i = 2; i < EMPTY_TIMED_TRIES; i++) markEmpty(pubs.ann, 'cam', 0);
		expect(nextEmptyRetry(pubs)).toBeDefined();
		markEmpty(pubs.ann, 'cam', 0);
		expect(nextEmptyRetry(pubs)).toBeUndefined();
	});

	it('asks for tracks that send', () => {
		const pubs = { ann: { sessionId: 'a', tracks, connected: true as const } };
		expect(onlySending({ add, close: [], relayer: [] }, pubs, 0).add).toEqual(add);
	});
});
