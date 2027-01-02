import { describe, expect, it } from 'vitest';
import {
	allToTown,
	cantSend,
	DEFAULT_COMMUNICATION,
	hasCall,
	closeRoom,
	coStoryteller,
	lockRoom,
	moveTo,
	newVoiceState,
	openRoom,
	outOfPlaces,
	renameRoom,
	setRoomLook,
	roomOf,
	receives,
	setCall,
	setMovementLocked,
	setPhase,
	setRoomCap,
	setRoomCount,
	silenced,
	STORYTELLER,
	switchCall,
	callInApp,
	callOutside,
	hasMedia,
	chatOn,
	TOWN,
	voiceView,
	type Communication,
	type VoiceMember,
	type VoiceState
} from './room-voice.ts';
import { canChat, chatRecipients } from './room-chat.ts';
import {
	canReceive,
	noChanges,
	pullChanges,
	wantedTracks,
	type Publication
} from './room-voice-pulls.ts';

const members: VoiceMember[] = [
	{ memberId: 'ann', seated: true },
	{ memberId: 'bob', seated: true },
	{ memberId: 'cat', seated: true },
	{ memberId: 'spec', seated: false }
];

function withLibrary(): VoiceState {
	return openRoom(newVoiceState(), 'lib', 'Library');
}

const hears = (voice: VoiceState, listener: string, speaker: string) =>
	receives(voice, members, listener, speaker, 'audio');

describe('day: Town and rooms', () => {
	it('everyone in Town hears everyone else, and nobody hears themselves', () => {
		const voice = newVoiceState();
		expect(hears(voice, 'ann', 'bob')).toBe(true);
		expect(hears(voice, 'bob', STORYTELLER)).toBe(true);
		expect(hears(voice, STORYTELLER, 'cat')).toBe(true);
		expect(hears(voice, 'ann', 'ann')).toBe(false);
	});

	it('people in a room hear only each other', () => {
		let voice = withLibrary();
		voice = moveTo(voice, members, 'ann', 'lib');
		voice = moveTo(voice, members, 'bob', 'lib');
		expect(hears(voice, 'ann', 'bob')).toBe(true);
		expect(hears(voice, 'cat', 'ann')).toBe(false);
		expect(hears(voice, 'ann', 'cat')).toBe(false);
		expect(receives(voice, members, 'cat', 'bob', 'video')).toBe(false);
		// The Storyteller stays in Town and doesn't hear the room...
		expect(hears(voice, STORYTELLER, 'ann')).toBe(false);
		expect(hears(voice, 'ann', STORYTELLER)).toBe(false);
		// ...unless listening in, and then still isn't heard there.
		voice = { ...voice, storytellerListens: true };
		expect(hears(voice, STORYTELLER, 'ann')).toBe(true);
		expect(hears(voice, 'ann', STORYTELLER)).toBe(false);
	});

	it('shows a place to everyone elsewhere as the game or the Storyteller says', () => {
		const seen = (placesSeen: Communication['placesSeen']) => ({
			...moveTo(moveTo(withLibrary(), members, 'ann', 'lib'), members, 'bob', 'lib'),
			communication: { ...DEFAULT_COMMUNICATION, placesSeen }
		});
		// Their cameras, never their voices; those inside get nothing of Town.
		const video = seen('video');
		for (const who of ['cat', 'spec', STORYTELLER]) {
			expect(receives(video, members, who, 'ann', 'video')).toBe(true);
			expect(hears(video, who, 'ann')).toBe(false);
		}
		expect(receives(video, members, 'ann', 'cat', 'video')).toBe(false);
		expect(voiceView(seen('shown'), members, 'cat').people).toEqual({ lib: ['ann', 'bob'] });
		// Hidden: a player elsewhere is told only that it's full, and the Storyteller everything.
		const hidden = setRoomCap(seen('hidden'), 'lib', 2);
		expect(receives(hidden, members, 'cat', 'ann', 'video')).toBe(false);
		expect(voiceView(hidden, members, 'cat')).toMatchObject({
			people: {},
			unseen: { full: ['lib'] }
		});
		expect(voiceView(hidden, members, 'ann').people).toEqual({ lib: ['ann', 'bob'] });
		expect(voiceView(hidden, members, STORYTELLER).unseen).toBeUndefined();
	});

	it('spectators hear Town only and are heard only when allowed', () => {
		let voice = moveTo(withLibrary(), members, 'ann', 'lib');
		expect(hears(voice, 'spec', 'bob')).toBe(true);
		expect(hears(voice, 'spec', 'ann')).toBe(false);
		expect(hears(voice, 'bob', 'spec')).toBe(false);
		// Each its own rule of the game (Trevor, 2026-12-22): talking doesn't bring the camera.
		const may = (rules: Partial<Communication>) => ({
			...voice,
			communication: { ...DEFAULT_COMMUNICATION, ...rules }
		});
		voice = may({ spectatorVoice: true });
		expect(hears(voice, 'bob', 'spec')).toBe(true);
		expect(receives(voice, members, 'bob', 'spec', 'video')).toBe(false);
		voice = may({ spectatorVideo: true });
		expect(hears(voice, 'bob', 'spec')).toBe(false);
		expect(receives(voice, members, 'bob', 'spec', 'video')).toBe(true);
		// A spectator can't go to a room.
		expect(moveTo(voice, members, 'spec', 'lib')).toBe(voice);
	});

	it('tells a spectator what they may not send, and a player nothing', () => {
		const voice = newVoiceState();
		expect(cantSend(voice, members, 'spec')).toEqual(['audio', 'video']);
		const communication = { ...DEFAULT_COMMUNICATION, spectatorVoice: true };
		expect(cantSend({ ...voice, communication }, members, 'spec')).toEqual(['video']);
		for (const who of ['ann', STORYTELLER]) expect(cantSend(voice, members, who)).toEqual([]);
		// Playing, with no seat of their own yet (a party game's lobby).
		expect(cantSend(voice, [{ memberId: 'dee', seated: true }], 'dee')).toEqual([]);
	});

	it('someone not in the room hears nothing and is heard by nobody', () => {
		const voice = newVoiceState();
		expect(hears(voice, 'stranger', 'ann')).toBe(false);
		expect(hears(voice, 'ann', 'stranger')).toBe(false);
	});
});

