import { describe, expect, it } from 'vitest';
import {
	expired,
	PRO_RECORDING_BYTES,
	isRandomId,
	keyHash,
	lineFromMetadata,
	lineKey,
	lineMetadata,
	mayPlay,
	playableBy,
	randomHex,
	RECORDING_DAYS,
	type RecordedLine
} from './recording.ts';

const ID = 'a'.repeat(64);
const line = (id: string, speaker: string, startedAt: number, readers: string[]): RecordedLine => ({
	id: `${id}0000000-0000-4000-8000-000000000000`.slice(0, 36),
	speaker,
	startedAt,
	endedAt: startedAt + 500,
	readers
});

describe('stored lines', () => {
	it('read back from their object name and metadata', () => {
		const l = line('1', 'ann', 1000, ['ann', 'bob']);
		expect(lineFromMetadata(lineKey(ID, l.id), lineMetadata(l))).toEqual(l);
	});

	it('read as none when the metadata is damaged', () => {
		const l = line('1', 'ann', 1000, ['ann']);
		const meta = { ...lineMetadata(l), readers: 'not json' };
		expect(lineFromMetadata(lineKey(ID, l.id), meta)).toBeUndefined();
		expect(lineFromMetadata(`rec/${ID}/people.json`, lineMetadata(l))).toBeUndefined();
	});
});

describe('who may play a line', () => {
	const lines = [
		line('2', 'ann', 2000, ['ann', 'bob']),
		line('1', 'cat', 1000, ['cat', 'ann']),
		line('3', 'bob', 3000, ['bob'])
	];

	it('is only those who heard it live, and the speaker', () => {
		expect(mayPlay(lines[0], 'bob')).toBe(true);
		expect(mayPlay(lines[0], 'cat')).toBe(false);
		expect(mayPlay(lines[2], 'bob')).toBe(true);
	});

	it('lists what a person heard, oldest first, without who else heard it', () => {
		const ann = playableBy(lines, 'ann');
		expect(ann.map((l) => l.speaker)).toEqual(['cat', 'ann']);
		expect(ann[0]).not.toHaveProperty('readers');
	});

	it('lists nothing for someone who heard nothing', () => {
		expect(playableBy(lines, 'dan')).toEqual([]);
	});
});

describe('keeping and keys', () => {
	it(`deletes a recording ${RECORDING_DAYS} days after it started`, () => {
		const day = 24 * 60 * 60 * 1000;
		expect(expired(0, RECORDING_DAYS * day)).toBe(false);
		expect(expired(0, RECORDING_DAYS * day + 1)).toBe(true);
	});

	it('makes 64-hex ids and stores only a hash of a key', async () => {
		const key = randomHex();
		expect(isRandomId(key)).toBe(true);
		expect(isRandomId('x'.repeat(64))).toBe(false);
		const hash = await keyHash(key);
		expect(hash).toMatch(/^[0-9a-f]{64}$/);
		expect(hash).not.toBe(key);
	});
});

describe('Pro recording room', () => {
	it('is 15 GB, apart from the Workshop space', () => {
		expect(PRO_RECORDING_BYTES).toBe(15_000_000_000);
	});
});
