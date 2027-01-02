import { describe, expect, it } from 'vitest';
import {
	allowScreens,
	mayShareScreen,
	screenOf,
	settleScreen,
	startScreen,
	stopScreen
} from './room-screens.ts';
import { withSeen } from './night-talk.ts';
import { reactionReaches } from './room-reactions.ts';
import { endTalks, withTalks } from './room-voice-talk-state.ts';
import { SCREEN, startedTracks, wantedTracks, type Publication } from './room-voice-pulls.ts';
import {
	allToTown,
	callOutside,
	carriesPeople,
	closeRoom,
	communicationOf,
	hasMedia,
	moveTo,
	newVoiceState,
	openRoom,
	setCall,
	setPhase,
	STORYTELLER,
	switchCall,
	type VoiceMember,
	type VoiceState
} from './room-voice.ts';

const table: VoiceMember[] = ['ann', 'bob', 'cat'].map((memberId, seat) => ({
	memberId,
	seated: true,
	seat
}));
const allowed = allowScreens(newVoiceState(), true)!;
const annShares = startScreen(allowed, table, 'ann')!;
const publication = (who: string): Publication => ({
	sessionId: `s-${who}`,
	connected: true,
	tracks: [
		{ name: 'cam', kind: 'video' },
		{ name: 'cam-large', kind: 'video' },
		{ name: SCREEN, kind: 'video' }
	]
});
const pubs = { ann: { ...publication('ann'), screenOn: true as const }, bob: publication('bob') };
const pulled = (voice: VoiceState, who: string, unseen?: Parameters<typeof wantedTracks>[5]) =>
	wantedTracks(voice, table, pubs, who, undefined, unseen).map((t) => `${t.speaker}/${t.track}`);

