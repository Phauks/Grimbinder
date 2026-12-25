import { describe, expect, it, vi } from 'vitest';
import { newRoom, type RoomState } from '../src/lib/core/sync/room.ts';
import { newStreamState, type StreamState } from '../src/lib/core/stream/stream-rules.ts';
import type { VoiceHost } from './room-voice.ts';
import {
	endReportedStream,
	reportedStream,
	streamForReport,
	type StreamReportEnv
} from './stream-report.ts';

const HASH = 'ab'.repeat(32);
const AT = Date.UTC(2026, 11, 23, 14, 5);

/** Room 482913, where Ann streams the game. */
function streaming() {
	const room = {
		...newRoom('host'),
		gameId: 'g1',
		members: [{ memberId: 'ann', name: 'Ann' }]
	} as unknown as RoomState;
	const kept = new Map<string, unknown>([
		[
			'voice-stream',
			{
				...newStreamState(),
				on: true,
				game: 'g1',
				host: 'host',
				link: { by: 'ann', hash: HASH, at: AT, layout: 'table' },
				optedIn: ['ann']
			} satisfies StreamState
		]
	]);
	const page = {
		readyState: WebSocket.OPEN,
		deserializeAttachment: () => ({ role: 'stream', page: 'p' }),
		serializeAttachment: () => {},
		send: vi.fn(),
		close: vi.fn()
	};
	const ctx = {
		storage: {
			get: async (key: string) => structuredClone(kept.get(key)),
			put: async (key: string, value: unknown) => void kept.set(key, structuredClone(value)),
			delete: async (key: string) => kept.delete(key),
			getAlarm: async () => null,
			setAlarm: async () => {}
		},
		getWebSockets: () => [page],
		waitUntil: () => {}
	} as unknown as DurableObjectState;
	const host = { ctx, env: { STREAM_VIEW: 'on' } } as unknown as VoiceHost;
	const env = {
		ROOMS: {
			idFromName: (code: string) => code,
			get: (code: string) => ({
				reportedStream: async (end?: string) =>
					code === '482913' ? streamForReport(host, room, end) : undefined
			})
		}
	} as unknown as StreamReportEnv;
	return { env, page, stream: () => kept.get('voice-stream') as StreamState };
}

describe('a reported stream', () => {
	it('shows the admins its room and when it started', async () => {
		const { env } = streaming();
		expect(await reportedStream(env, '482913')).toEqual({
			line: `482913-${HASH.slice(0, 16)}`,
			text: '482 913, 2026-12-23 14:05 UTC'
		});
		expect(await reportedStream(env, '482914')).toBeUndefined();
		expect(await reportedStream(env, 'nonsense')).toBeUndefined();
	});

	it('is ended by an admin at once, and stays off until the Storyteller allows another', async () => {
		const { env, page, stream } = streaming();
		expect(await endReportedStream(env, `482913-${HASH.slice(0, 16)}`)).toBe(true);
		expect(stream()).toMatchObject({ on: false, optedIn: [] });
		expect(stream().link).toBeUndefined();
		expect(page.close).toHaveBeenCalled();
		expect(await reportedStream(env, '482913')).toBeUndefined();
	});

	it('is not ended by a report of an earlier stream in the same room', async () => {
		const { env, stream } = streaming();
		expect(await endReportedStream(env, `482913-${'0'.repeat(16)}`)).toBe(false);
		expect(await endReportedStream(env, '482913')).toBe(false);
		expect(stream().link?.hash).toBe(HASH);
	});
});
