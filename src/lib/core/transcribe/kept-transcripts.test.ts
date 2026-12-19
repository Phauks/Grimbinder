import { describe, expect, it } from 'vitest';
import {
	KEPT_GAMES,
	KEPT_LINES,
	forgetGame,
	keepLines,
	noKeptTranscripts,
	parseKeptTranscripts
} from './kept-transcripts.ts';
import type { TranscriptLine } from './transcriber.ts';

const line = (id: string, at: number, speaker = 'ann'): TranscriptLine => ({
	id,
	speaker,
	text: `line ${id}`,
	model: 'whisper',
	startedAt: at,
	endedAt: at + 500,
	heardAt: at + 1500
});

describe('transcripts a device keeps after a game', () => {
	it('keeps the lines it heard with their names, each line once and in spoken order', () => {
		let kept = keepLines(noKeptTranscripts(), 'g1', [line('b', 20)], { ann: 'Ann', cal: 'Cal' }, 1);
		kept = keepLines(kept, 'g1', [line('a', 10), line('b', 20)], { ann: 'Annie' }, 2);
		expect(kept.games.g1.lines.map((l) => l.id)).toEqual(['a', 'b']);
		// Only names of people with kept lines, as they were last called.
		expect(kept.games.g1.names).toEqual({ ann: 'Annie' });
	});

	it('lets the oldest lines and games go past the limits', () => {
		const many = Array.from({ length: KEPT_LINES + 3 }, (_, i) => line(`l${i}`, i));
		let kept = keepLines(noKeptTranscripts(), 'g', many, {}, 0);
		expect(kept.games.g.lines).toHaveLength(KEPT_LINES);
		expect(kept.games.g.lines[0].id).toBe('l3');
		for (let i = 0; i <= KEPT_GAMES; i++)
			kept = keepLines(kept, `game${i}`, [line('x', 0)], {}, i + 1);
		expect(Object.keys(kept.games)).toHaveLength(KEPT_GAMES);
		expect(kept.games.g).toBeUndefined();
	});

	it('forgets one game when the choice is off', () => {
		const kept = keepLines(noKeptTranscripts(), 'g1', [line('a', 1)], {}, 1);
		expect(forgetGame(kept, 'g1').games).toEqual({});
		expect(forgetGame(kept, 'other')).toBe(kept);
	});

	it('reads what it stored back, and another format or damaged lines as none', () => {
		const kept = keepLines(noKeptTranscripts(), 'g1', [line('a', 1)], { ann: 'Ann' }, 1);
		expect(parseKeptTranscripts(JSON.parse(JSON.stringify(kept)))).toEqual(kept);
		expect(parseKeptTranscripts({ ...kept, version: 2 })).toEqual(noKeptTranscripts());
		const damaged = { version: 1, games: { g1: { at: 1, lines: [{ id: 'a' }, line('b', 2)] } } };
		expect(parseKeptTranscripts(damaged).games.g1.lines.map((l) => l.id)).toEqual(['b']);
		expect(parseKeptTranscripts('nonsense')).toEqual(noKeptTranscripts());
	});
});
