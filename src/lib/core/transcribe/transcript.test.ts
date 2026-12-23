import { describe, expect, it } from 'vitest';
import type { TranscriptLine } from './transcriber.ts';
import {
	addLine,
	addMoment,
	heardLine,
	MOST_LINES,
	searchLines,
	transcriptParts,
	transcriptPhase,
	type HeardLine,
	type Moment
} from './transcript.ts';

const night = { kind: 'night', number: 1 } as const;
const day = { kind: 'day', number: 1 } as const;

/** A line that took `took` ms to become text, on a room clock far from this device's. */
const sent = (took: number): TranscriptLine => ({
	id: 'x',
	speaker: 'ann',
	text: 'I am the Chef.',
	model: 'm',
	startedAt: 5_000_000,
	endedAt: 5_000_000 + took / 2,
	heardAt: 5_000_000 + took
});
const said = (id: string, at: number, more: Partial<HeardLine> = {}): HeardLine => ({
	id,
	speaker: 'ann',
	name: 'Ann',
	text: `Line ${id}`,
	at,
	inPrivate: false,
	...more
});
const ids = (lines: readonly HeardLine[]) => lines.map((line) => line.id);

describe('placing a line', () => {
	const moments: Moment[] = [
		{ at: 0, phase: night, inPrivate: true },
		{ at: 1000, phase: day, inPrivate: false }
	];

	it('goes by when it was said, not when its text came', () => {
		expect(heardLine(sent(3000), 'Ann', moments, 3500)).toEqual({
			id: 'x',
			speaker: 'ann',
			name: 'Ann',
			text: 'I am the Chef.',
			at: 500,
			phase: night,
			inPrivate: true
		});
		expect(heardLine(sent(3000), 'Ann', moments, 4500)).toMatchObject({
			at: 1500,
			phase: day,
			inPrivate: false
		});
	});

	it('takes the first moment it knows for a line said before it, and none without any', () => {
		expect(heardLine(sent(3000), 'Ann', moments.slice(1), 3500).phase).toEqual(day);
		const bare = heardLine(sent(3000), 'Ann', [], 3500);
		expect(bare).not.toHaveProperty('phase');
		expect(bare.inPrivate).toBe(false);
	});

	it('forgets the oldest moments', () => {
		let kept: Moment[] = [];
		for (let at = 0; at < 100; at++) kept = addMoment(kept, { at, inPrivate: false });
		expect(kept.length).toBeLessThan(100);
		expect(kept.at(-1)?.at).toBe(99);
	});

	it('counts Town as its day', () => {
		expect(transcriptPhase({ kind: 'town', number: 2 })).toEqual({ kind: 'day', number: 2 });
		expect(transcriptPhase(night)).toEqual(night);
		expect(transcriptPhase(undefined)).toBeUndefined();
	});
});

describe('the list', () => {
	it('keeps the order things were said in', () => {
		const lines = [said('a', 10), said('c', 30)];
		expect(ids(addLine(lines, said('b', 20)))).toEqual(['a', 'b', 'c']);
		expect(ids(addLine(lines, said('d', 30)))).toEqual(['a', 'c', 'd']);
	});

	it('keeps the newest lines when there are too many', () => {
		const full = Array.from({ length: MOST_LINES }, (_, i) => said(String(i), i));
		const lines = addLine(full, said('new', MOST_LINES));
		expect(lines).toHaveLength(MOST_LINES);
		expect(lines[0].id).toBe('1');
		expect(lines.at(-1)?.id).toBe('new');
	});

	it('finds lines by their words or who said them', () => {
		const lines = [said('a', 1, { text: 'I nominate Kit.' }), said('b', 2, { speaker: 'kit' })];
		const nameOf = (line: HeardLine) => (line.speaker === 'kit' ? 'Kit' : 'Ann');
		expect(ids(searchLines(lines, ' KIT ', nameOf))).toEqual(['a', 'b']);
		expect(ids(searchLines(lines, 'nominate', nameOf))).toEqual(['a']);
		expect(ids(searchLines(lines, ' ', nameOf))).toEqual(['a', 'b']);
	});

	it('groups by night and day, then by who spoke', () => {
		const parts = transcriptParts([
			said('a', 1, { phase: night }),
			said('b', 2, { phase: day }),
			said('c', 3, { phase: day }),
			said('d', 4, { phase: day, speaker: 'bob' })
		]);
		expect(parts.map((part) => [part.phase, part.count, part.runs.map(ids)])).toEqual([
			[night, 1, [['a']]],
			[day, 3, [['b', 'c'], ['d']]]
		]);
	});

	it('says the name again after a private talk or a long gap', () => {
		const runs = transcriptParts([
			said('a', 0),
			said('b', 1, { inPrivate: true }),
			said('c', 2, { inPrivate: true }),
			said('d', 10 * 60_000, { inPrivate: true })
		])[0].runs;
		expect(runs.map(ids)).toEqual([['a'], ['b', 'c'], ['d']]);
	});

	it('goes on under the last day once the game is over, and needs no phase at all', () => {
		expect(transcriptParts([said('a', 1, { phase: day }), said('b', 2)])).toHaveLength(1);
		const plain = transcriptParts([said('a', 1), said('b', 2)]);
		expect(plain).toHaveLength(1);
		expect(plain[0]).not.toHaveProperty('phase');
	});
});
