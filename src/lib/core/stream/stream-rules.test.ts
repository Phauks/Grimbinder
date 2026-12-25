import { describe, expect, it } from 'vitest';
import { STORYTELLER, switchCall, type VoiceMember, type VoiceState } from '../sync/room-voice.ts';
import {
	allowStreaming,
	canStream,
	chooseStreamed,
	endStream,
	followRoom,
	leaveStream,
	namedOnStream,
	newStreamState,
	setStreamLayout,
	startStream,
	streamedSpeakers,
	type StreamState
} from './stream-rules.ts';

const YES = { voice: true, camera: true, adult: true };
const ASK = { hash: 'h1', agreed: true, adult: true, layout: 'table' } as const;
const members: VoiceMember[] = ['ann', 'bob', 'cat'].map((memberId, seat) => ({
	memberId,
	seated: true,
	seat
}));
const call = switchCall(undefined, true)!;

/** A game Ann streams, with streaming allowed. */
function streaming(): StreamState {
	const room = followRoom(newStreamState(), { gameId: 'g1', over: false, host: 'st1' });
	return startStream(allowStreaming(room, true), 'ann', ASK, 1);
}
const shown = (state: StreamState, voice: VoiceState = call) => ({
	voices: streamedSpeakers(state, voice, members, 'audio'),
	cameras: streamedSpeakers(state, voice, members, 'video')
});
const NOBODY = { voices: [], cameras: [] };

describe('making the link', () => {
	it('needs the room to allow it, a game, the agreement and 18 or over', () => {
		const room = followRoom(newStreamState(), { gameId: 'g1', over: false });
		expect(startStream(room, 'ann', ASK, 1).link).toBeUndefined();
		const allowed = allowStreaming(room, true);
		expect(startStream(allowed, 'ann', { ...ASK, agreed: false }, 1).link).toBeUndefined();
		expect(startStream(allowed, 'ann', { ...ASK, adult: false }, 1).link).toBeUndefined();
		expect(startStream(allowed, 'ann', ASK, 1).link).toMatchObject({ by: 'ann', hash: 'h1' });
		expect(canStream(allowStreaming(newStreamState(), true))).toBe(false);
	});

	it('is one person’s at a time, who may replace it and change its layout', () => {
		const state = streaming();
		expect(startStream(state, 'bob', { ...ASK, hash: 'h2' }, 2)).toBe(state);
		const again = startStream(state, 'ann', { ...ASK, hash: 'h2' }, 2);
		expect(again.link?.hash).toBe('h2');
		expect(again.agreements).toHaveLength(2);
		expect(setStreamLayout(again, 'bob', 'rows')).toBe(again);
		expect(setStreamLayout(again, 'ann', 'rows').link?.layout).toBe('rows');
	});

	it('keeps the first agreement and the newest, not every one', () => {
		let state = streaming();
		for (let at = 2; at <= 60; at++) state = startStream(state, 'ann', ASK, at);
		expect(state.agreements).toHaveLength(20);
		expect(state.agreements[0].at).toBe(1);
		expect(state.agreements.at(-1)?.at).toBe(60);
	});
});