describe('moving between rooms', () => {
	it('players move themselves by day, not into a locked or full room', () => {
		let voice = openRoom(newVoiceState(), 'nook', 'Nook', 2);
		voice = moveTo(voice, members, 'ann', 'nook');
		voice = moveTo(voice, members, 'bob', 'nook');
		expect(moveTo(voice, members, 'cat', 'nook')).toBe(voice);
		// The Storyteller may put a third person in anyway.
		expect(roomOf(moveTo(voice, members, 'cat', 'nook', true), 'cat')).toBe('nook');
		voice = lockRoom(moveTo(voice, members, 'bob', TOWN), 'nook', true);
		expect(roomOf(voice, 'bob')).toBe(TOWN);
		expect(moveTo(voice, members, 'bob', 'nook')).toBe(voice);
		// Those inside a locked room may still leave.
		expect(roomOf(moveTo(voice, members, 'ann', TOWN), 'ann')).toBe(TOWN);
	});

	it('the Storyteller can move a player to any room and call everyone back to Town', () => {
		let voice = openRoom(withLibrary(), 'nook', 'Nook');
		voice = lockRoom(voice, 'nook', true);
		voice = moveTo(voice, members, 'ann', 'nook', true);
		voice = moveTo(voice, members, 'bob', 'lib', true);
		expect(roomOf(voice, 'ann')).toBe('nook');
		expect(roomOf(voice, 'bob')).toBe('lib');
		voice = allToTown(voice);
		expect(roomOf(voice, 'ann')).toBe(TOWN);
		expect(roomOf(voice, 'bob')).toBe(TOWN);
		// The rooms stay open.
		expect(voice.rooms.map((r) => r.id)).toEqual(['lib', 'nook']);
	});

	it('the Storyteller goes into a room, where those in it see and hear them, and is called back', () => {
		let voice = moveTo(withLibrary(), members, 'ann', 'lib');
		voice = moveTo(voice, members, STORYTELLER, 'lib', true);
		expect(hears(voice, 'ann', STORYTELLER)).toBe(true);
		expect(hears(voice, STORYTELLER, 'ann')).toBe(true);
		expect(hears(voice, 'bob', STORYTELLER)).toBe(false);
		expect(voiceView(voice, members, 'bob').people).toEqual({ lib: [STORYTELLER, 'ann'] });
		expect(voiceView(voice, members, STORYTELLER).here).toBe('lib');
		expect(voiceView(allToTown(voice), members, STORYTELLER).here).toBe(TOWN);
		expect(setPhase(voice, 'night').at).toEqual({});
	});

	it('the Storyteller takes nobody’s place in a room that is nearly full', () => {
		let voice = openRoom(newVoiceState(), 'porch', 'Porch', 2);
		voice = moveTo(voice, members, STORYTELLER, 'porch', true);
		voice = moveTo(voice, members, 'ann', 'porch');
		voice = moveTo(voice, members, 'bob', 'porch');
		expect(roomOf(voice, 'bob')).toBe('porch');
		expect(roomOf(moveTo(voice, members, 'cat', 'porch'), 'cat')).toBe(TOWN);
	});

	it('the Storyteller renames a room; its people stay', () => {
		const voice = moveTo(withLibrary(), members, 'ann', 'lib');
		const renamed = renameRoom(voice, 'lib', '  Porch ');
		expect(renamed.rooms).toEqual([{ id: 'lib', name: 'Porch' }]);
		expect(roomOf(renamed, 'ann')).toBe('lib');
		expect(renameRoom(voice, 'lib', ' ')).toBe(voice);
		expect(renameRoom(voice, 'gone', 'Porch')).toBe(voice);
	});
	it('gives a place its background and takes it away', () => {
		const voice = setRoomLook(openRoom(newVoiceState(), 'lib', 'Library'), 'lib', 'a'.repeat(64));
		expect(voice.rooms).toEqual([{ id: 'lib', name: 'Library', look: 'a'.repeat(64) }]);
		expect(setRoomLook(voice, 'gone', undefined)).toBe(voice);
		expect(setRoomLook(voice, 'lib', undefined).rooms).toEqual([{ id: 'lib', name: 'Library' }]);
	});

	it('when the Storyteller controls movement, players can no longer move themselves', () => {
		const voice = setMovementLocked(withLibrary(), true);
		expect(moveTo(voice, members, 'ann', 'lib')).toBe(voice);
		expect(roomOf(moveTo(voice, members, 'ann', 'lib', true), 'ann')).toBe('lib');
		expect(voiceView(voice, members, 'ann').movementLocked).toBe(true);
		const free = setMovementLocked(voice, false);
		expect(roomOf(moveTo(free, members, 'ann', 'lib'), 'ann')).toBe('lib');
	});

	it('tells every phone how the game lets people talk', () => {
		expect(voiceView(withLibrary(), members, 'ann').communication).toEqual(DEFAULT_COMMUNICATION);
		const kept = {
			...withLibrary(),
			communication: { ...DEFAULT_COMMUNICATION, chatOnMove: 'keep' as const }
		};
		expect(voiceView(kept, members, 'ann').communication.chatOnMove).toBe('keep');
		expect(voiceView(kept, members, STORYTELLER).communication.chatOnMove).toBe('keep');
	});

	it('nobody moves themselves at night, and a closed room sends its people back', () => {
		let voice = moveTo(withLibrary(), members, 'ann', 'lib');
		voice = closeRoom(voice, 'lib');
		expect(roomOf(voice, 'ann')).toBe(TOWN);
		voice = setPhase(withLibrary(), 'night');
		expect(moveTo(voice, members, 'ann', 'lib')).toBe(voice);
	});

	it('takes a player’s follower along, who hears those there and is heard by nobody', () => {
		const people = members.map((m) => (m.memberId === 'spec' ? { ...m, alongRooms: 'ann' } : m));
		const rules = { ...DEFAULT_COMMUNICATION, spectatorVoice: true, spectatorChat: true };
		const lib = setRoomCap({ ...withLibrary(), communication: rules }, 'lib', 2);
		const two = moveTo(moveTo(lib, people, 'ann', 'lib'), people, 'bob', 'lib');
		const gets = (voice: VoiceState, listener: string, speaker: string) =>
			receives(voice, people, listener, speaker, 'audio');
		// Not before everyone there is known to have no block with them.
		expect(voiceView(two, people, 'spec').here).toBe(TOWN);
		const unsure = { ...two, cleared: { spec: ['ann'] } };
		expect(voiceView(unsure, people, 'spec').here).toBe(TOWN);

		const on = lockRoom({ ...two, cleared: { spec: ['ann', 'bob'] } }, 'lib', true);
		expect(voiceView(on, people, 'spec')).toMatchObject({ here: 'lib', along: { lib: ['spec'] } });
		expect(['ann', 'bob', 'cat', STORYTELLER].map((who) => gets(on, 'spec', who))).toEqual([
			true,
			true,
			false,
			false
		]);
		const listening: VoiceState = { ...on, storytellerListens: true };
		for (const who of ['ann', 'bob', 'cat', STORYTELLER])
			expect(gets(listening, who, 'spec')).toBe(false);
		expect(canChat(on, people, 'spec')).toBe(false);
		expect(chatRecipients(on, people, 'bob', ['ann', 'cat', 'spec'])).toEqual(['ann', 'spec']);

		// Out of it with the player: to Town, called by the Storyteller, at night.
		for (const gone of [
			moveTo(on, people, 'ann', TOWN),
			setCall(on, people, ['ann']),
			setPhase(on, 'night')
		]) {
			expect(voiceView(gone, people, 'spec')).toMatchObject({ here: TOWN });
			expect(voiceView(gone, people, 'bob')).not.toHaveProperty('along');
			expect(gets(gone, 'spec', 'bob')).toBe(gone.phase === 'day' && roomOf(gone, 'bob') === TOWN);
		}
	});

	it('says who came along to a room before anyone goes in, as far as the game shows it', () => {
		const people = members.map((m) => (m.memberId === 'spec' ? { ...m, alongRooms: 'ann' } : m));
		const on = { ...moveTo(withLibrary(), people, 'ann', 'lib'), cleared: { spec: ['ann'] } };
		for (const who of ['ann', 'cat', 'spec', STORYTELLER])
			expect(voiceView(on, people, who).along).toEqual({ lib: ['spec'] });
		const hidden: VoiceState = {
			...on,
			communication: { ...DEFAULT_COMMUNICATION, placesSeen: 'hidden' }
		};
		expect(voiceView(hidden, people, 'ann').along).toEqual({ lib: ['spec'] });
		// Elsewhere a player learns that there may be followers, not where.
		const cat = voiceView(hidden, people, 'cat');
		expect(cat).not.toHaveProperty('along');
		expect(cat.unseen).toEqual({ full: [], followers: true });
		expect(voiceView(hidden, members, 'cat').unseen).toEqual({ full: [] });
	});

	it('the Storyteller sets how many rooms there are; extra rooms send their people to Town', () => {
		let n = 0;
		const newId = () => `r${++n}`;
		const name = (i: number) => `Room ${i}`;
		let voice = setRoomCount(newVoiceState(), 3, newId, name);
		expect(voice.rooms.map((room) => room.name)).toEqual(['Room 1', 'Room 2', 'Room 3']);
		voice = moveTo(voice, members, 'ann', 'r3');
		voice = moveTo(voice, members, 'bob', 'r1');
		voice = setRoomCount(voice, 1, newId, name);
		expect(voice.rooms.map((room) => room.id)).toEqual(['r1']);
		expect(roomOf(voice, 'ann')).toBe(TOWN);
		expect(roomOf(voice, 'bob')).toBe('r1');
		expect(setRoomCount(voice, 99, newId, name).rooms).toHaveLength(12);
		expect(setRoomCount(voice, 2.5, newId, name)).toBe(voice);
	});

	it('a room can hold a set number of people; the Storyteller can still move someone in', () => {
		let voice = setRoomCap(withLibrary(), 'lib', 2);
		voice = moveTo(voice, members, 'ann', 'lib');
		voice = moveTo(voice, members, 'bob', 'lib');
		expect(roomOf(moveTo(voice, members, 'cat', 'lib'), 'cat')).toBe(TOWN);
		expect(roomOf(moveTo(voice, members, 'cat', 'lib', true), 'cat')).toBe('lib');
		expect(setRoomCap(voice, 'lib', 1)).toBe(voice);
		const open = setRoomCap(voice, 'lib', undefined);
		expect(roomOf(moveTo(open, members, 'cat', 'lib'), 'cat')).toBe('lib');
	});

	it('a room name is trimmed and an empty one is refused', () => {
		const voice = newVoiceState();
		expect(openRoom(voice, 'x', '   ')).toBe(voice);
		expect(openRoom(voice, TOWN, 'Town')).toBe(voice);
		expect(openRoom(voice, 'x', '  Garden  ').rooms[0].name).toBe('Garden');
	});
});

