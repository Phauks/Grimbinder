import { runInDurableObject } from 'cloudflare:test';
import { expect, it, vi } from 'vitest';
import { LINE_HEADER, MAX_LINE_BYTES } from '../../src/lib/core/transcribe/own-lines.ts';
import type { TranscriptLine } from '../../src/lib/core/transcribe/transcriber.ts';
import { testEnv } from '../testing/client.ts';
import type { TranscriberEnv } from './room-transcriber.ts';

const ROOM = 'a'.repeat(64);
const hints = { language: 'en', vocabulary: ['Ann'] };
let keys = 0;

/** What the Room is asked, and who reads Ann as it answers. */
type Ask = { speaker: string; record?: boolean } | { line: TranscriptLine; atStart: string[] };

/** A room's Transcriber expecting Ann's own device, with a stand-in Room and speech model. */
async function transcriber() {
	const namespace = testEnv.ROOM_TRANSCRIBERS!;
	const key = (++keys).toString(16).padStart(64, '0');
	const stub = namespace.get(namespace.idFromName(key));
	const room = { reading: ['bob'], lines: [] as { line: TranscriptLine; atStart: string[] }[] };
	const heard: { audio: string }[] = [];
	await runInDurableObject(stub, (instance) => {
		const own = instance as unknown as { env: TranscriberEnv };
		own.env = {
			...own.env,
			AI: {
				run: async (_: string, input: { audio: string }) => {
					heard.push(input);
					return { text: ` ${atob(input.audio)} ` };
				}
			} as unknown as Ai,
			ROOMS: {
				idFromString: (id: string) => id,
				get: () => ({
					transcript: async (ask: Ask) => {
						if ('line' in ask) room.lines.push(ask);
						return [...room.reading];
					}
				})
			} as unknown as TranscriberEnv['ROOMS']
		};
	});
	await stub.expect(key, 'ann', ROOM, hints, { transcribe: true });
	const post = async (
		line: number | string,
		body?: string | Uint8Array,
		path = `${ROOM}/${key}`
	) => {
		const answer = await stub.fetch(`https://room/api/transcribe/${path}`, {
			method: 'POST',
			headers: { [LINE_HEADER]: String(line) },
			body
		});
		await answer.text();
		return answer.status;
	};
	return { stub, key, room, heard, post };
}

it('turns a line from the speaker’s own device into text for who read them as it started', async () => {
	const { room, heard, post } = await transcriber();
	expect(await post(1)).toBe(204);
	// Cat walks in halfway: the Room hears who was there at the start, and drops them (deliverLine).
	room.reading = ['bob', 'cat'];
	expect(await post(1, 'I am the Chef')).toBe(204);
	await vi.waitFor(() => expect(room.lines).toHaveLength(1));
	const [{ line, atStart }] = room.lines;
	expect(atStart).toEqual(['bob']);
	expect(line).toMatchObject({ speaker: 'ann', text: 'I am the Chef' });
	expect(line.endedAt).toBeGreaterThanOrEqual(line.startedAt);
	expect(heard).toHaveLength(1);
});

it('asks no model for a line nobody who reads captions heard', async () => {
	const { room, heard, post } = await transcriber();
	room.reading = [];
	await post(1);
	room.reading = ['bob'];
	expect(await post(1, 'whispered at night')).toBe(204);
	// A line that never said it started, and one sent twice.
	await post(2, 'no start');
	await post(3);
	await post(3, 'once');
	await post(3, 'twice');
	await vi.waitFor(() => expect(room.lines).toHaveLength(1));
	expect(heard.map(({ audio }) => atob(audio))).toEqual(['once']);
});

it('keeps two lines apart when the next starts before the last one arrives', async () => {
	const { room, post } = await transcriber();
	await post(1);
	room.reading = ['cat'];
	await post(2);
	await post(1, 'first');
	await post(2, 'second');
	await vi.waitFor(() => expect(room.lines).toHaveLength(2));
	const readers = Object.fromEntries(room.lines.map(({ line, atStart }) => [line.text, atStart]));
	expect(readers).toEqual({ first: ['bob'], second: ['cat'] });
});

it('takes lines only at the place the room gave, until the room stops them', async () => {
	const { stub, key, room, post } = await transcriber();
	expect(await post(1, undefined, `${ROOM}/${'f'.repeat(64)}`)).toBe(404);
	expect(await post(1, undefined, `${'b'.repeat(64)}/${key}`)).toBe(404);
	expect(await post('one')).toBe(404);
	await post(1);
	await stub.forget(key);
	expect(await post(1, 'too late')).toBe(404);
	expect(room.lines).toEqual([]);
	await runInDurableObject(stub, async (_, { storage }) =>
		expect((await storage.list()).size).toBe(0)
	);
});

it('refuses a line too long to be one, and more sound than anyone can say', async () => {
	const { heard, post } = await transcriber();
	await post(1);
	expect(await post(1, new Uint8Array(MAX_LINE_BYTES + 1))).toBe(413);
	expect(await post(1, new Uint8Array(MAX_LINE_BYTES))).toBe(204);
	await post(2);
	expect(await post(2, new Uint8Array(MAX_LINE_BYTES / 2))).toBe(429);
	await vi.waitFor(() => expect(heard).toHaveLength(1));
});
