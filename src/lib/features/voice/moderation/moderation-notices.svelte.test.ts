import { describe, expect, it } from 'vitest';
import type { SeatId } from '#lib/core/model/index.ts';
import type { TalkPart } from '#lib/core/sync/nomination-talk.ts';
import type { ModerationView } from '#lib/core/sync/room-voice-moderation.ts';
import { moderationNotices } from './moderation-notices.svelte.ts';

describe('what a player is told of the Storyteller moderating them', () => {
	it('says nothing on the first view, so joining a call held muted is no news', () => {
		expect(moderationNotices(undefined, { muted: true })).toEqual([]);
	});

	it('says each switch the Storyteller flips, on and off', () => {
		expect(moderationNotices({}, { muted: true })).toEqual(['The Storyteller muted you']);
		expect(moderationNotices({ muted: true }, {})).toEqual(['The Storyteller unmuted you']);
		expect(moderationNotices({ muted: true }, { muted: true, cameraOff: true })).toEqual([
			'The Storyteller turned off your camera'
		]);
		expect(moderationNotices({ cameraOff: true }, {})).toEqual([
			'The Storyteller is letting you use your camera again'
		]);
	});

	it('says who can talk in a nomination as it changes, and when it is over', () => {
		const names: Record<string, string> = { s1: 'Ann', s2: 'Bob' };
		const nameOf = (seat: string) => names[seat];
		const quiet = (part: TalkPart | undefined, ...seats: string[]): ModerationView => ({
			quiet: true,
			talking: { ...(part && { part }), seats: seats as SeatId[] }
		});
		const told = (before: ModerationView, now: ModerationView) =>
			moderationNotices(before, now, nameOf);
		const accusation = quiet('accusation', 's1');
		expect(told({}, accusation)).toEqual(['Accusation: only Ann can talk']);
		expect(told(accusation, { ...accusation })).toEqual([]);
		expect(told(accusation, quiet('defence', 's2'))).toEqual(['Defence: only Bob can talk']);
		expect(told(accusation, quiet('vote'))).toEqual(['Vote: only the Storyteller can talk']);
		expect(told({}, quiet(undefined, 's1', 's2'))).toEqual([
			'Only Ann and Bob can talk in this nomination'
		]);
		expect(told(accusation, {})).toEqual(['People can hear you again']);
	});

	it("leaves taking out of the call to the call's own place, and tells the Storyteller nothing", () => {
		expect(moderationNotices({}, { removed: true })).toEqual([]);
		const storyteller = { all: { muted: ['ann'], cameraOff: [], removed: [] }, reports: [] };
		expect(
			moderationNotices({ all: { muted: [], cameraOff: [], removed: [] } }, storyteller)
		).toEqual([]);
	});
});