describe('who is on the stream', () => {
	it('is nobody until they say yes, each for their own voice and camera', () => {
		const state = streaming();
		expect(shown(state)).toEqual(NOBODY);
		expect([...namedOnStream(state)]).toEqual([]);
		const bob = chooseStreamed(state, 'bob', { ...YES, camera: false }, 2);
		expect(shown(bob)).toEqual({ voices: ['bob'], cameras: [] });
		expect([...namedOnStream(bob)]).toEqual(['bob']);
		expect(shown(chooseStreamed(bob, 'bob', { ...YES, voice: false, camera: false }, 3))).toEqual(
			NOBODY
		);
	});

	it('is nobody under 18, and no yes counts before there is a stream', () => {
		expect(shown(chooseStreamed(streaming(), 'bob', { ...YES, adult: false }, 2))).toEqual(NOBODY);
		const allowed = endStream(streaming(), 'ann');
		expect(chooseStreamed(allowed, 'bob', YES, 2)).toBe(allowed);
	});

	it('leaves out the night, a private talk, a room apart and the Storyteller’s own talks', () => {
		let state = chooseStreamed(streaming(), 'ann', YES, 2);
		state = chooseStreamed(chooseStreamed(state, 'bob', YES, 2), STORYTELLER, YES, 2);
		const all = ['ann', 'bob', STORYTELLER];
		expect(shown(state)).toEqual({ voices: all, cameras: all });
		expect(shown(state, { ...call, phase: 'night' })).toEqual(NOBODY);
		const talking = {
			...call,
			talks: [{ id: 'talk-1', people: ['ann', 'cat'], invited: [], asking: [], since: 1 }]
		} as VoiceState;
		expect(shown(state, talking).voices).toEqual(['bob', STORYTELLER]);
		const apart = {
			...call,
			rooms: [{ id: 'r', name: 'Library' }],
			at: { bob: 'r' }
		} as VoiceState;
		expect(shown(state, apart).cameras).toEqual(['ann', STORYTELLER]);
		expect(shown(state, { ...call, call: ['ann'] }).voices).toEqual(['bob']);
	});

	it('follows the room’s own voice and video switches', () => {
		const state = chooseStreamed(streaming(), 'bob', YES, 2);
		expect(shown(state, { ...call, noVideo: true })).toEqual({ voices: ['bob'], cameras: [] });
	});
});

describe('the end of a stream', () => {
	const agreed = () => chooseStreamed(streaming(), 'bob', YES, 2);

	it('is its streamer’s or the Storyteller’s to make, and takes every yes with it', () => {
		const state = agreed();
		expect(endStream(state, 'bob')).toBe(state);
		for (const who of ['ann', STORYTELLER]) {
			const ended = endStream(state, who);
			expect(ended.link).toBeUndefined();
			// Another person's stream is another question.
			expect(shown(startStream(ended, 'cat', ASK, 3))).toEqual(NOBODY);
		}
	});

	it('comes at once with the switch, Game over, no game or the next game', () => {
		const state = agreed();
		expect(allowStreaming(state, false).link).toBeUndefined();
		const over = followRoom(state, { gameId: 'g1', over: true, host: 'st1' });
		expect(over).toMatchObject({ on: false, optedIn: [], over: true });
		expect(allowStreaming(over, true)).toBe(over);
		expect(followRoom(state, { over: false, host: 'st1' }).link).toBeUndefined();
		const next = followRoom(state, { gameId: 'g2', over: false, host: 'st1' });
		expect(next).toMatchObject({ on: false, optedIn: [], consents: [], agreements: [] });
	});

	it('comes when its streamer’s place is someone else’s, and a yes goes with its person', () => {
		const state = agreed();
		expect(leaveStream(state, 'ann', 3).link).toBeUndefined();
		expect(shown(leaveStream(state, 'bob', 3))).toEqual(NOBODY);
		expect(leaveStream(state, 'cat', 3)).toBe(state);
	});

	it('comes with another Storyteller when the first one streamed; a player’s goes on', () => {
		const byPlayer = chooseStreamed(agreed(), STORYTELLER, YES, 3);
		const handed = followRoom(byPlayer, { gameId: 'g1', over: false, host: 'st2' });
		expect(shown(handed).voices).toEqual(['bob']);
		const room = followRoom(newStreamState(), { gameId: 'g1', over: false, host: 'st1' });
		const own = startStream(allowStreaming(room, true), STORYTELLER, ASK, 1);
		expect(followRoom(own, { gameId: 'g1', over: false, host: 'st2' }).link).toBeUndefined();
	});

	it('changes nothing while the room stays as it was', () => {
		const state = agreed();
		expect(followRoom(state, { gameId: 'g1', over: false, host: 'st1' })).toBe(state);
	});
});
