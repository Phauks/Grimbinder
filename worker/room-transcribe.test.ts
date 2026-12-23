import { describe, expect, it } from 'vitest';
import type { CloseResult, Sfu } from './realtime-sfu.ts';
import {
	reconcileStreams,
	tellTranscribing,
	transcribeMessage,
	transcriptReaders,
	type TranscribeRoomEnv
} from './room-transcribe.ts';
import { newVoiceState, setPhase } from '../src/lib/core/sync/room-voice.ts';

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

describe('captions, each person for themselves', () => {
	const roster = ['ann', 'bob', 'cat'].map((memberId) => ({ memberId, seated: true }));
	const pubs = Object.fromEntries(
		['ann', 'bob', 'cat'].map((id) => [
			id,
			{ sessionId: `s-${id}`, connected: true, tracks: [{ kind: 'audio', name: `mic-${id}` }] }
		])
	) as unknown as Parameters<typeof reconcileStreams>[5];

	/** A room on a server that can caption, and what its Transcriber and SFU were asked. */
	function captioning() {
		const { stored, ctx } = memory();
		stored.set('origin', 'https://app.test');
		const hints: { speaker: string; words: readonly string[] }[] = [];
		const env = {
			AI: {},
			ROOM_TRANSCRIBERS: {
				idFromName: (name: string) => name,
				get: () => ({
					expect: async (_: string, speaker: string, __: string, h: { vocabulary: string[] }) =>
						void hints.push({ speaker, words: h.vocabulary }),
					forget: async () => {}
				})
			}
		} as unknown as TranscribeRoomEnv;
		const opened: string[] = [];
		const sfu = {
			openAudioAdapter: async (_: string, track: string) => {
				opened.push(track);
				return `adapter-${track}`;
			},
			closeAdapters: async (ids: string[]) => ({ closed: ids, failed: [] })
		} as unknown as Sfu;
		const say = (speaker: string, message: Parameters<typeof transcribeMessage>[3]) =>
			transcribeMessage(ctx, env, speaker, message);
		const reconcile = (voice = newVoiceState()) =>
			reconcileStreams(ctx, env, sfu, voice, roster, pubs, { ann: 'Ann' });
		return { ctx, env, hints, opened, say, reconcile };
	}

	it('streams a microphone only once its owner agrees and someone else reads', async () => {
		const { opened, say, reconcile } = captioning();
		await say('ann', { type: 'voice-transcribe-me', on: true });
		await reconcile();
		expect(opened).toEqual([]);
		await say('bob', { type: 'voice-captions', on: true });
		await reconcile();
		expect(opened).toEqual(['mic-ann']);
	});

	it('sends a line only to those who read captions', async () => {
		const { ctx, say } = captioning();
		await say('ann', { type: 'voice-transcribe-me', on: true });
		await say('bob', { type: 'voice-captions', on: true });
		const everyone = ['ann', 'bob', 'cat'];
		expect(await transcriptReaders(ctx, newVoiceState(), roster, everyone, 'ann')).toEqual(['bob']);
		expect(await transcriptReaders(ctx, newVoiceState(), roster, everyone, 'cat')).toEqual([]);
	});

	it('lets devices keep transcripts on test copies only', async () => {
		const { ctx, env, say } = captioning();
		expect(await say('storyteller', { type: 'voice-transcribe-keep', on: true })).toBe(false);
		const preview = { ...env, ENVIRONMENT: 'preview' };
		const keep = { type: 'voice-transcribe-keep', on: true } as const;
		expect(await transcribeMessage(ctx, preview, 'storyteller', keep)).toBe(true);
	});

	it("gives the models the players' names before the script's", async () => {
		const { hints, say, reconcile } = captioning();
		await say('storyteller', { type: 'voice-caption-words', words: ['Chef', 'Ann'] });
		await say('ann', { type: 'voice-transcribe-me', on: true });
		await say('bob', { type: 'voice-captions', on: true });
		await reconcile();
		expect(hints).toEqual([{ speaker: 'ann', words: ['Ann', 'Chef'] }]);
	});

	it('tells everyone who agreed, the same by night, never whose voice runs or who reads', async () => {
		const { ctx, env, say, reconcile } = captioning();
		await say('ann', { type: 'voice-transcribe-me', on: true });
		await say('bob', { type: 'voice-captions', on: true });
		await reconcile(setPhase(newVoiceState(), 'night'));
		const got: Record<string, unknown>[] = [];
		const ws = {
			readyState: 1,
			send: (text: string) => void got.push(JSON.parse(text))
		} as unknown as WebSocket;
		await tellTranscribing(ctx, env, [{ ws, speaker: 'cat' }]);
		expect(got.find((m) => m.type === 'voice-transcribing')).toEqual({
			type: 'voice-transcribing',
			available: true,
			reading: false,
			kept: false,
			me: false,
			speakers: ['ann']
		});
	});
});
