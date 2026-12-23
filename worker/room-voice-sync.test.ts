import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { newVoiceState, type VoiceMember } from '../src/lib/core/sync/room-voice.ts';
import {
	UNCLOSED_RETRY_MS,
	UNCLOSED_TIMED_TRIES,
	type Publication
} from '../src/lib/core/sync/room-voice-pulls.ts';
import type { VoiceServerMessage } from '../src/lib/core/sync/room-voice-protocol.ts';
import type { BudgetLevel } from '../src/lib/core/sync/voice-limits.ts';
import { SfuError, type CloseResult, type Sfu } from './realtime-sfu.ts';
import { nextRetry, syncHd, syncOne, type SfuState } from './room-voice-sync.ts';

const roster: VoiceMember[] = ['ann', 'bob', 'cat'].map((memberId) => ({ memberId, seated: true }));
const publication = (speaker: string): Publication => ({
	sessionId: `s-${speaker}`,
	tracks: [
		{ name: 'mic', kind: 'audio' },
		{ name: 'cam', kind: 'video' },
		{ name: 'cam-large', kind: 'video' }
	],
	connected: true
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

describe('HD in a game with Pro', () => {
	const state = (track: string): SfuState => ({
		pubs: { ann: publication('ann'), bob: publication('bob') },
		pulls: { ann: [{ speaker: 'bob', track, mid: '3' }] },
		pending: {},
		dirty: {}
	});
	const asked = (call: SfuState, pro: boolean) => {
		const told: [string, VoiceServerMessage][] = [];
		syncHd(call, pro, (speaker, message) => told.push([speaker, message]));
		return told;
	};

	it('is asked once of someone whose face is shown big, and taken back after', () => {
		const call = state('cam-large');
		expect(asked(call, true)).toEqual([['bob', { type: 'voice-hd', on: true }]]);
		expect(asked(call, true)).toEqual([]);
		call.pulls.ann[0].track = 'cam';
		expect(asked(call, true)).toEqual([['bob', { type: 'voice-hd', on: false }]]);
	});

	it('is asked of nobody without Pro, and stops when Pro ends', () => {
		const call = state('cam-large');
		expect(asked(call, false)).toEqual([]);
		asked(call, true);
		expect(asked(call, false)).toEqual([['bob', { type: 'voice-hd', on: false }]]);
	});

	it('is asked of nobody whose face is only shown small', () => {
		expect(asked(state('cam'), true)).toEqual([]);
	});
});