describe('night and the Storyteller', () => {
	it('nightfall sends everyone home; nobody hears anyone; the Storyteller sees the seated players', () => {
		let voice = moveTo(withLibrary(), members, 'ann', 'lib');
		voice = setPhase(voice, 'night');
		expect(roomOf(voice, 'ann')).toBe(TOWN);
		expect(hears(voice, 'ann', 'bob')).toBe(false);
		expect(hears(voice, 'ann', STORYTELLER)).toBe(false);
		expect(hears(voice, STORYTELLER, 'ann')).toBe(false);
		expect(receives(voice, members, STORYTELLER, 'ann', 'video')).toBe(true);
		expect(receives(voice, members, STORYTELLER, 'spec', 'video')).toBe(false);
		expect(receives(voice, members, 'ann', 'bob', 'video')).toBe(false);
	});

	it('the Storyteller talks with the players it calls, and only they hear it', () => {
		let voice = setPhase(newVoiceState(), 'night');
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

	it('a call by day takes those players out of Town', () => {
		const voice = setCall(newVoiceState(), members, ['ann']);
		expect(hears(voice, 'ann', STORYTELLER)).toBe(true);
		expect(hears(voice, 'bob', STORYTELLER)).toBe(false);
		expect(hears(voice, 'bob', 'ann')).toBe(false);
		expect(hears(voice, 'bob', 'cat')).toBe(true);
	});

	it('players see who the Storyteller calls by day, never at night', () => {
		const day = setCall(newVoiceState(), members, ['ann']);
		expect(voiceView(day, members, 'bob').call).toEqual(['ann']);
		const night = setCall(setPhase(newVoiceState(), 'night'), members, ['ann']);
		expect(voiceView(night, members, 'bob').call).toBeUndefined();
		expect(voiceView(night, members, 'bob').called).toBeUndefined();
		expect(voiceView(night, members, 'ann').called).toBe(true);
		expect(voiceView(night, members, STORYTELLER).call).toEqual(['ann']);
	});

	it('the view lists who is in each room by day', () => {
		const voice = moveTo(withLibrary(), members, 'cat', 'lib');
		expect(voiceView(voice, members, 'ann').people).toEqual({ lib: ['cat'] });
		expect(voiceView(voice, members, 'cat').here).toBe('lib');
	});
});

describe('several Storytellers', () => {
	const RILEY = coStoryteller('riley');

	it('each is heard by day, and hears whoever the Storyteller calls', () => {
		const day = setPhase(newVoiceState(), 'day');
		for (const who of ['ann', 'bob', STORYTELLER]) {
			expect(hears(day, who, RILEY)).toBe(true);
			expect(hears(day, RILEY, who)).toBe(true);
		}
		const call = setCall(setPhase(day, 'night'), members, ['ann']);
		expect(hears(call, RILEY, 'ann')).toBe(true);
		expect(hears(call, 'ann', RILEY)).toBe(true);
		expect(hears(call, RILEY, 'bob')).toBe(false);
		expect(hears(call, 'bob', RILEY)).toBe(false);
	});

	it('hear each other by night, when no player hears them', () => {
		const night = setPhase(newVoiceState(), 'night');
		expect(hears(night, STORYTELLER, RILEY)).toBe(true);
		expect(hears(night, RILEY, STORYTELLER)).toBe(true);
		expect(hears(night, 'ann', RILEY)).toBe(false);
	});

	it('each goes to a place of their own, seen and heard there', () => {
		const voice = moveTo(moveTo(withLibrary(), members, 'ann', 'lib'), members, RILEY, 'lib', true);
		expect(voiceView(voice, members, 'bob').people).toEqual({ lib: [RILEY, 'ann'] });
		expect(voiceView(voice, members, RILEY).here).toBe('lib');
		expect(voiceView(voice, members, STORYTELLER).here).toBe(TOWN);
		expect(hears(voice, 'ann', RILEY)).toBe(true);
		expect(hears(voice, 'bob', RILEY)).toBe(false);
		expect(hears(voice, STORYTELLER, RILEY)).toBe(false);
		const left = outOfPlaces(voice, (who) => who === RILEY);
		expect(voiceView(left, members, 'bob').people).toEqual({ lib: ['ann'] });
		expect(outOfPlaces(left, (who) => who === RILEY)).toBe(left);
	});

	it('each sees the call as the Storyteller does', () => {
		const call = setCall(setPhase(newVoiceState(), 'night'), members, ['ann']);
		expect(voiceView(call, members, RILEY)).toEqual(voiceView(call, members, STORYTELLER));
	});
});

describe('tracks each phone receives', () => {
	const publications: Record<string, Publication> = {
		ann: {
			sessionId: 's-ann',
			tracks: [
				{ name: 'mic', kind: 'audio' },
				{ name: 'cam', kind: 'video' }
			],
			connected: true
		},
		bob: { sessionId: 's-bob', tracks: [{ name: 'mic', kind: 'audio' }], connected: true },
		[STORYTELLER]: {
			sessionId: 's-st',
			tracks: [{ name: 'mic', kind: 'audio' }],
			connected: true
		}
	};

	it('a phone receives the tracks of everyone it hears, never its own', () => {
		const want = wantedTracks(newVoiceState(), members, publications, 'ann');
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

	it('tracks come only from devices whose connection is up, and go only to those', () => {
		const joining = {
			...publications,
			cat: { sessionId: 's-cat', tracks: publications.bob.tracks }
		};
		const want = wantedTracks(newVoiceState(), members, joining, 'ann');
		expect(want.map((t) => t.speaker)).toEqual(['bob', STORYTELLER]);
		expect(canReceive(joining.cat, [])).toBe(false);
		expect(canReceive(publications.bob, [])).toBe(true);
		// A listen-only device has no connection until the room's first offer opens one.
		const listening: Publication = { sessionId: 's-l', tracks: [] };
		expect(canReceive(listening, [])).toBe(true);
		expect(canReceive(listening, [{ speaker: 'ann', track: 'mic', mid: '1' }])).toBe(false);
	});

	it('nothing changes when the phone already has what it should', () => {
		const want = wantedTracks(newVoiceState(), members, publications, 'bob');
		const have = want.map((t, i) => ({ speaker: t.speaker, track: t.track, mid: String(i) }));
		expect(noChanges(pullChanges(have, want))).toBe(true);
	});
});

// Trevor, 2026-12-17: "make voice and video separate controls, a game can have one but not the
// other, ex) charades, audio only games".
describe('voice and video apart', () => {
	it('turning one on starts the call with only that one', () => {
		const charades = switchCall(undefined, true, 'video')!;
		expect(receives(charades, members, 'ann', 'bob', 'video')).toBe(true);
		expect(receives(charades, members, 'ann', 'bob', 'audio')).toBe(false);
	});

	it('turning one off keeps the other; all of voice, video and chat off ends it', () => {
		const audioOnly = switchCall(newVoiceState(), false, 'video')!;
		expect(receives(audioOnly, members, 'ann', 'bob', 'audio')).toBe(true);
		expect(receives(audioOnly, members, 'ann', 'bob', 'video')).toBe(false);
		expect(switchCall(audioOnly, true, 'video')).toEqual(newVoiceState());
		const chatOnly = switchCall(audioOnly, false, 'audio')!;
		expect(hasMedia(chatOnly)).toBe(false);
		expect(chatOn(chatOnly)).toBe(true);
		expect(switchCall(chatOnly, false, 'chat')).toBeUndefined();
	});

	it('turning chat on alone starts no call for phones to connect to', () => {
		const chatOnly = switchCall(undefined, true, 'chat')!;
		expect(hasMedia(chatOnly)).toBe(false);
		expect(receives(chatOnly, members, 'ann', 'bob', 'audio')).toBe(false);
		expect(hasMedia(switchCall(undefined, true, 'audio'))).toBe(true);
		expect(chatOn(switchCall(undefined, true, 'audio'))).toBe(false);
	});

	it('the whole call turns on or off with no kind', () => {
		expect(switchCall(undefined, true)).toEqual(newVoiceState());
		expect(switchCall(newVoiceState(), false)).toBeUndefined();
	});

	it('video off is never pulled', () => {
		const audioOnly = switchCall(newVoiceState(), false, 'video')!;
		const publications: Record<string, Publication> = {
			bob: {
				sessionId: 's-bob',
				tracks: [
					{ name: 'mic', kind: 'audio' },
					{ name: 'cam', kind: 'video' }
				],
				connected: true
			}
		};
		const want = wantedTracks(audioOnly, members, publications, 'ann');
		expect(want.map((t) => t.track)).toEqual(['mic']);
	});
});

describe('an external call (Trevor, 2026-12-22 and 2027-01-02)', () => {
	const link = 'https://discord.gg/aB3xyz';

	it.each([link, undefined])(
		'nobody hears or sees anyone here, and chat stays as it was, with link %s',
		(to) => {
			const away = callOutside(newVoiceState(), to);
			expect(away.external).toBe(true);
			expect(away.discord).toBe(to);
			expect(hasMedia(away)).toBe(false);
			expect(chatOn(away)).toBe(true);
			expect(chatOn(callOutside(undefined, to))).toBe(false);
		}
	);

	it('gains a link and loses it again', () => {
		const away = callOutside(newVoiceState());
		expect(callOutside(away, link).discord).toBe(link);
		expect(callOutside(callOutside(away, link))).toEqual(away);
	});

	it.each([link, undefined])(
		'stays there with chat off, and comes back with voice and video, with link %s',
		(to) => {
			const quiet = switchCall(callOutside(newVoiceState(), to), false, 'chat')!;
			expect(quiet).toMatchObject({ external: true, noChat: true });
			expect(quiet.discord).toBe(to);
			expect(callInApp(callOutside(newVoiceState(), to))).toEqual(newVoiceState());
		}
	);

	it('ends when voice comes back on here, or the whole call is turned off', () => {
		const away = callOutside(newVoiceState(), link);
		const back = switchCall(away, true, 'audio');
		expect(back?.external).toBeUndefined();
		expect(back?.discord).toBeUndefined();
		expect(switchCall(away, true, 'chat')).toMatchObject({ external: true, discord: link });
		expect(switchCall(away, false)).toBeUndefined();
	});
});

describe('the game decides how people talk (Trevor, 2026-12-17: "available methods of communication are decided by the game file")', () => {
	const rules = (
		day: Partial<Communication['day']>,
		night: Partial<Communication['night']> = {}
	) => ({
		...DEFAULT_COMMUNICATION,
		day: { ...DEFAULT_COMMUNICATION.day, ...day },
		night: { ...DEFAULT_COMMUNICATION.night, ...night }
	});

	it('a game with cameras off sends no video, by day or to the Storyteller at night', () => {
		const voice = { ...newVoiceState(), communication: rules({ video: 'off' }, { video: 'off' }) };
		expect(receives(voice, members, 'ann', 'bob', 'video')).toBe(false);
		expect(receives(voice, members, 'ann', 'bob', 'audio')).toBe(true);
		const night = setPhase(voice, 'night');
		expect(receives(night, members, STORYTELLER, 'bob', 'video')).toBe(false);
	});

	it('a game open at night lets the table talk at night', () => {
		const voice = setPhase(
			{ ...newVoiceState(), communication: rules({}, { voice: 'open' }) },
			'night'
		);
		expect(receives(voice, members, 'ann', 'bob', 'audio')).toBe(true);
		expect(receives(voice, members, 'ann', 'bob', 'video')).toBe(false);
	});

	it("a day limited to the call is heard only in the Storyteller's call", () => {
		const voice = { ...newVoiceState(), communication: rules({ voice: 'call' }) };
		expect(receives(voice, members, 'ann', 'bob', 'audio')).toBe(false);
		const called = setCall(voice, members, ['ann']);
		expect(receives(called, members, 'ann', STORYTELLER, 'audio')).toBe(true);
		expect(receives(called, members, 'bob', STORYTELLER, 'audio')).toBe(false);
	});

	it("voice turned off reaches nobody, the Storyteller's call included", () => {
		const voice = setCall({ ...newVoiceState(), communication: rules({ voice: 'off' }) }, members, [
			'ann'
		]);
		expect(receives(voice, members, 'ann', STORYTELLER, 'audio')).toBe(false);
	});
});

describe('a game with no call', () => {
	it('has a call while voice or cameras are open at some time', () => {
		expect(hasCall(DEFAULT_COMMUNICATION)).toBe(true);
		const off = { voice: 'off', video: 'off', chat: 'open', private: 'anyone' } as const;
		expect(hasCall({ ...DEFAULT_COMMUNICATION, day: off, night: off })).toBe(false);
		expect(hasCall({ ...DEFAULT_COMMUNICATION, day: off })).toBe(true);
	});
});

// A game whose death part says the dead may not speak (Werewolf's `death.speak: false`).
describe('a game whose dead are silent', () => {
	const withDead: VoiceMember[] = [
		...members.filter((m) => m.memberId !== 'bob'),
		{ memberId: 'bob', seated: true, dead: true }
	];
	const silent: VoiceState = { ...newVoiceState(), deadSilent: true };

	it('lets only the Storyteller hear a dead player, who still hears everyone', () => {
		const heard = (voice: VoiceState, listener: string, speaker: string) =>
			receives(voice, withDead, listener, speaker, 'audio');
		expect(heard(silent, 'ann', 'bob')).toBe(false);
		expect(heard(silent, STORYTELLER, 'bob')).toBe(true);
		expect(heard(silent, 'bob', 'ann')).toBe(true);
		expect(heard(newVoiceState(), 'ann', 'bob')).toBe(true);
	});
});

// A player a reminder keeps from speaking for a day (Ultimate Werewolf's Enchantress).
describe('a seat silenced for the day', () => {
	const seated: VoiceMember[] = members.map((m) =>
		m.memberId === 'bob' ? { ...m, seatId: 's2' } : m
	);
	const silent: VoiceState = { ...newVoiceState(), silentSeats: ['s2'] };

	it('lets only the Storyteller hear them by day, and says nothing of it to phones', () => {
		expect(receives(silent, seated, 'ann', 'bob', 'audio')).toBe(false);
		expect(receives(silent, seated, STORYTELLER, 'bob', 'audio')).toBe(true);
		expect(receives(silent, seated, 'bob', 'ann', 'audio')).toBe(true);
		expect(JSON.stringify(voiceView(silent, seated, 'ann'))).not.toContain('s2');
	});

	it('is not in force at night, when the silence was given', () => {
		expect(silenced({ ...silent, phase: 'night' }, seated, 'bob')).toBe(false);
	});
});

describe("a group's voice channel", () => {
	const voice = newVoiceState();
	const bob = { memberId: 'bob', seated: true };

	it('never carries anything between two people when one blocked the other', () => {
		const people = [{ memberId: 'ann', seated: true, avoids: ['bob'] }, bob];
		for (const kind of ['audio', 'video'] as const) {
			expect(receives(voice, people, 'ann', 'bob', kind)).toBe(false);
			expect(receives(voice, people, 'bob', 'ann', kind)).toBe(false);
		}
	});

	it('carries the voice alone of someone who may not use a camera', () => {
		const people = [{ memberId: 'ann', seated: true, voiceOnly: true as const }, bob];
		expect(receives(voice, people, 'bob', 'ann', 'audio')).toBe(true);
		expect(receives(voice, people, 'bob', 'ann', 'video')).toBe(false);
		expect(cantSend(voice, people, 'ann')).toEqual(['video']);
		expect(receives(voice, people, 'ann', 'bob', 'video')).toBe(true);
	});

	it('hides a reported camera from who reported it alone', () => {
		const people = [
			{ memberId: 'ann', seated: true, hides: ['bob'] },
			bob,
			{ memberId: 'cat', seated: true }
		];
		expect(receives(voice, people, 'ann', 'bob', 'video')).toBe(false);
		expect(receives(voice, people, 'ann', 'bob', 'audio')).toBe(true);
		expect(receives(voice, people, 'cat', 'bob', 'video')).toBe(true);
	});
});
