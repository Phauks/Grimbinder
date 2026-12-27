import { describe, expect, it } from 'vitest';
import {
	camerasFull,
	isChannelCallMessage,
	keptApart,
	MAX_CHANNEL_CAMERAS,
	parseChannelMessage,
	QUIET_CAMERAS_MS,
	QUIET_END_MS,
	quietStep,
	standingOf,
	type ChannelPerson
} from './voice-channel.ts';

const person = (id: string, more: Partial<ChannelPerson> = {}): ChannelPerson => ({
	id,
	account: `account-${id}`,
	name: id,
	icon: null,
	apart: [],
	adult: true,
	owner: false,
	hides: [],
	...more
});

describe('who someone is in a voice channel', () => {
	it('gives an ordinary adult member nothing special', () => {
		const ann = person('ann');
		expect(standingOf(ann, [ann, person('bob')], [])).toEqual({});
	});

	it('lets only the owner of the group run it', () => {
		const ann = person('ann', { owner: true });
		expect(standingOf(ann, [ann], [])).toEqual({ runs: true });
	});

	it('keeps two people apart whichever of them blocked the other', () => {
		const ann = person('ann', { apart: ['account-bob'] });
		const bob = person('bob');
		expect(keptApart(ann, bob)).toBe(true);
		expect(standingOf(ann, [ann, bob], []).avoids).toEqual(['bob']);
		expect(standingOf(bob, [ann, bob], []).avoids).toEqual(['ann']);
	});

	it('forgets a reported camera once its person has gone', () => {
		const ann = person('ann', { hides: ['bob', 'cat'] });
		expect(standingOf(ann, [ann, person('bob')], []).hides).toEqual(['bob']);
	});

	it('has a voice only for who has not said they are old enough', () => {
		const ann = person('ann', { adult: false });
		expect(standingOf(ann, [ann], []).voiceOnly).toBe(true);
	});

	it('takes no camera past the most, and leaves on those that are', () => {
		const on = Array.from({ length: MAX_CHANNEL_CAMERAS }, (_, at) => `p${at}`);
		const people = [...on.map((id) => person(id)), person('ann')];
		expect(camerasFull(on)).toBe(true);
		expect(standingOf(people[0], people, on)).toEqual({});
		expect(standingOf(people.at(-1)!, people, on)).toEqual({ voiceOnly: true });
		expect(camerasFull(on.slice(1))).toBe(false);
	});
});

describe('a channel nobody talks in', () => {
	it('turns cameras off, then ends', () => {
		expect(quietStep(QUIET_CAMERAS_MS - 1)).toBe('none');
		expect(quietStep(QUIET_CAMERAS_MS)).toBe('cameras');
		expect(quietStep(QUIET_END_MS - 1)).toBe('cameras');
		expect(quietStep(QUIET_END_MS)).toBe('end');
	});
});

describe('what a device may say to a channel', () => {
	it('reads its own messages and nothing else', () => {
		expect(parseChannelMessage({ type: 'channel-spoke', more: 1 })).toEqual({
			type: 'channel-spoke'
		});
		expect(parseChannelMessage({ type: 'channel-hide', member: 'bob' })).toEqual({
			type: 'channel-hide',
			member: 'bob'
		});
		expect(parseChannelMessage({ type: 'channel-hide' })).toBeUndefined();
		expect(parseChannelMessage({ type: 'channel-state' })).toBeUndefined();
		expect(parseChannelMessage(null)).toBeUndefined();
	});

	it("takes the call's messages, and none for recording, streaming, chat or other rooms", () => {
		for (const type of ['voice-join', 'voice-mic', 'voice-screen', 'voice-moderate'])
			expect(isChannelCallMessage({ type }), type).toBe(true);
		for (const type of ['voice-record', 'voice-chat', 'voice-room-open', 'voice-call', 'action'])
			expect(isChannelCallMessage({ type }), type).toBe(false);
	});
});
