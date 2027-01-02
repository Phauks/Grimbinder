import { beforeEach, describe, expect, it } from 'vitest';
import { STORYTELLER } from '#lib/core/sync/room-voice.ts';
import { callSettings } from './call-settings.svelte.ts';
import { looseReactions } from './loose-reactions.ts';
import type { VoiceCall } from './voice-call.svelte.ts';

/** Ann is seated, and everyone here just sent an emoji. */
const call = (more: object = {}) =>
	({
		on: false,
		you: 'ann',
		seats: { ann: 's1' },
		names: {},
		remote: [],
		moderation: { removed: false },
		reactions: { from: ['ann', 'sam', STORYTELLER] },
		...more
	}) as unknown as VoiceCall;

describe('quick emoji of people with no seat and no face here', () => {
	beforeEach(() => callSettings.update({ view: 'seats' }));

	it('are shown with a name while voice and video are off', () => {
		expect(looseReactions(call(), false)).toEqual(['sam', STORYTELLER]);
	});

	it('are all shown over a shared screen, which covers the seats', () => {
		expect(looseReactions(call(), true)).toEqual(['ann', 'sam', STORYTELLER]);
	});

	it('are left to the faces of a call', () => {
		callSettings.update({ view: 'beside' });
		const remote = [{ speaker: 'sam' }, { speaker: STORYTELLER }];
		expect(looseReactions(call({ on: true, remote }), false)).toEqual([]);
	});
});