describe('sharing a screen in the call', () => {
	it('is off until whoever runs the room allows it, and stops when they turn it off', () => {
		expect(mayShareScreen(newVoiceState(), table, 'ann')).toBe(false);
		expect(startScreen(newVoiceState(), table, 'ann')).toBeUndefined();
		expect(screenOf(annShares, table, 'bob')).toBe('ann');
		const off = allowScreens(annShares, false)!;
		expect(off.screen).toBeUndefined();
		expect(screenOf(allowScreens(off, true)!, table, 'bob')).toBeUndefined();
	});

	it('is one person at a time', () => {
		expect(startScreen(annShares, table, 'bob')).toBeUndefined();
		expect(stopScreen(annShares, 'bob')).toBe(annShares);
		expect(startScreen(stopScreen(annShares, 'ann'), table, 'bob')?.screen).toBe('bob');
	});

	it('reaches nobody at night, nor someone in another place', () => {
		const night = setPhase(annShares, 'night');
		expect(mayShareScreen(night, table, 'ann')).toBe(false);
		for (const who of [STORYTELLER, 'ann', 'bob']) {
			expect(screenOf(night, table, who)).toBeUndefined();
			expect(pulled(night, who)).not.toContain('ann/screen');
		}
		// The Storyteller's talk is between its people.
		const called = setCall(night, table, ['ann']);
		expect(screenOf(called, table, STORYTELLER)).toBe('ann');
		expect(screenOf(called, table, 'bob')).toBeUndefined();
		const apart = { ...openRoom(annShares, 'attic', 'Attic'), at: { ann: 'attic', bob: 'attic' } };
		expect(screenOf(apart, table, 'bob')).toBe('ann');
		expect(screenOf(apart, table, 'cat')).toBeUndefined();
	});

	it('stays in a place or a private talk whose people others see without sound', () => {
		const day = (voice: VoiceState) => ({
			...voice,
			communication: withSeen(communicationOf(voice), { places: 'video', talks: 'video' })
		});
		const inLibrary = startScreen(
			moveTo(openRoom(day(allowed), 'lib', 'Library'), table, 'ann', 'lib'),
			table,
			'ann'
		)!;
		const talk = { id: 't', people: ['ann', 'cat'], asking: [], invited: [], since: 1 };
		const inTalk = startScreen(withTalks(day(allowed), [talk]), table, 'ann')!;
		for (const voice of [inLibrary, inTalk]) {
			expect(pulled(voice, 'bob')).toEqual(['ann/cam']);
			expect(screenOf(voice, table, 'bob')).toBeUndefined();
			expect(reactionReaches(voice, table, ['bob', STORYTELLER], 'ann')).toEqual([]);
		}
		expect(screenOf(inTalk, table, 'cat')).toBe('ann');
	});

	// Trevor, 2027-01-02: "without having the webcam enabled or on".
	it('works with voice alone, and with voice and video both off', () => {
		const noVideo = switchCall(annShares, false, 'video')!;
		expect(screenOf(noVideo, table, 'bob')).toBe('ann');
		const neither = switchCall(noVideo, false, 'audio')!;
		expect(screenOf(neither, table, 'bob')).toBe('ann');
		expect(screenOf(setPhase(neither, 'night'), table, 'bob')).toBeUndefined();
	});

	it('can be the only thing on, and turning it off then leaves nothing on', () => {
		const alone = allowScreens(undefined, true)!;
		expect(hasMedia(alone)).toBe(true);
		expect(carriesPeople(alone)).toBe(false);
		const shared = startScreen(alone, table, 'ann')!;
		expect(pulled(shared, 'bob')).toEqual(['ann/screen']);
		expect(allowScreens(shared, false)).toBeUndefined();
	});

	it('stops when the call moves outside the app', () => {
		const moved = callOutside(annShares, 'https://discord.gg/abc');
		expect(moved.screen).toBeUndefined();
		expect(mayShareScreen(moved, table, 'ann')).toBe(false);
		// Moving closed the video here. Screens alone can go on beside it.
		const again = startScreen(allowScreens(moved, true)!, table, 'ann')!;
		expect(screenOf(again, table, 'bob')).toBe('ann');
		// Only the link changes: nothing closes.
		expect(screenOf(callOutside(again), table, 'bob')).toBe('ann');
	});

	it('is sent beside the camera, and only to those who look at it', () => {
		expect(pulled(annShares, 'bob')).toEqual(['ann/cam', 'ann/screen']);
		expect(pulled(annShares, 'ann')).toEqual(['bob/cam']);
		expect(pulled(allowed, 'bob')).toEqual(['ann/cam']);
		expect(pulled(annShares, 'bob', { screen: true })).toEqual(['ann/cam']);
		expect(pulled(annShares, 'bob', { all: true })).toEqual([]);
		// Too slow for anyone's face: the screen still comes.
		expect(pulled(annShares, 'bob', { faces: true })).toEqual(['ann/screen']);
	});

	it('is told to the call server the first time it sends', () => {
		const idle = { ...publication('ann'), cameraOff: true as const };
		idle.tracks = [{ name: SCREEN, kind: 'video', idle: true }];
		expect(startedTracks(idle)).toEqual([]);
		expect(startedTracks({ ...idle, screenOn: true })).toHaveLength(1);
	});

	// The GDPR review of 2026-12-24: a screen never reaches a wider audience by itself.
	it('stops once its owner is anywhere else, and stays while others come and go', () => {
		const rooms = openRoom(openRoom(allowed, 'den', 'Den'), 'inn', 'Inn');
		const inDen = moveTo(moveTo(rooms, table, 'ann', 'den'), table, 'bob', 'den');
		const shares = startScreen(inDen, table, 'ann')!;
		expect(settleScreen(shares, table)).toBe(shares);
		const joined = moveTo(shares, table, 'cat', 'den');
		expect(settleScreen(joined, table)).toBe(joined);
		for (const moved of [
			moveTo(shares, table, 'ann', 'inn'),
			allToTown(shares),
			closeRoom(shares, 'den'),
			setCall(shares, table, ['ann', 'cat']),
			setPhase(shares, 'night')
		]) {
			const settled = settleScreen(moved, table);
			expect(settled.screen).toBeUndefined();
			expect(settled.screenAt).toBeUndefined();
		}
	});

	it('stops when the talk it is in ends, or the Storyteller talks with someone else', () => {
		const talk = { id: 't', people: ['ann', 'bob'], invited: [], asking: [], since: 1 };
		const inTalk = startScreen(withTalks(allowed, [talk]), table, 'ann')!;
		expect(screenOf(inTalk, table, 'cat')).toBeUndefined();
		expect(settleScreen(endTalks(inTalk), table).screen).toBeUndefined();

		const called = startScreen(setCall(allowed, table, ['ann']), table, STORYTELLER)!;
		expect(settleScreen(setCall(called, table, ['bob']), table).screen).toBeUndefined();
	});
});
