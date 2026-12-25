import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { newStreamState, type StreamState } from '../src/lib/core/stream/stream-rules.ts';
import { newRoom, type RoomState } from '../src/lib/core/sync/room.ts';
import { forgetRecorded, recordingRooms } from './record/recorded.ts';
import { streamGone } from './stream-notes.ts';
import type { VoiceHost } from './room-voice.ts';

const synced = vi.hoisted(() => [] as string[][]);
// The call itself is room-voice.ts's: here, only that it is brought in line, and with whom.
vi.mock('./room-voice.ts', () => ({
	loadVoice: async () => undefined,
	loadSfu: async () => ({ pubs: {} }),
	syncCall: async ({ ctx }: VoiceHost) => {
		const { optedIn } = (await ctx.storage.get<StreamState>('voice-stream'))!;
		synced.push(optedIn);
	}
}));
const { accountGone, streamMessage } = await import('./room-stream-messages.ts');

/** Ann streams a game Bob said yes in, signed in, in a room whose bucket can be down. */
function streaming() {
	const room = {
		...newRoom('host'),
		gameId: 'g1',
		members: [{ memberId: 'ann' }, { memberId: 'bob' }]
	} as unknown as RoomState;
	const stream: StreamState = {
		...newStreamState(),
		on: true,
		game: 'g1',
		host: 'host',
		link: { by: 'ann', hash: 'h', at: 1, layout: 'table' }
	};
	const kept = new Map<string, unknown>([['voice-stream', stream]]);
	const files = new Map<string, { text: string; meta?: Record<string, string> }>();
	const net = { up: true };
	const bucket = {
		put: async (key: string, text: string, options?: R2PutOptions) => {
			if (!net.up) throw new Error('bucket down');
			files.set(key, { text, meta: options?.customMetadata });
		},
		list: async ({ prefix }: { prefix: string }) => ({
			objects: [...files]
				.filter(([key]) => key.startsWith(prefix))
				.map(([key, { meta }]) => ({ key, customMetadata: meta })),
			truncated: false
		}),
		delete: async (keys: string[]) => keys.forEach((key) => files.delete(key))
	} as unknown as R2Bucket;
	const ws = {} as WebSocket;
	const waiting: Promise<unknown>[] = [];
	const host = {
		ctx: {
			id: { toString: () => 'room-1' },
			storage: {
				get: async (key: string) => structuredClone(kept.get(key)),
				put: async (key: string, value: unknown) => void kept.set(key, structuredClone(value)),
				delete: async (key: string) => kept.delete(key)
			},
			getWebSockets: () => [],
			getTags: () => ['account:bobs'],
			waitUntil: (run: Promise<unknown>) => void waiting.push(run)
		},
		env: { STREAM_VIEW: 'on', RECORDINGS: bucket }
	} as unknown as VoiceHost;
	const bob = { role: 'player', memberId: 'bob' } as never;
	return {
		host,
		room,
		net,
		files,
		choose: (voice: boolean) =>
			streamMessage(host, ws, bob, { type: 'stream-me', voice, camera: false, adult: voice }, room),
		/** What was left to the background is done. */
		done: () => Promise.all(waiting),
		consents: () => {
			const file = [...files].find(([key]) => key.endsWith('/consents.json'))?.[1];
			return file && (JSON.parse(file.text) as StreamState).consents;
		}
	};
}

// Whose account says 18 or over is room-record.test.ts's.
vi.mock('./account/objects.ts', () => ({ isAdult: async () => true }));

beforeEach(() => {
	synced.length = 0;
	vi.useFakeTimers();
	vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
	vi.useRealTimers();
	vi.restoreAllMocks();
});

describe('what the bucket keeps of a stream', () => {
	it('never holds up a no: the voice stops though the bucket is down, and the no is kept later', async () => {
		const { choose, done, net, consents } = streaming();
		await choose(true);
		await done();
		expect(synced).toEqual([['bob']]);
		expect(consents()).toHaveLength(1);

		net.up = false;
		await choose(false);
		await done();
		expect(synced).toEqual([['bob'], []]);
		expect(consents()).toHaveLength(1);

		net.up = true;
		await vi.advanceTimersByTimeAsync(10_000);
		await done();
		expect(consents()).toHaveLength(2);
	});

	it('gets its last try when the room closes', async () => {
		const { host, choose, done, net, consents } = streaming();
		net.up = false;
		await choose(true);
		await done();
		expect(consents()).toBeUndefined();
		net.up = true;
		await streamGone(host);
		expect(consents()).toHaveLength(1);
	});

	it('finds the room of a deleted account, which stops streaming it', async () => {
		const { host, room, choose, done, files } = streaming();
		const { RECORDINGS } = host.env;
		await choose(true);
		await done();
		expect(await recordingRooms(RECORDINGS, 'bobs')).toEqual(['room-1']);
		await accountGone(host, room, 'someone-else');
		expect(synced).toEqual([['bob']]);
		await accountGone(host, room, 'bobs');
		expect(synced).toEqual([['bob'], []]);
		await forgetRecorded(RECORDINGS, 'bobs');
		await done();
		expect([...files.keys()].filter((key) => key.includes('bobs'))).toEqual([]);
	});
});
