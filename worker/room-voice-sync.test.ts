import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { newVoiceState, type VoiceMember } from '../src/lib/core/sync/room-voice.ts';
import {
	sendsNothing,
	UNCLOSED_RETRY_MS,
	UNCLOSED_TIMED_TRIES,
	type Publication
} from '../src/lib/core/sync/room-voice-pulls.ts';
import type { Lines } from '../src/lib/core/sync/call-upload.ts';
import type { VoiceServerMessage } from '../src/lib/core/sync/room-voice-protocol.ts';
import type { BudgetLevel } from '../src/lib/core/sync/voice-limits.ts';
import { SfuError, type CloseResult, type Sfu } from './realtime-sfu.ts';
import {
	facesShownBig,
	levelFor,
	largeStarted,
	nextRetry,
	noteUnseen,
	syncLarge,
	syncOne,
	syncStarted,
	type SfuState
} from './room-voice-sync.ts';

const roster: VoiceMember[] = ['ann', 'bob', 'cat'].map((memberId) => ({ memberId, seated: true }));
const publication = (speaker: string): Publication => ({
	sessionId: `s-${speaker}`,
	tracks: [
		{ name: 'mic', kind: 'audio' },
		{ name: 'cam', kind: 'video' },
		{ name: 'cam-large', kind: 'video' }
	],
	connected: true,
	large: { lines: 480, sending: true }
});

/** Ann receives Bob's voice and camera, and the call may send cameras or not (`level`). */
function call(close: (mids: string[]) => Promise<CloseResult>) {
	const state: SfuState = {
		pubs: { ann: publication('ann'), bob: publication('bob') },
		pulls: {
			ann: [
				{ speaker: 'bob', track: 'mic', mid: '2' },
				{ speaker: 'bob', track: 'cam', mid: '3' }
			]
		},
		pending: {},
		dirty: {}
	};
	const pulled: string[] = [];
	const sfu = {
		close: (_session: string, mids: string[]) => close(mids),
		pull: async (_session: string, tracks: { sessionId: string; trackName: string }[]) => {
			pulled.push(...tracks.map((t) => `${t.sessionId}/${t.trackName}`));
			return { offer: 'offer', tracks: tracks.map((_, i) => ({ mid: `new-${i}` })) };
		}
	} as unknown as Sfu;
	const told: VoiceServerMessage[] = [];
	const sync = (level: BudgetLevel) =>
		syncOne(
			sfu,
			state,
			{ speaker: 'ann', voice: newVoiceState(), roster, mod: undefined, level },
			(message) => told.push(message)
		);
	return { state, pulled, told, sync };
}

beforeEach(() => {
	vi.useFakeTimers({ now: 1_000_000 });
	vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
	vi.useRealTimers();
	vi.restoreAllMocks();
});

describe('what a device says it cannot see', () => {
	const told = (message: Omit<Parameters<typeof noteUnseen>[2], 'type'>) => {
		const state: SfuState = { pubs: {}, pulls: {}, pending: {}, dirty: {}, unseen: {} };
		noteUnseen(state, 'ann', { type: 'voice-unseen', ...message });
		return state.unseen;
	};

	it('keeps each part of it, and forgets it once the device sees everything', () => {
		expect(told({ speakers: ['bob'] })).toEqual({ ann: { speakers: ['bob'] } });
		expect(told({ faces: true })).toEqual({ ann: { speakers: [], faces: true } });
		expect(told({ screen: true })).toEqual({ ann: { speakers: [], screen: true } });
		expect(told({ all: true, but: 'bob' })).toEqual({ ann: { all: true, but: 'bob' } });
		expect(told({})).toEqual({});
	});
});

