import { describe, expect, it } from 'vitest';
import type { CloseResult, Sfu } from './realtime-sfu.ts';
import {
	reconcileStreams,
	tellTranscribing,
	transcribeMessage,
	transcriptReaders,
	type TranscribeRoomEnv
} from './room-transcribe.ts';
import { transcriptCall } from './room-voice.ts';
import { newModeration } from '../src/lib/core/sync/room-voice-moderation.ts';
import type { RoomState } from '../src/lib/core/sync/room.ts';
import { loadRecord } from './room-record.ts';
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
		const closed: string[] = [];
		const sfu = {
			openAudioAdapter: async (_: string, track: string) => {
				opened.push(track);
				return `adapter-${track}`;
			},
			closeAdapters: async (ids: string[]) => {
				closed.push(...ids);
				return { closed: ids, failed: [] };
			}
		} as unknown as Sfu;
		const say = (speaker: string, message: Parameters<typeof transcribeMessage>[3]) =>
			transcribeMessage(ctx, env, speaker, message);
		const reconcile = (voice = newVoiceState(), now = pubs) =>
			reconcileStreams(ctx, env, sfu, voice, roster, now, { ann: 'Ann' });
		/** What `speaker`'s device is told of captions now. */
		const told = async (speaker: string) => {
			const got: Record<string, unknown>[] = [];
			const send = (text: string) => void got.push(JSON.parse(text));
			const ws = { readyState: 1, send } as unknown as WebSocket;
			await tellTranscribing(ctx, env, [{ ws, speaker }]);
			return got.find((m) => m.type === 'voice-transcribing');
		};
		return { stored, ctx, env, hints, opened, closed, say, reconcile, told };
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
		const { say, reconcile, told } = captioning();
		await say('ann', { type: 'voice-transcribe-me', on: true });
		await say('bob', { type: 'voice-captions', on: true });
		await reconcile(setPhase(newVoiceState(), 'night'));
		expect(await told('cat')).toEqual({
			type: 'voice-transcribing',
			available: true,
			reading: false,
			kept: false,
			me: false,
			speakers: ['ann']
		});
	});

	it('gives nobody the words of someone muted, whatever their device sends', async () => {
		const { stored, ctx, say } = captioning();
		await say('ann', { type: 'voice-transcribe-me', on: true });
		await say('bob', { type: 'voice-captions', on: true });
		stored.set('voice', newVoiceState());
		stored.set('voice-sfu', { pubs, pulls: {}, pending: {}, dirty: {} });
		const members = roster.map(({ memberId }) => ({ memberId, seatId: memberId }));
		const room = { members } as unknown as RoomState;
		expect(await transcriptCall(ctx, room, { speaker: 'ann' })).toEqual(['bob']);
		stored.set('voice-moderation', { ...newModeration(), muted: ['ann'] });
		expect(await transcriptCall(ctx, room, { speaker: 'ann' })).toEqual([]);
	});

	describe("a speaker's own device that sends its lines", () => {
		const own = { ...pubs, ann: { ...pubs.ann, ownCaptions: true as const } };
		const SEND = /^\/api\/transcribe\/room\/[0-9a-f]{64}$/;

		async function annCaptioned() {
			const room = captioning();
			await room.say('ann', { type: 'voice-transcribe-me', on: true });
			await room.say('bob', { type: 'voice-captions', on: true });
			return room;
		}

		it('is told where, and nobody else is; the server streams nothing', async () => {
			const { opened, reconcile, told } = await annCaptioned();
			expect(await reconcile(newVoiceState(), own)).toBe(true);
			expect(opened).toEqual([]);
			expect((await told('ann'))?.send).toMatch(SEND);
			expect(await told('bob')).not.toHaveProperty('send');
			expect(await reconcile(newVoiceState(), own)).toBe(false);
		});

		it('sends none while only its owner reads captions', async () => {
			const { say, reconcile, told } = await annCaptioned();
			await say('bob', { type: 'voice-captions', on: false });
			await say('ann', { type: 'voice-captions', on: true });
			await reconcile(newVoiceState(), own);
			expect(await told('ann')).not.toHaveProperty('send');
		});

		it('never learns from it whether a reader hears it now', async () => {
			const { reconcile, told } = await annCaptioned();
			await reconcile(newVoiceState(), own);
			const day = await told('ann');
			const night = setPhase(newVoiceState(), 'night');
			expect(await reconcile(night, own)).toBe(false);
			expect(await reconcile({ ...night, storytellerListens: true }, own)).toBe(false);
			expect(await told('ann')).toEqual(day);
		});

		it('goes back to the server when it gives up, and takes over again', async () => {
			const { opened, closed, reconcile, told } = await annCaptioned();
			await reconcile(newVoiceState(), own);
			await reconcile(newVoiceState(), pubs);
			expect(opened).toEqual(['mic-ann']);
			expect(await told('ann')).not.toHaveProperty('send');
			await reconcile(newVoiceState(), own);
			expect(closed).toEqual(['adapter-mic-ann']);
			expect((await told('ann'))?.send).toMatch(SEND);
		});

		it('leaves it to the server while its owner is recorded', async () => {
			const { stored, env, ctx, reconcile, opened, told } = await annCaptioned();
			Object.assign(env, { ENVIRONMENT: 'preview', RECORDINGS: { put: async () => {} } });
			await reconcile(newVoiceState(), own);
			const record = { ...(await loadRecord(ctx)), recording: { id: 'r', startedAt: 0 } };
			// Recording, but they said no to theirs.
			stored.set('voice-record', { ...record, on: true });
			expect(await reconcile(newVoiceState(), own)).toBe(false);
			stored.set('voice-record', { ...record, on: true, optedIn: ['ann'] });
			await reconcile(newVoiceState(), own);
			expect(opened).toEqual(['mic-ann']);
			expect(await told('ann')).not.toHaveProperty('send');
			stored.set('voice-record', { ...record, on: false, optedIn: ['ann'] });
			await reconcile(newVoiceState(), own);
			expect((await told('ann'))?.send).toMatch(SEND);
		});

		it('gets a new place to send to when it joins again', async () => {
			const { reconcile, told } = await annCaptioned();
			await reconcile(newVoiceState(), own);
			const before = (await told('ann'))?.send;
			const again = { ...own, ann: { ...own.ann, sessionId: 's-ann-2' } };
			await reconcile(newVoiceState(), again);
			expect((await told('ann'))?.send).toMatch(SEND);
			expect((await told('ann'))?.send).not.toBe(before);
		});
	});
});
