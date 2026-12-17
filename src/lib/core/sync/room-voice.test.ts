import { describe, expect, it } from 'vitest';
import {
	closePlace,
	lockPlace,
	moveTo,
	newVoiceRoom,
	openPlace,
	placeOf,
	receives,
	setCall,
	setPhase,
	STORYTELLER,
	TOWN,
	voiceView,
	type VoiceMember,
	type VoiceRoom
} from './room-voice.ts';
import { noChanges, pullChanges, wantedTracks, type Publication } from './room-voice-pulls.ts';

const members: VoiceMember[] = [
	{ memberId: 'ann', seated: true },
	{ memberId: 'bob', seated: true },
	{ memberId: 'cat', seated: true },
	{ memberId: 'spec', seated: false }
];

function withLibrary(): VoiceRoom {
	return openPlace(newVoiceRoom(), 'lib', 'Library');
}

const hears = (voice: VoiceRoom, listener: string, speaker: string) =>
	receives(voice, members, listener, speaker, 'audio');

describe('day: town square and places', () => {
	it('everyone in the town square hears everyone else, and nobody hears themselves', () => {
		const voice = newVoiceRoom();
		expect(hears(voice, 'ann', 'bob')).toBe(true);
		expect(hears(voice, 'bob', STORYTELLER)).toBe(true);
		expect(hears(voice, STORYTELLER, 'cat')).toBe(true);
		expect(hears(voice, 'ann', 'ann')).toBe(false);
	});

	it('people in a place hear only each other', () => {
		let voice = withLibrary();
		voice = moveTo(voice, members, 'ann', 'lib');
		voice = moveTo(voice, members, 'bob', 'lib');
		expect(hears(voice, 'ann', 'bob')).toBe(true);
		expect(hears(voice, 'cat', 'ann')).toBe(false);
		expect(hears(voice, 'ann', 'cat')).toBe(false);
		expect(receives(voice, members, 'cat', 'bob', 'video')).toBe(false);
		// The Storyteller stays in the town square and doesn't hear the place...
		expect(hears(voice, STORYTELLER, 'ann')).toBe(false);
		expect(hears(voice, 'ann', STORYTELLER)).toBe(false);
		// ...unless listening in, and then still isn't heard there.
		voice = { ...voice, storytellerListens: true };
		expect(hears(voice, STORYTELLER, 'ann')).toBe(true);
		expect(hears(voice, 'ann', STORYTELLER)).toBe(false);
	});

	it('spectators hear the town square only and are heard only when allowed', () => {
		let voice = moveTo(withLibrary(), members, 'ann', 'lib');
		expect(hears(voice, 'spec', 'bob')).toBe(true);
		expect(hears(voice, 'spec', 'ann')).toBe(false);
		expect(hears(voice, 'bob', 'spec')).toBe(false);
		voice = { ...voice, spectatorsSpeak: true };
		expect(hears(voice, 'bob', 'spec')).toBe(true);
		// A spectator can't go to a place.
		expect(moveTo(voice, members, 'spec', 'lib')).toBe(voice);
	});

	it('someone not in the room hears nothing and is heard by nobody', () => {
		const voice = newVoiceRoom();
		expect(hears(voice, 'stranger', 'ann')).toBe(false);
		expect(hears(voice, 'ann', 'stranger')).toBe(false);
	});
});

describe('moving between places', () => {
	it('players move themselves by day, not into a locked or full place', () => {
		let voice = openPlace(newVoiceRoom(), 'nook', 'Nook', 2);
		voice = moveTo(voice, members, 'ann', 'nook');
		voice = moveTo(voice, members, 'bob', 'nook');
		expect(moveTo(voice, members, 'cat', 'nook')).toBe(voice);
		// The Storyteller may put a third person in anyway.
		expect(placeOf(moveTo(voice, members, 'cat', 'nook', true), 'cat')).toBe('nook');
		voice = lockPlace(moveTo(voice, members, 'bob', TOWN), 'nook', true);
		expect(placeOf(voice, 'bob')).toBe(TOWN);
		expect(moveTo(voice, members, 'bob', 'nook')).toBe(voice);
		// Those inside a locked place may still leave.
		expect(placeOf(moveTo(voice, members, 'ann', TOWN), 'ann')).toBe(TOWN);
	});

	it('nobody moves themselves at night, and a closed place sends its people back', () => {
		let voice = moveTo(withLibrary(), members, 'ann', 'lib');
		voice = closePlace(voice, 'lib');
		expect(placeOf(voice, 'ann')).toBe(TOWN);
		voice = setPhase(withLibrary(), 'night');
		expect(moveTo(voice, members, 'ann', 'lib')).toBe(voice);
	});

	it('a place name is trimmed and an empty one is refused', () => {
		const voice = newVoiceRoom();
		expect(openPlace(voice, 'x', '   ')).toBe(voice);
		expect(openPlace(voice, TOWN, 'Town')).toBe(voice);
		expect(openPlace(voice, 'x', '  Garden  ').places[0].name).toBe('Garden');
	});
});

