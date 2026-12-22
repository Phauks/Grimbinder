import { describe, expect, it } from 'vitest';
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
			'The Storyteller let your camera back on'
		]);
	});

	it('says when others are muted for a nomination, and when it is over', () => {
		expect(moderationNotices({}, { heard: [], quiet: true })).toEqual([
			'You are muted during this nomination'
		]);
		expect(moderationNotices({ heard: [], quiet: true }, {})).toEqual(['You can be heard again']);
	});

	it("leaves taking out of the call to the call's own place, and tells the Storyteller nothing", () => {
		expect(moderationNotices({}, { removed: true })).toEqual([]);
		const storyteller = { all: { muted: ['ann'], cameraOff: [], removed: [] }, reports: [] };
		expect(
			moderationNotices({ all: { muted: [], cameraOff: [], removed: [] } }, storyteller)
		).toEqual([]);
	});
});