describe('a track the SFU did not stop', () => {
	it('stays on the list, untold, and is asked for again until it stops', async () => {
		let works = false;
		const { state, told, sync } = call(async (mids) =>
			works ? { closed: mids, failed: [] } : { closed: [], failed: mids }
		);
		await sync('audio-only');
		expect(state.pulls.ann.map((pull) => pull.mid)).toEqual(['2', '3']);
		expect(told).toEqual([]);
		expect(nextRetry(state, Date.now())).toBe(Date.now() + UNCLOSED_RETRY_MS);

		works = true;
		await sync('audio-only');
		expect(state.pulls.ann.map((pull) => pull.mid)).toEqual(['2']);
		expect(told).toEqual([{ type: 'voice-closed', mids: ['3'] }]);
		expect(nextRetry(state, Date.now())).toBeUndefined();
	});

	it('never keeps a new voice from arriving', async () => {
		const { state, pulled, sync } = call(async (mids) => ({ closed: [], failed: mids }));
		state.pubs.cat = publication('cat');
		await sync('audio-only');
		expect(pulled).toEqual(['s-cat/mic']);
	});

	it('counts a request that fails as nothing stopped', async () => {
		const { state, sync } = call(async () => {
			throw new SfuError('SFU close: 500', 500);
		});
		await sync('audio-only');
		expect(state.pulls.ann).toHaveLength(2);
		expect(state.unclosed?.ann.tries).toBe(1);
	});

	it('counts a session the SFU has ended as all stopped', async () => {
		const { state, sync } = call(async () => {
			throw new SfuError('SFU close: 410', 410);
		});
		await sync('audio-only');
		expect(state.pulls.ann.map((pull) => pull.mid)).toEqual(['2']);
		expect(state.unclosed?.ann).toBeUndefined();
	});

	it('is asked for less and less often, then only when something else changes', async () => {
		const { state, sync } = call(async (mids) => ({ closed: [], failed: mids }));
		const waits: (number | undefined)[] = [];
		for (let i = 0; i <= UNCLOSED_TIMED_TRIES; i++) {
			await sync('audio-only');
			const at = nextRetry(state, Date.now());
			waits.push(at && at - Date.now());
			if (at) vi.setSystemTime(at);
		}
		expect(waits).toEqual([5_000, 10_000, 20_000, 40_000, 80_000, undefined]);
	});
});

describe('a face going big', () => {
	it('is sent large first, and its small picture stops once the phone has answered', async () => {
		const { state, pulled, told, sync } = call(async (mids) => ({ closed: mids, failed: [] }));
		state.spotlight = { ann: 'bob' };
		await sync('ok');
		expect(pulled).toEqual(['s-bob/cam-large']);
		expect(told.map((message) => message.type)).toEqual(['voice-offer']);
		// Looked at again when the answer comes (room-voice.ts `voice-answer`).
		expect(state.dirty.ann).toBe(true);

		state.pulls.ann.push(...state.pending.ann);
		delete state.pending.ann;
		await sync('ok');
		expect(told.at(-1)).toEqual({ type: 'voice-closed', mids: ['3'] });
		expect(state.pulls.ann.map((pull) => pull.track)).toEqual(['mic', 'cam-large']);
	});

	it('keeps its small picture when the large one sends nothing', async () => {
		const { state, told, sync } = call(async (mids) => ({ closed: mids, failed: [] }));
		state.spotlight = { ann: 'bob' };
		state.pubs.bob.empty = { 'cam-large': { until: Date.now() + 1000, tries: 1 } };
		await sync('ok');
		expect(told).toEqual([]);
		expect(state.pulls.ann.map((pull) => pull.track)).toEqual(['mic', 'cam']);
	});
});

