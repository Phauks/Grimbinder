import { describe, expect, it } from 'vitest';
import type { CloseResult, Sfu } from './realtime-sfu.ts';
import {
	reconcileStreams,
	tellTranscribing,
	transcribeMessage,
	type TranscribeRoomEnv
} from './room-transcribe.ts';
import { newVoiceState } from '../src/lib/core/sync/room-voice.ts';

const CLOSING = 'voice-transcribe-closing';

function memory() {
	const stored = new Map<string, unknown>();
	const ctx = {
		id: { toString: () => 'room' },
		storage: {
			get: async (key: string) => stored.get(key),
			put: async (key: string, value: unknown) => void stored.set(key, value),
			delete: async (key: string) => stored.delete(key)
		}
	} as unknown as DurableObjectState;
	return { stored, ctx };
}

/** A room with one stream left from a speaker who has gone, and an SFU that closes with `close`. */
function room(close: (ids: string[]) => CloseResult) {
	const { stored, ctx } = memory();
	stored.set('voice-transcribe-streams', {
		ann: { adapterId: 'a1', key: 'k', sessionId: 's' }
	});
	const asked: string[][] = [];
	const sfu = {
		closeAdapters: async (ids: string[]) => {
			asked.push(ids);
			return close(ids);
		}
	} as unknown as Sfu;
	const reconcile = () => reconcileStreams(ctx, {} as TranscribeRoomEnv, sfu, undefined, [], {});
	return { stored, asked, reconcile };
}

describe('a stream to the Transcriber the SFU did not close', () => {
	it('is forgotten at once, and closed on a later try', async () => {
		let works = false;
		const { stored, asked, reconcile } = room((ids) =>
			works ? { closed: ids, failed: [] } : { closed: [], failed: ids }
		);
		await reconcile();
		expect(stored.get('voice-transcribe-streams')).toEqual({});
		expect(stored.get(CLOSING)).toEqual({ a1: 1 });
		works = true;
		await reconcile();
		expect(stored.has(CLOSING)).toBe(false);
		await reconcile();
		expect(asked).toEqual([['a1'], ['a1']]);
	});

	it('is given up on after five tries', async () => {
		const { stored, asked, reconcile } = room((ids) => ({ closed: [], failed: ids }));
		for (let i = 0; i < 8; i++) await reconcile();
		expect(asked).toHaveLength(5);
		expect(stored.has(CLOSING)).toBe(false);
	});
});

describe('a call being recorded', () => {
	const roster = ['ann', 'bob'].map((memberId) => ({ memberId, seated: true }));
	const pubs = Object.fromEntries(
		['ann', 'bob'].map((id) => [
			id,
			{ sessionId: `s-${id}`, connected: true, tracks: [{ kind: 'audio', name: `mic-${id}` }] }
		])
	) as unknown as Parameters<typeof reconcileStreams>[5];

	it('streams the microphones of those who agreed, for that recording alone', async () => {
		const { stored, ctx } = memory();
		stored.set('origin', 'https://app.test');
		const asked: string[] = [];
		const env = {
			ENVIRONMENT: 'preview',
			RECORDINGS: {},
			ROOM_TRANSCRIBERS: {
				idFromName: (name: string) => name,
				get: () => ({
					expect: async (_: string, speaker: string, __: string, record: string) =>
						void asked.push(`${speaker} for ${record}`),
					forget: async () => {}
				})
			}
		} as unknown as TranscribeRoomEnv;
		const sfu = {
			openAudioAdapter: async (_: string, track: string) => `adapter-${track}`,
			closeAdapters: async (ids: string[]) => {
				asked.push(`close ${ids.join()}`);
				return { closed: ids, failed: [] };
			}
		} as unknown as Sfu;
		const recording = (id: string) =>
			stored.set('voice-record', { on: true, optedIn: ['ann'], recording: { id } });
		const reconcile = () => reconcileStreams(ctx, env, sfu, newVoiceState(), roster, pubs);
		// Captions need no stream: the devices of those who hear them write their own.
		await transcribeMessage(ctx, env, 'bob', { type: 'voice-transcribe-me', on: true });
		await reconcile();
		expect(asked).toEqual([]);
		recording('r1');
		await reconcile();
		await reconcile();
		expect(asked).toEqual(['ann for r1']);
		recording('r2');
		await reconcile();
		expect(asked).toEqual(['ann for r1', 'close adapter-mic-ann', 'ann for r2']);
	});
});

describe('captions, each person for themselves', () => {
	const env = {} as TranscribeRoomEnv;

	it('lets devices keep transcripts on test copies only', async () => {
		const { ctx } = memory();
		const keep = { type: 'voice-transcribe-keep', on: true } as const;
		expect(await transcribeMessage(ctx, env, 'storyteller', keep)).toBe(false);
		const preview = { ...env, ENVIRONMENT: 'preview' };
		expect(await transcribeMessage(ctx, preview, 'storyteller', keep)).toBe(true);
	});

	it('tells everyone who agreed, and each whether they did', async () => {
		const { ctx } = memory();
		const agree = { type: 'voice-transcribe-me', on: true } as const;
		expect(await transcribeMessage(ctx, env, 'ann', agree)).toBe(true);
		expect(await transcribeMessage(ctx, env, 'ann', agree)).toBe(false);
		const got: Record<string, unknown>[] = [];
		const ws = {
			readyState: 1,
			send: (text: string) => void got.push(JSON.parse(text))
		} as unknown as WebSocket;
		await tellTranscribing(ctx, env, [
			{ ws, speaker: 'ann' },
			{ ws, speaker: 'cat' }
		]);
		const told = { type: 'voice-transcribing', kept: false, speakers: ['ann'] };
		expect(got.filter((m) => m.type === 'voice-transcribing')).toEqual([
			{ ...told, me: true },
			{ ...told, me: false }
		]);
	});
});
