import { describe, expect, it } from 'vitest';
import { reactionsOn } from './room-reactions.ts';
import { isSwitch, switched } from './room-voice-switches.ts';
import { carriesPeople, hasMedia, newVoiceState, type VoiceState } from './room-voice.ts';

type Message = Parameters<typeof switched>[1];
const after = (...messages: Message[]) =>
	messages.reduce<VoiceState | undefined>(switched, undefined);

// Trevor, 2027-01-02: "without having the webcam enabled or on".
describe("Room Settings' switches for the call", () => {
	it('are each enough for the room to have something on, and nothing is left once all are off', () => {
		for (const type of ['voice-screens', 'voice-reactions'] as const) {
			const alone = after({ type, on: true })!;
			expect(carriesPeople(alone)).toBe(false);
			expect(hasMedia(alone)).toBe(type === 'voice-screens');
			expect(reactionsOn(alone)).toBe(type === 'voice-reactions');
			expect(switched(alone, { type, on: false })).toBeUndefined();
		}
	});

	it('leave the others as they are', () => {
		const both = after({ type: 'voice-screens', on: true }, { type: 'voice-reactions', on: true });
		const withVideo = switched(both, { type: 'voice-on', on: true, kind: 'video' });
		expect(withVideo).toMatchObject({ screens: true, reactions: true, noVoice: true });
		expect(switched(withVideo, { type: 'voice-on', on: false, kind: 'video' })).toEqual(both);
	});

	it('keep reactions off in a call that had them turned off, until they are turned on', () => {
		const off = switched(newVoiceState(), { type: 'voice-reactions', on: false })!;
		expect(reactionsOn(off)).toBe(false);
		const moved = switched(off, { type: 'voice-discord', link: 'https://discord.gg/abc' })!;
		expect(reactionsOn(moved)).toBe(false);
		expect(reactionsOn(switched(moved, { type: 'voice-reactions', on: true })!)).toBe(true);
	});

	it('are told apart from everything else a device says', () => {
		expect(isSwitch({ type: 'voice-screens', on: true })).toBe(true);
		expect(isSwitch({ type: 'voice-screen', on: true })).toBe(false);
	});
});
