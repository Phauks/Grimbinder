import { describe, expect, it } from 'vitest';
import { allowReactions, canReact, reactionReaches } from './room-reactions.ts';
import {
	DEFAULT_COMMUNICATION,
	newVoiceState,
	openRoom,
	setCall,
	setPhase,
	STORYTELLER,
	switchCall,
	type VoiceMember,
	type VoiceState
} from './room-voice.ts';

const table: VoiceMember[] = [
	{ memberId: 'ann', seated: true, seat: 0 },
	{ memberId: 'bob', seated: true, seat: 1 },
	{ memberId: 'cat', seated: true, seat: 2 },
	{ memberId: 'sam', seated: false }
];
const everyone = [STORYTELLER, 'ann', 'bob', 'cat', 'sam'];
const reach = (voice: VoiceState, from: string) => reactionReaches(voice, table, everyone, from);

describe('quick emoji reactions in the call', () => {
	it('by day everyone in the same place sees one, its sender too', () => {
		expect(reach(newVoiceState(), 'ann')).toEqual(everyone);
		expect(reach(newVoiceState(), STORYTELLER)).toEqual(everyone);
		const apart = {
			...openRoom(newVoiceState(), 'attic', 'Attic'),
			at: { ann: 'attic', bob: 'attic' }
		};
		expect(reach(apart, 'ann')).toEqual(['ann', 'bob']);
	});

	it('nothing passes at night, but in the talk the Storyteller has with someone', () => {
		const night = setPhase(newVoiceState(), 'night');
		expect(canReact(night, table, 'ann')).toBe(false);
		expect(reach(night, 'ann')).toEqual([]);
		const called = setCall(night, table, ['ann']);
		expect(reach(called, 'ann')).toEqual([STORYTELLER, 'ann']);
		expect(reach(called, 'bob')).toEqual([]);
	});

	it('a spectator sends one only where spectators may be seen or heard', () => {
		expect(canReact(newVoiceState(), table, 'sam')).toBe(false);
		const communication = { ...DEFAULT_COMMUNICATION, spectatorVideo: true };
		expect(reach({ ...newVoiceState(), communication }, 'sam')).toEqual(everyone);
	});

	it('needs the call, with voice or video on, and somebody in the room', () => {
		const chatOnly = switchCall(undefined, true, 'chat')!;
		expect(canReact(chatOnly, table, 'ann')).toBe(false);
		expect(canReact(switchCall(chatOnly, true, 'audio')!, table, 'ann')).toBe(true);
		expect(canReact(newVoiceState(), table, 'dan')).toBe(false);
	});

	it('goes nowhere while whoever runs the room has them off', () => {
		const off = allowReactions(newVoiceState(), false);
		expect(canReact(off, table, STORYTELLER)).toBe(false);
		expect(reach(off, 'ann')).toEqual([]);
		expect(allowReactions(off, true)).toEqual(newVoiceState());
	});
});
