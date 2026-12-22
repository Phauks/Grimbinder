import { describe, expect, it } from 'vitest';
import { handsSeenBy, setHand } from './room-voice-hands.ts';
import {
	callOnDiscord,
	newVoiceState,
	setPhase,
	STORYTELLER,
	switchCall,
	type VoiceMember,
	type VoiceState
} from './room-voice.ts';

const table: VoiceMember[] = [
	{ memberId: 'ann', seated: true, seat: 0 },
	{ memberId: 'bob', seated: true, seat: 1 },
	{ memberId: 'cat', seated: false }
];
const up = (voice: VoiceState, ...who: string[]) =>
	who.reduce((now, id) => setHand(now, table, id, true), voice);

describe('raising a hand', () => {
	it('keeps the order hands went up in', () => {
		const voice = up(newVoiceState(), 'bob', 'cat', 'ann');
		expect(voice.hands).toEqual(['bob', 'cat', 'ann']);
		const lowered = setHand(voice, table, 'bob', false);
		expect(lowered.hands).toEqual(['cat', 'ann']);
		expect(up(lowered, 'bob').hands).toEqual(['cat', 'ann', 'bob']);
	});

	it('changes nothing when the hand is already that way', () => {
		const voice = up(newVoiceState(), 'ann');
		expect(setHand(voice, table, 'ann', true)).toBe(voice);
		expect(setHand(voice, table, 'bob', false)).toBe(voice);
	});

	it('is for people in the room, not whoever runs the call or a stranger', () => {
		const voice = newVoiceState();
		expect(setHand(voice, table, STORYTELLER, true)).toBe(voice);
		expect(setHand(voice, table, 'dan', true)).toBe(voice);
	});

	it('needs a call here', () => {
		const chatOnly = switchCall(undefined, true, 'chat')!;
		expect(setHand(chatOnly, table, 'ann', true)).toBe(chatOnly);
		const discord = callOnDiscord(newVoiceState(), 'https://discord.gg/aB3xyz');
		expect(setHand(discord, table, 'ann', true)).toBe(discord);
	});

	it('goes down when the call ends or moves to Discord, and at dusk and dawn', () => {
		const voice = up(newVoiceState(), 'ann');
		expect(callOnDiscord(voice, 'https://discord.gg/aB3xyz').hands).toBeUndefined();
		const noVoice = switchCall(voice, false, 'audio')!;
		expect(noVoice.hands).toEqual(['ann']);
		expect(switchCall(noVoice, false, 'video')!.hands).toBeUndefined();
		const night = setPhase(voice, 'night');
		expect(night.hands).toBeUndefined();
		expect(setPhase(up(night, 'ann'), 'day').hands).toBeUndefined();
	});
});

describe('who sees a raised hand', () => {
	it('is everyone by day, and nobody who left the room is in line', () => {
		const voice = up(newVoiceState(), 'bob', 'ann');
		expect(handsSeenBy(voice, table, 'cat')).toEqual(['bob', 'ann']);
		expect(handsSeenBy(voice, table.slice(1), 'cat')).toEqual(['bob']);
		expect(handsSeenBy(voice, [table[0], table[2]], 'cat')).toEqual(['ann']);
	});

	it('is the Storyteller alone at night, and your own', () => {
		const voice = up(setPhase(newVoiceState(), 'night'), 'bob', 'ann');
		expect(handsSeenBy(voice, table, STORYTELLER)).toEqual(['bob', 'ann']);
		expect(handsSeenBy(voice, table, 'ann')).toEqual(['ann']);
		expect(handsSeenBy(voice, table, 'cat')).toEqual([]);
	});

	it('is only the people in the same place', () => {
		const rooms = { ...newVoiceState(), rooms: [{ id: 'r1', name: 'Room 1' }], at: { bob: 'r1' } };
		expect(handsSeenBy(up(rooms, 'bob', 'ann'), table, 'ann')).toEqual(['ann']);
		const places = table.map((member, place) => ({ ...member, place }));
		expect(handsSeenBy(up(newVoiceState(), 'bob', 'ann'), places, 'ann')).toEqual(['ann']);
	});

	it('is the same for people in a private talk, so no hand gives one away', () => {
		const talks = [{ id: 't1', people: ['ann', 'bob'] }] as unknown as VoiceState['talks'];
		const voice = { ...up(newVoiceState(), 'bob'), talks };
		expect(handsSeenBy(voice, table, 'cat')).toEqual(['bob']);
	});
});
