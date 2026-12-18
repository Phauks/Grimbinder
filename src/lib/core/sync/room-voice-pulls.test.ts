import { describe, expect, it } from 'vitest';
import {
	LAYERS,
	noChanges,
	pullChanges,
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
});
