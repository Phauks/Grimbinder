import { describe, expect, it } from 'vitest';
import type { CloseResult, Sfu } from './realtime-sfu.ts';
import { reconcileStreams, type TranscribeRoomEnv } from './room-transcribe.ts';

const CLOSING = 'voice-transcribe-closing';

/** A room with one stream left from a speaker who has gone, and an SFU that closes with `close`. */
function room(close: (ids: string[]) => CloseResult) {
	const stored = new Map<string, unknown>([
		['voice-transcribe-streams', { ann: { adapterId: 'a1', key: 'k', sessionId: 's' } }]
	]);
	const ctx = {
		id: { toString: () => 'room' },
		storage: {
			get: async (key: string) => stored.get(key),
			put: async (key: string, value: unknown) => void stored.set(key, value),
			delete: async (key: string) => stored.delete(key)
		}
	} as unknown as DurableObjectState;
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
