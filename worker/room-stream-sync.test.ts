import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { newRoom, type RoomState } from '../src/lib/core/sync/room.ts';
import { newVoiceState, type VoiceState } from '../src/lib/core/sync/room-voice.ts';
import { newStreamState, type StreamState } from '../src/lib/core/stream/stream-rules.ts';
import type { CloseResult, Sfu } from './realtime-sfu.ts';
import { loadPages, putAside, syncStreamPages } from './room-stream.ts';
import type { SfuState } from './room-voice-sync.ts';

const pub = (speaker: string) => ({
	sessionId: `s-${speaker}`,
	tracks: [
		{ name: 'mic', kind: 'audio' as const },
		{ name: 'cam', kind: 'video' as const }
	],
	connected: true as const
});

/** Ann streams a game by day with Bob and Cat in Town; the page `p` is open unless `gone`. */
function streaming(yes: { voices?: string[]; cameras?: string[] }, gone = false) {
	const members = ['ann', 'bob', 'cat'].map((memberId) => ({ memberId }));
	const room = { ...newRoom('host'), gameId: 'g1', members } as unknown as RoomState;
	const stream: StreamState = {
		...newStreamState(),
		on: true,
		game: 'g1',
		host: 'host',
		link: { by: 'ann', hash: 'h', at: 1, layout: 'table' },
		optedIn: yes.voices ?? [],
		cameras: yes.cameras ?? []
	};
	const kept = new Map<string, unknown>([
		['voice-stream', stream],
		[
			'voice-stream-pages',
			{
				pubs: { p: { sessionId: 's-p', tracks: [], connected: true } },
				pulls: { p: [] },
				pending: {},
				dirty: {}
			}
		]
	]);
	const told: { type: string }[] = [];
	const ws = {
		readyState: WebSocket.OPEN,
		deserializeAttachment: () => ({ role: 'stream', page: 'p' }),
		send: (text: string) => told.push(JSON.parse(text))
	};
	const ctx = {
		storage: {
			get: async (key: string) => structuredClone(kept.get(key)),
			put: async (key: string, value: unknown) => void kept.set(key, structuredClone(value)),
			delete: async (key: string) => kept.delete(key)
		},
		getWebSockets: () => (gone ? [] : [ws])
	} as unknown as DurableObjectState;
	const pulled: string[] = [];
	const stopped: string[] = [];
	const net = { works: true };
	const sfu = {
		pull: async (_: string, tracks: { sessionId: string; trackName: string }[]) => {
			pulled.push(...tracks.map((t) => `${t.sessionId}/${t.trackName}`));
			return { offer: 'offer', tracks: tracks.map((_, i) => ({ mid: `new-${i}` })) };
		},
		close: async (_: string, mids: string[]): Promise<CloseResult> => {
			if (!net.works) return { closed: [], failed: mids };
			stopped.push(...mids);
			return { closed: mids, failed: [] };
		}
	} as unknown as Sfu;
	const voice: VoiceState = { ...newVoiceState(), phase: 'day' };
	const call: SfuState = {
		pubs: { ann: pub('ann'), bob: pub('bob'), cat: pub('cat') },
		pulls: {},
		pending: {},
		dirty: {}
	};
	const roster = members.map(({ memberId }) => ({ memberId, seated: true }));
	return {
		ctx,
		net,
		kept,
		call,
		room,
		pulled,
		stopped,
		told,
		choose: (change: Partial<StreamState>) =>
			kept.set('voice-stream', { ...(kept.get('voice-stream') as StreamState), ...change }),
		sync: (over: Partial<VoiceState> = {}) =>
			syncStreamPages(
				ctx,
				sfu,
				call,
				{ voice: { ...voice, ...over }, roster, mod: undefined, level: 'ok' },
				room
			),
		/** The page answers its offer, as pageMessage does. */
		async answer() {
			const pages = await loadPages(ctx);
			pages.pulls.p = [...(pages.pulls.p ?? []), ...(pages.pending.p ?? [])];
			delete pages.pending.p;
			kept.set('voice-stream-pages', pages);
		}
	};
}

beforeEach(() => {
	vi.useFakeTimers({ now: 1_000_000 });
	vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
	vi.useRealTimers();
	vi.restoreAllMocks();
});

describe('what the call server sends a stream’s page', () => {
	it('is never a shared screen, also of someone who said yes to their camera', async () => {
		const s = streaming({ cameras: ['bob'] });
		s.call.pubs.bob.tracks = [{ name: 'screen', kind: 'video' }];
		await s.sync();
		expect(s.pulled).toEqual([]);
	});

	it('is only the voice and camera of those who said yes to each', async () => {
		const none = streaming({});
		await none.sync();
		expect(none.pulled).toEqual([]);

		const some = streaming({ voices: ['bob'], cameras: ['cat'] });
		await some.sync();
		expect(some.pulled.sort()).toEqual(['s-bob/mic', 's-cat/cam']);
	});

	it('is nothing at night, nor from someone in a talk apart', async () => {
		const night = streaming({ voices: ['bob', 'cat'] });
		await night.sync({ phase: 'night' });
		expect(night.pulled).toEqual([]);

		// The Storyteller's board says night before the call has heard: night all the same.
		const early = streaming({ voices: ['bob', 'cat'] });
		Object.assign(early.room, { public: { now: { kind: 'night', number: 1 }, seats: [] } });
		await early.sync();
		expect(early.pulled).toEqual([]);

		const apart = streaming({ voices: ['bob', 'cat'] });
		await apart.sync({ at: { bob: 'cottage' } });
		expect(apart.pulled).toEqual(['s-cat/mic']);
	});

	it('stops when a yes is taken back, even while the page has not answered an offer', async () => {
		const { sync, answer, choose, stopped } = streaming({ voices: ['bob'] });
		await sync();
		await answer();
		choose({ optedIn: ['bob', 'cat'] });
		await sync();
		choose({ optedIn: ['cat'] });
		await sync();
		expect(stopped).toEqual(['new-0']);
	});

	it('stops for a page that has gone, asked again until the server has', async () => {
		const { ctx, kept, net, sync, stopped } = streaming({ voices: ['bob'] }, true);
		const pages = await loadPages(ctx);
		pages.pulls.p = [{ speaker: 'bob', track: 'mic', mid: '4' }];
		kept.set('voice-stream-pages', pages);
		net.works = false;
		expect(await sync()).toBeGreaterThan(Date.now());
		expect((await loadPages(ctx)).pulls.p).toHaveLength(1);
		net.works = true;
		expect(await sync()).toBeUndefined();
		expect(stopped).toEqual(['4']);
		expect((await loadPages(ctx)).pubs).toEqual({});
	});

	it('stops on a page’s last connection when it makes a new one', async () => {
		const { ctx, kept, sync, answer, stopped } = streaming({ voices: ['bob'] });
		await sync();
		await answer();
		const pages = await loadPages(ctx);
		putAside(pages, 'p');
		pages.pubs.p = { sessionId: 's-p2', tracks: [], connected: true };
		pages.pulls.p = [];
		kept.set('voice-stream-pages', pages);
		await sync();
		expect(stopped).toEqual(['new-0']);
	});
});