describe('a session the SFU ended before anything was sent on it', () => {
	const rules = { voice: newVoiceState(), roster, mod: undefined, level: 'ok' as const };
	/** Ann listens to Bob, on a session that is gone. */
	const listening = (ann: Partial<Publication>) => {
		const asked: string[] = [];
		const sfu = {
			newSession: async () => 's-new',
			pull: async (session: string, tracks: unknown[]) => {
				asked.push(session);
				if (session !== 's-new') throw new SfuError('SFU new: 410 session_error', 410);
				return { offer: 'offer', tracks: tracks.map((_, i) => ({ mid: `${i}` })) };
			}
		} as unknown as Sfu;
		const pub: Publication = { sessionId: 's-ann', tracks: [], ...ann };
		const state: SfuState = {
			pubs: { ann: pub, bob: publication('bob') },
			pulls: { ann: [] },
			pending: {},
			dirty: {}
		};
		const told: string[] = [];
		const sync = () =>
			syncOne(sfu, state, { ...rules, speaker: 'ann' }, ({ type }) => told.push(type));
		return { asked, pub, told, sync };
	};

	it('is replaced for someone who only listens, who then hears', async () => {
		const { asked, pub, told, sync } = listening({});
		await sync();
		expect(asked).toEqual(['s-ann', 's-new']);
		expect(pub.sessionId).toBe('s-new');
		expect(told).toEqual(['voice-offer']);
	});

	it('is left to the device to join again once it has a connection on it', async () => {
		const { asked, sync } = listening(publication('ann'));
		await expect(sync()).rejects.toThrow('410');
		expect(asked).toEqual(['s-ann']);
	});
});

/** An SFU that notes what it is told has started. */
function startingSfu() {
	const started: string[] = [];
	const sfu = {
		start: async (session: string, tracks: { mid: string; trackName: string }[]) => {
			started.push(...tracks.map((t) => `${session}/${t.trackName}@${t.mid}`));
		}
	} as unknown as Sfu;
	return { sfu, started };
}

/** Someone who joined with everything off: the SFU knows none of their tracks. */
const joinedOff = (): Publication => ({
	sessionId: 's-bob',
	tracks: [
		{ name: 'mic', kind: 'audio', mid: '0', idle: true },
		{ name: 'cam', kind: 'video', mid: '1', idle: true },
		{ name: 'cam-large', kind: 'video', mid: '2', idle: true }
	],
	connected: true,
	micOff: true,
	cameraOff: true
});

describe('a microphone or camera off since joining', () => {
	it('is told to the SFU the first time it is on, once', async () => {
		const { sfu, started } = startingSfu();
		const bob = joinedOff();
		await syncStarted(sfu, bob);
		expect(started).toEqual([]);

		delete bob.cameraOff;
		await syncStarted(sfu, bob);
		expect(started).toEqual(['s-bob/cam@1']);

		delete bob.micOff;
		await syncStarted(sfu, bob);
		await syncStarted(sfu, bob);
		expect(started).toEqual(['s-bob/cam@1', 's-bob/mic@0']);
	});

	it('waits for the connection to be up', async () => {
		const { sfu, started } = startingSfu();
		const bob = joinedOff();
		delete bob.connected;
		delete bob.cameraOff;
		await syncStarted(sfu, bob);
		expect(started).toEqual([]);
	});

	it('is asked for again when the SFU could not be told', async () => {
		const bob = joinedOff();
		delete bob.cameraOff;
		const failing = { start: () => Promise.reject(new SfuError('SFU start: 500', 500)) };
		await expect(syncStarted(failing as unknown as Sfu, bob)).rejects.toThrow();
		const { sfu, started } = startingSfu();
		await syncStarted(sfu, bob);
		expect(started).toEqual(['s-bob/cam@1']);
	});
});