describe('night and the Storyteller', () => {
	it('nightfall sends everyone home; nobody hears anyone; the Storyteller sees the seated players', () => {
		let voice = moveTo(withLibrary(), members, 'ann', 'lib');
		voice = setPhase(voice, 'night');
		expect(placeOf(voice, 'ann')).toBe(TOWN);
		expect(hears(voice, 'ann', 'bob')).toBe(false);
		expect(hears(voice, 'ann', STORYTELLER)).toBe(false);
		expect(hears(voice, STORYTELLER, 'ann')).toBe(false);
		expect(receives(voice, members, STORYTELLER, 'ann', 'video')).toBe(true);
		expect(receives(voice, members, STORYTELLER, 'spec', 'video')).toBe(false);
		expect(receives(voice, members, 'ann', 'bob', 'video')).toBe(false);
	});

	it('the Storyteller talks with the players it calls, and only they hear it', () => {
		let voice = setPhase(newVoiceRoom(), 'night');
		voice = setCall(voice, members, ['bob', 'cat', 'spec']);
		expect(voice.call).toEqual(['bob', 'cat']);
		expect(hears(voice, 'bob', STORYTELLER)).toBe(true);
		expect(hears(voice, STORYTELLER, 'bob')).toBe(true);
		expect(hears(voice, 'bob', 'cat')).toBe(true);
		expect(hears(voice, 'ann', STORYTELLER)).toBe(false);
		expect(hears(voice, 'ann', 'bob')).toBe(false);
		// Still watching the whole table.
		expect(receives(voice, members, STORYTELLER, 'ann', 'video')).toBe(true);
		expect(setCall(voice, members, []).call).toBeUndefined();
	});

	it('a call by day takes those players out of the town square', () => {
		const voice = setCall(newVoiceRoom(), members, ['ann']);
		expect(hears(voice, 'ann', STORYTELLER)).toBe(true);
		expect(hears(voice, 'bob', STORYTELLER)).toBe(false);
		expect(hears(voice, 'bob', 'ann')).toBe(false);
		expect(hears(voice, 'bob', 'cat')).toBe(true);
	});

	it('players see who the Storyteller calls by day, never at night', () => {
		const day = setCall(newVoiceRoom(), members, ['ann']);
		expect(voiceView(day, members, 'bob').call).toEqual(['ann']);
		const night = setCall(setPhase(newVoiceRoom(), 'night'), members, ['ann']);
		expect(voiceView(night, members, 'bob').call).toBeUndefined();
		expect(voiceView(night, members, 'bob').called).toBeUndefined();
		expect(voiceView(night, members, 'ann').called).toBe(true);
		expect(voiceView(night, members, STORYTELLER).call).toEqual(['ann']);
	});

	it('the view lists who is in each place by day', () => {
		const voice = moveTo(withLibrary(), members, 'cat', 'lib');
		expect(voiceView(voice, members, 'ann').people).toEqual({ lib: ['cat'] });
		expect(voiceView(voice, members, 'cat').here).toBe('lib');
	});
});

describe('tracks each phone receives', () => {
	const publications: Record<string, Publication> = {
		ann: {
			sessionId: 's-ann',
			tracks: [
				{ name: 'mic', kind: 'audio' },
				{ name: 'cam', kind: 'video' }
			]
		},
		bob: { sessionId: 's-bob', tracks: [{ name: 'mic', kind: 'audio' }] },
		[STORYTELLER]: { sessionId: 's-st', tracks: [{ name: 'mic', kind: 'audio' }] }
	};

	it('a phone receives the tracks of everyone it hears, never its own', () => {
		const want = wantedTracks(newVoiceRoom(), members, publications, 'ann');
		expect(want.map((t) => `${t.speaker}/${t.track}`)).toEqual(['bob/mic', `${STORYTELLER}/mic`]);
		expect(want[0].sessionId).toBe('s-bob');
	});

	it('moving away closes the old tracks and adds none', () => {
		const voice = moveTo(withLibrary(), members, 'bob', 'lib');
		const have = [
			{ speaker: 'ann', track: 'mic', mid: '1' },
			{ speaker: 'ann', track: 'cam', mid: '2' },
			{ speaker: STORYTELLER, track: 'mic', mid: '3' }
		];
		const changes = pullChanges(have, wantedTracks(voice, members, publications, 'bob'));
		expect(changes.add).toEqual([]);
		expect(changes.close.map((p) => p.mid)).toEqual(['1', '2', '3']);
	});

	it('nothing changes when the phone already has what it should', () => {
		const want = wantedTracks(newVoiceRoom(), members, publications, 'bob');
		const have = want.map((t, i) => ({ speaker: t.speaker, track: t.track, mid: String(i) }));
		expect(noChanges(pullChanges(have, want))).toBe(true);
	});
});