describe('the large picture', () => {
	function shown() {
		const { sfu, started } = startingSfu();
		const bob = joinedOff();
		delete bob.cameraOff;
		const ann = { ...publication('ann'), large: undefined };
		const state: SfuState = {
			pubs: { ann, bob },
			pulls: { ann: [{ speaker: 'bob', track: 'cam', mid: '3' }] },
			pending: {},
			dirty: {},
			spotlight: { ann: 'bob' }
		};
		const told: [string, VoiceServerMessage][] = [];
		const rules = { voice: newVoiceState(), roster, mod: undefined, level: 'ok' as const };
		const sync = (lines: Lines = 480) => {
			syncLarge(state, facesShownBig(state, rules), lines, (speaker, message) =>
				told.push([speaker, message])
			);
			return told.splice(0);
		};
		return { state, bob, sfu, started, sync };
	}
	const LARGE = 'cam-large';

	it('is asked for once someone shows that face big, and sent on once it is there', async () => {
		const { bob, sfu, started, sync } = shown();
		expect(sync()).toEqual([['bob', { type: 'voice-large', on: true, lines: 480 }]]);
		expect(sync()).toEqual([]);
		await syncStarted(sfu, bob);
		expect(started).toEqual(['s-bob/cam@1']);
		expect(sendsNothing(bob, LARGE, 0)).toBe(true);

		expect(largeStarted(bob)).toBe(true);
		expect(largeStarted(bob)).toBe(false);
		await syncStarted(sfu, bob);
		expect(started).toEqual(['s-bob/cam@1', 's-bob/cam-large@2']);
		expect(sendsNothing(bob, LARGE, 0)).toBe(false);
	});

	it('stops once nobody shows it, or is still sent it', () => {
		const { state, bob, sync } = shown();
		sync();
		largeStarted(bob);
		state.pulls.ann = [{ speaker: 'bob', track: LARGE, mid: '4' }];
		delete state.spotlight?.ann;
		expect(sync()).toEqual([]);
		state.pulls.ann = [{ speaker: 'bob', track: 'cam', mid: '5' }];
		expect(sync()).toEqual([['bob', { type: 'voice-large', on: false }]]);
		expect(sendsNothing(bob, LARGE, 0)).toBe(true);
		expect(largeStarted(bob)).toBe(false);
	});

	it('stops when its connection is slow, once the small one is there, and comes back after', () => {
		const { state, bob, sync } = shown();
		sync();
		largeStarted(bob);
		state.pulls.ann = [{ speaker: 'bob', track: LARGE, mid: '4' }];
		bob.slow = true;
		expect(sync()).toEqual([]);
		state.pulls.ann = [{ speaker: 'bob', track: 'cam', mid: '5' }];
		expect(sync()).toEqual([['bob', { type: 'voice-large', on: false }]]);
		delete bob.slow;
		expect(sync()).toEqual([['bob', { type: 'voice-large', on: true, lines: 480 }]]);
	});

	it('counts what a stream’s page is sent past the Storyteller’s computer as data of ours', () => {
		const { state, bob, sync } = shown();
		sync();
		largeStarted(bob);
		const month = 'audio-only' as const;
		const rules = { voice: newVoiceState(), roster, mod: undefined, level: month };
		expect(levelFor(state, 'ann', month)).toBe(month);
		expect([...facesShownBig(state, rules)]).toEqual([]);
		state.onHost = 'program';
		expect(levelFor(state, 'ann', month)).toBe('ok');
		expect([...facesShownBig(state, rules)]).toEqual(['bob']);

		state.pubs.ann.hidden = true;
		expect(levelFor(state, 'ann', month)).toBe(month);
		expect(levelFor(state, 'bob', month)).toBe('ok');
		expect([...facesShownBig(state, rules)]).toEqual([]);
	});

	it('is asked of nobody whose face is only shown small, or whose camera is off', () => {
		const { state, bob, sync } = shown();
		bob.cameraOff = true;
		expect(sync()).toEqual([]);
		delete bob.cameraOff;
		delete state.spotlight?.ann;
		expect(sync()).toEqual([]);
	});

	it('changes its size without starting again', () => {
		const { bob, sync } = shown();
		expect(sync(1080)).toEqual([['bob', { type: 'voice-large', on: true, lines: 1080 }]]);
		expect(sync(1080)).toEqual([]);
		largeStarted(bob);
		expect(sync()).toEqual([['bob', { type: 'voice-large', on: true, lines: 480 }]]);
		expect(bob.large).toEqual({ lines: 480, sending: true });
	});
});
